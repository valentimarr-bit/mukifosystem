// Confirmação de e-mail: o link que chega na caixa de entrada prova que o e-mail é da pessoa.
// Não bloqueia nada: login e pedidos seguem; só marca se o e-mail foi confirmado (e mostra um aviso).
import { json } from './api.js';
import { hashToken, aleatorio } from './auth.js';
import { enviarEmail, provedorEmail } from './email.js';

const VALIDADE_HORAS = 48, LIMITE_REENVIO_HORA = 3;
const ASSUNTO = 'Confirme seu e-mail no Mukifo';
const erro = (m, s = 400) => json({ erro: m }, s);
const escapar = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const primeiroNome = (n) => String(n ?? '').trim().split(/\s+/)[0] ?? '';

/** Tons da mensagem: o cliente recebe as boas-vindas; a equipe, o aviso de acesso ao sistema. */
const TEXTOS = {
  cliente: { titulo: 'Bem-vindo(a) ao Mukifo!', corpo: 'Falta só um passo: confirme seu e-mail tocando no botão abaixo.', botao: 'Confirmar meu e-mail' },
  usuario: { titulo: 'Seu acesso ao sistema do Mukifo', corpo: 'Confirme seu e-mail tocando no botão abaixo. Assim o sistema sabe que este endereço é seu e você recebe os avisos de senha.', botao: 'Confirmar meu e-mail' },
};

/** Manda o link de confirmação. Nunca lança erro e nunca bloqueia o cadastro: sem provedor de e-mail, só devolve false.
 * Guarda só o hash do token; o token nunca vai para o log. Os links anteriores, ainda não usados, deixam de valer. */
export async function enviarConfirmacao(env, db, { tipo, ref_id, email, nome, origem }) {
  try {
    if (!(await provedorEmail(env, db))) return false;
    const token = aleatorio(32);
    await db.prepare('DELETE FROM email_confirmacao WHERE tipo = ? AND ref_id = ? AND usado_em IS NULL').bind(tipo, String(ref_id)).run();
    await db.prepare(`INSERT INTO email_confirmacao (token_hash, tipo, ref_id, email, expira_em) VALUES (?, ?, ?, ?, datetime('now', '+${VALIDADE_HORAS} hours'))`)
      .bind(await hashToken(token), tipo, String(ref_id), String(email).toLowerCase()).run();
    const base = String(env.URL_PUBLICA || origem || '').replace(/\/$/, '');
    const link = `${base}/confirmar-email.html?t=${token}`;
    const tom = TEXTOS[tipo] ?? TEXTOS.usuario;
    const ola = primeiroNome(nome) ? `Olá, ${primeiroNome(nome)}!` : 'Olá!';
    const texto = `${ola}\n\n${tom.titulo}\n\n${tom.corpo}\n\nAbra este endereço:\n${link}\n\nO link vale por ${VALIDADE_HORAS} horas.\n\nSe não foi você, ignore esta mensagem.`;
    const html = `<div style="font-family:system-ui,sans-serif;font-size:18px;line-height:1.5;color:#222;max-width:520px">
  <p>${escapar(ola)}</p>
  <h2 style="font-size:22px;margin:8px 0">${escapar(tom.titulo)}</h2>
  <p>${escapar(tom.corpo)}</p>
  <p style="margin:24px 0"><a href="${escapar(link)}" style="display:inline-block;padding:16px 26px;background:#ffb347;color:#111;border-radius:12px;text-decoration:none;font-weight:700;font-size:20px">${escapar(tom.botao)}</a></p>
  <p style="font-size:14px;color:#555">Se o botão não abrir, copie este endereço no navegador: ${escapar(link)}</p>
  <p style="font-size:14px;color:#555">O link vale por ${VALIDADE_HORAS} horas. Se não foi você, ignore este e-mail.</p></div>`;
    return await enviarEmail(env, { db, para: email, assunto: ASSUNTO, texto, html });
  } catch (e) {
    console.error('confirmar e-mail:', e?.message);
    return false;
  }
}

/** Google já confirmou o e-mail (email_verified): a conta fica confirmada na hora, sem enviar nada. */
export async function confirmarPeloGoogle(db, tabela, conta, emailGoogle) {
  if (!emailGoogle || conta.email_confirmado_em || String(conta.email ?? '').toLowerCase() !== emailGoogle) return;
  const agora = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.prepare(`UPDATE ${tabela} SET email_confirmado_em = ? WHERE id = ?`).bind(agora, conta.id).run();
  conta.email_confirmado_em = agora;
}

/** Reenvio: o próprio cliente ou a equipe, ou o Dono por alguém da equipe. Até 3 por hora por conta. */
export async function reenviarConfirmacao(env, db, { tipo, id, nome, email, confirmado, origem }) {
  if (!email) return erro('Cadastre seu e-mail primeiro.', 409);
  if (confirmado) return erro('Esse e-mail já está confirmado.', 409);
  if (!(await provedorEmail(env, db))) return erro('O envio de e-mail ainda não foi configurado. Peça ao dono.', 503);
  const hora = new Date().toISOString().slice(0, 13);
  const chave = `confirma|${tipo}|${id}|${hora}`;
  await db.prepare('INSERT INTO tentativa (chave, falhas) VALUES (?, 1) ON CONFLICT(chave) DO UPDATE SET falhas = falhas + 1').bind(chave).run();
  const n = (await db.prepare('SELECT falhas FROM tentativa WHERE chave = ?').bind(chave).first())?.falhas ?? 0;
  if (n > LIMITE_REENVIO_HORA) return erro('Você já pediu o link 3 vezes nesta hora. Espere um pouco e tente de novo.', 429);
  const ok = await enviarConfirmacao(env, db, { tipo, ref_id: id, email, nome, origem });
  if (!ok) return erro('Não consegui mandar o e-mail agora. Tente de novo em alguns minutos.', 502);
  return json({ ok: true, email });
}

/** POST /api/email/confirmar { t }: público. Confere o token e marca o e-mail como confirmado. */
export async function confirmarEmail(request, env) {
  let c = {}; try { c = await request.json(); } catch { /* vazio */ }
  const t = String(c?.t ?? '').trim();
  const db = env.DB;
  const falha = erro('Link inválido ou já usado.');
  if (!/^[0-9a-f]{64}$/.test(t)) return falha;
  const row = await db.prepare(`SELECT *, (expira_em <= datetime('now')) AS vencido FROM email_confirmacao WHERE token_hash = ?`).bind(await hashToken(t)).first();
  if (!row || row.usado_em) return falha;
  if (row.vencido) return erro('Esse link venceu. Peça outro.', 410);
  const tabela = row.tipo === 'cliente' ? 'cliente' : 'usuario';
  const id = row.tipo === 'cliente' ? row.ref_id : Number(row.ref_id);
  const conta = await db.prepare(`SELECT id, email FROM ${tabela} WHERE id = ?`).bind(id).first();
  // O e-mail mudou depois do envio: o link antigo não vale mais.
  if (!conta || String(conta.email ?? '').toLowerCase() !== row.email) return falha;
  const agora = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.batch([
    db.prepare(`UPDATE ${tabela} SET email_confirmado_em = ? WHERE id = ?`).bind(agora, conta.id),
    db.prepare('UPDATE email_confirmacao SET usado_em = ? WHERE token_hash = ?').bind(agora, row.token_hash),
  ]);
  return json({ ok: true, tipo: row.tipo });
}
