// E-mail do Mukifo: um único envio para tudo (código de senha da equipe, código de cliente, teste...).
// Ordem: Gmail do bar (se o Dono conectou e a conexão está boa); senão Brevo (BREVO_API_KEY); senão Resend (RESEND_API_KEY).
// Brevo e Resend usam EMAIL_REMETENTE. Nunca registrar o código, a chave nem o token no log.

const CHAVE_TOKEN = 'gmail_refresh_token', CHAVE_EMAIL = 'gmail_email', CHAVE_QUEBRADO = 'gmail_quebrado';
export const CHAVES_GMAIL = [CHAVE_TOKEN, CHAVE_EMAIL, CHAVE_QUEBRADO];
const enc = new TextEncoder();
// Token de acesso do Gmail guardado na memória deste processo (vale até vencer; some ao reiniciar).
let acessoMemo = null;

/** Lê "Nome <email@x.com>" ou só "email@x.com". */
export function remetente(valor) {
  const s = String(valor ?? '').trim();
  const m = s.match(/^(.*?)\s*<([^<>]+)>$/);
  if (m) return { nome: m[1].trim().replace(/^"(.*)"$/, '$1') || 'Mukifo', email: m[2].trim() };
  return { nome: 'Mukifo', email: s };
}

/** Esquece o token de acesso guardado na memória (usado ao desligar o Gmail e nos testes). */
export function limparAcessoGmail() { acessoMemo = null; }

export const gmailConfigurado = (env) => !!(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET);
export async function lerConf(db, chave) {
  return (await db.prepare('SELECT valor FROM configuracao WHERE chave = ?').bind(chave).first())?.valor ?? null;
}
export async function gravarConf(db, chave, valor) {
  await db.prepare('INSERT INTO configuracao (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor').bind(chave, valor).run();
}
export async function apagarConf(db, chave) { await db.prepare('DELETE FROM configuracao WHERE chave = ?').bind(chave).run(); }

/** Gmail pronto para enviar: credenciais do app, conta conectada e sem falha de autorização. */
async function gmailPronto(env, db) {
  return !!db && gmailConfigurado(env) && !!(await lerConf(db, CHAVE_TOKEN)) && !(await lerConf(db, CHAVE_QUEBRADO));
}

/** Qual provedor vai enviar agora? 'gmail' | 'brevo' | 'resend' | null (nenhum). */
export async function provedorEmail(env, db) {
  if (await gmailPronto(env, db)) return 'gmail';
  if (!env.EMAIL_REMETENTE) return null;
  if (env.BREVO_API_KEY) return 'brevo';
  if (env.RESEND_API_KEY) return 'resend';
  return null;
}

const b64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const b64Texto = (t) => b64(enc.encode(t)).replace(/(.{76})/g, '$1\r\n');
const cabecalhoUtf8 = (t) => `=?UTF-8?B?${b64(enc.encode(t))}?=`;
const base64url = (t) => b64(enc.encode(t)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Monta a mensagem no formato RFC 2822 (texto, ou texto + HTML). Assunto e corpo em UTF-8. */
export function montarMensagem({ de, para, assunto, texto, html }) {
  const cabeca = `From: Mukifo <${de}>\r\nTo: ${para}\r\nSubject: ${cabecalhoUtf8(assunto)}\r\nMIME-Version: 1.0\r\n`;
  if (!html) return `${cabeca}Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64Texto(texto)}\r\n`;
  const fronteira = `mk-${crypto.randomUUID()}`;
  return `${cabeca}Content-Type: multipart/alternative; boundary="${fronteira}"\r\n\r\n`
    + `--${fronteira}\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64Texto(texto)}\r\n`
    + `--${fronteira}\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64Texto(html)}\r\n`
    + `--${fronteira}--\r\n`;
}

/** Token de acesso novo a partir do token de atualização. invalid_grant = conexão quebrada (o Dono precisa reconectar). */
async function acessoGmail(env, db, refresh) {
  if (acessoMemo && acessoMemo.refresh === refresh && acessoMemo.ate > Date.now() + 60000) return acessoMemo.token;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GMAIL_CLIENT_ID, client_secret: env.GMAIL_CLIENT_SECRET, refresh_token: refresh, grant_type: 'refresh_token' }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    if (j.error === 'invalid_grant') await gravarConf(db, CHAVE_QUEBRADO, '1');
    acessoMemo = null;
    throw new Error('gmail: ' + (j.error || r.status));
  }
  acessoMemo = { refresh, token: j.access_token, ate: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return j.access_token;
}

async function enviarPeloGmail(env, db, { para, assunto, texto, html }) {
  try {
    const refresh = await lerConf(db, CHAVE_TOKEN), de = await lerConf(db, CHAVE_EMAIL);
    const token = await acessoGmail(env, db, refresh);
    const raw = base64url(montarMensagem({ de, para, assunto, texto, html }));
    const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ raw }),
    });
    return r.ok;
  } catch { return null; }   // null = não deu pelo Gmail: tenta o próximo provedor
}

/** Envia um e-mail. Devolve true se algum provedor aceitou; false se não deu. */
export async function enviarEmail(env, { db, para, assunto, texto, html }) {
  if (await gmailPronto(env, db)) {
    const ok = await enviarPeloGmail(env, db, { para, assunto, texto, html });
    if (ok !== null) return ok;
  }
  if (!env.EMAIL_REMETENTE) return false;
  try {
    let r;
    if (env.BREVO_API_KEY) {
      const de = remetente(env.EMAIL_REMETENTE);
      r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { name: de.nome, email: de.email }, to: [{ email: para }], subject: assunto, textContent: texto, ...(html ? { htmlContent: html } : {}) }),
      });
    } else if (env.RESEND_API_KEY) {
      r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: env.EMAIL_REMETENTE, to: [para], subject: assunto, text: texto, ...(html ? { html } : {}) }),
      });
    } else return false;
    return r.ok;
  } catch { return false; }
}
