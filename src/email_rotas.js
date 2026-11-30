// Ligação do Gmail do bar (Google OAuth) e e-mail de teste. Só o Dono.
import { json } from './api.js';
import { COOKIE, lerCookie, usuarioDoToken, aleatorio, igual } from './auth.js';
import { gmailConfigurado, provedorEmail, enviarEmail, lerConf, gravarConf, apagarConf, CHAVES_GMAIL, limparAcessoGmail } from './email.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const CHAVE_ESTADO = 'gmail_oauth_state';
const ESCOPOS = 'https://www.googleapis.com/auth/gmail.send openid email';
const voltar = (q) => new Response(null, { status: 302, headers: { location: `/gestao.html?${q}#conta` } });

/** Quem chama é o Dono? Aceita o cookie da página (o botão abre o Google por navegação) ou o Bearer. */
async function donoDaRequisicao(request, env) {
  const h = request.headers.get('authorization') ?? '';
  const t = h.startsWith('Bearer ') ? h.slice(7).trim() : lerCookie(request, COOKIE);
  if (!t) return null;
  const u = await usuarioDoToken(t, env, request.method, new URL(request.url).pathname);
  return u?.papel === 'superadmin' && u.id ? u : null;
}

const emailDoIdToken = (idToken) => {
  try {
    const b = String(idToken).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b.padEnd(b.length + ((4 - (b.length % 4)) % 4), '='))).email ?? null;
  } catch { return null; }
};

export async function rotearEmail(request, env, url) {
  const db = env.DB, m = request.method, p = url.pathname;

  if (m === 'GET' && p === '/api/email/estado') {
    const dono = await donoDaRequisicao(request, env);
    if (!dono) return erro('Só o Dono pode ver isso.', 403);
    const token = await lerConf(db, 'gmail_refresh_token');
    return json({
      provedor: await provedorEmail(env, db),
      gmail_configurado: gmailConfigurado(env),
      gmail_conectado: !!token,
      gmail_email: token ? await lerConf(db, 'gmail_email') : null,
      gmail_quebrado: !!(await lerConf(db, 'gmail_quebrado')),
    });
  }

  if (m === 'GET' && p === '/api/email/google/conectar') {
    const dono = await donoDaRequisicao(request, env);
    if (!dono) return erro('Só o Dono pode ligar o Gmail.', 403);
    if (!gmailConfigurado(env)) return erro('Falta criar GMAIL_CLIENT_ID e GMAIL_CLIENT_SECRET na Cloudflare (veja o manual).', 503);
    const state = aleatorio(16);
    await gravarConf(db, CHAVE_ESTADO, JSON.stringify({ state, usuario_id: dono.id, expira: Date.now() + 10 * 60 * 1000 }));
    const q = new URLSearchParams({
      client_id: env.GMAIL_CLIENT_ID, redirect_uri: `${url.origin}/api/email/google/retorno`, response_type: 'code',
      scope: ESCOPOS, access_type: 'offline', prompt: 'consent', state,
    });
    return new Response(null, { status: 302, headers: { location: `https://accounts.google.com/o/oauth2/v2/auth?${q}` } });
  }

  if (m === 'GET' && p === '/api/email/google/retorno') {
    if (!gmailConfigurado(env)) return voltar('gmail=erro');
    if (url.searchParams.get('error')) { await apagarConf(db, CHAVE_ESTADO); return voltar('gmail=cancelado'); }
    const guardado = JSON.parse((await lerConf(db, CHAVE_ESTADO)) ?? 'null');
    await apagarConf(db, CHAVE_ESTADO);   // uso único
    const state = url.searchParams.get('state') ?? '';
    if (!guardado || !igual(String(guardado.state), state) || Date.now() > guardado.expira) return voltar('gmail=estado');
    const code = url.searchParams.get('code');
    if (!code) return voltar('gmail=erro');
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: env.GMAIL_CLIENT_ID, client_secret: env.GMAIL_CLIENT_SECRET, redirect_uri: `${url.origin}/api/email/google/retorno`, grant_type: 'authorization_code' }),
    });
    const j = await r.json().catch(() => ({}));
    const conta = j.id_token ? emailDoIdToken(j.id_token) : null;
    if (!r.ok || !j.refresh_token || !conta) return voltar('gmail=erro');
    await gravarConf(db, 'gmail_refresh_token', j.refresh_token);
    await gravarConf(db, 'gmail_email', conta);
    await apagarConf(db, 'gmail_quebrado');
    return voltar('gmail=ok');
  }

  if (m === 'POST' && p === '/api/email/google/desconectar') {
    const dono = await donoDaRequisicao(request, env);
    if (!dono) return erro('Só o Dono pode desligar o Gmail.', 403);
    for (const c of CHAVES_GMAIL) await apagarConf(db, c);
    limparAcessoGmail();
    return json({ ok: true });
  }

  if (m === 'POST' && p === '/api/email/teste') {
    const dono = await donoDaRequisicao(request, env);
    if (!dono) return erro('Só o Dono pode mandar o teste.', 403);
    const eu = await db.prepare('SELECT email FROM usuario WHERE id = ?').bind(dono.id).first();
    if (!eu?.email) return erro('Cadastre o seu e-mail primeiro (em “Meu e-mail”).');
    const provedor = await provedorEmail(env, db);
    if (!provedor) return erro('Nenhum e-mail do sistema está ligado. Conecte o Gmail do bar.', 503);
    const ok = await enviarEmail(env, {
      db, para: eu.email, assunto: 'Teste do e-mail do Mukifo',
      texto: 'Se você leu esta mensagem, o e-mail do Mukifo está funcionando.',
    });
    return ok ? json({ ok: true, provedor, para: eu.email }) : erro('Não consegui mandar o e-mail. Confira a conexão do Gmail (ou a chave do provedor).', 502);
  }

  return null;
}
