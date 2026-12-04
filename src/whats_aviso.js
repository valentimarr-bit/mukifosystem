// "Me avisa no WhatsApp quando ficar pronto" — sem conta, sem cadastro.
// Depois de pagar, o cliente toca no botão, o WhatsApp abre com "MUKIFO <código>" e ele só aperta Enviar.
// A mensagem chega pelo webhook da Meta (whats_confirmar.js) e prova que o número é dele:
//   - o pedido passa a avisar "está pronto" nesse número;
//   - o número entra em contato_whats (lista validada); novidades/marketing só se ele marcou a caixa.
// Como foi o cliente quem escreveu primeiro, a Meta abre a janela de 24 h e as respostas do bar nessa janela não são cobradas.
// Envio: API oficial da Meta (WHATSAPP_TOKEN + WHATSAPP_PHONE_ID); sem ela, a izapia (whatsapp.js); sem nenhuma, só confirma o número.
import { json } from './api.js';
import { numeroWhats, enviarTexto as enviarIzapia, configurado as izapiaLigada } from './whatsapp.js';
import { celularValido } from './cliente.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const MINUTOS = 15, LIMITE_HORA = 5;
const agora = (ms = Date.now()) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);
const codigoSeis = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (t) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
function iguais(a, b) { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

export const TEXTO_NOVIDADES = 'Quero receber novidades, promoções e convites do Mukifo por WhatsApp. Posso sair quando quiser respondendo SAIR.';
export const disponivel = (env) => !!numeroWhats(env.WHATSAPP_NUMERO);
const metaLigada = (env) => !!(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_ID);
export const envioLigado = (env) => metaLigada(env) || izapiaLigada(env);

/** Manda um texto pelo canal que estiver ligado. Nunca lança erro. */
export async function enviarWhats(env, celular, texto, enviar = fetch) {
  const para = numeroWhats(celular); if (!para) return { erro: 'número inválido' };
  if (metaLigada(env)) {
    try {
      const r = await enviar(`https://graph.facebook.com/v21.0/${encodeURIComponent(env.WHATSAPP_PHONE_ID)}/messages`, {
        method: 'POST', headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'content-type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: para, type: 'text', text: { body: texto } }) });
      return r.ok ? { ok: true } : { erro: `meta ${r.status}` };
    } catch (e) { return { erro: `sem conexão com a Meta (${e.message})` }; }
  }
  if (izapiaLigada(env)) return enviarIzapia(env, para, texto);
  return { erro: 'envio não configurado' };
}

async function pedidoComChave(db, request, id) {
  const chave = request.headers.get('X-Chave-Pedido') ?? '';
  const p = await db.prepare("SELECT id, numero, status, nome_cliente, token_hash, whats_aviso FROM pedido WHERE id = ? AND origem = 'celular'").bind(id).first();
  if (!p || !chave || !iguais(p.token_hash ?? '', await sha256(chave))) return null;   // mesma resposta para "não existe" e "chave errada"
  return p;
}

/** Código livre nas duas tabelas (conta e pedido usam o mesmo formato "MUKIFO 123456"). */
async function codigoLivre(db) {
  for (let i = 0; i < 20; i++) {
    const c = codigoSeis();
    const [a, b] = await Promise.all([db.prepare('SELECT 1 AS x FROM whats_codigo WHERE codigo = ?').bind(c).first(), db.prepare('SELECT 1 AS x FROM whats_aviso_codigo WHERE codigo = ?').bind(c).first()]);
    if (!a && !b) return c;
  }
  return null;
}

async function pedirCodigo(db, env, request, id) {
  const p = await pedidoComChave(db, request, id); if (!p) return erro('Pedido não encontrado.', 404);
  const numero = numeroWhats(env.WHATSAPP_NUMERO); if (!numero) return erro('O aviso pelo WhatsApp ainda não foi ligado.', 503);
  if (!['recebido', 'preparando', 'pronto'].includes(p.status)) return erro('Esse pedido não está mais em preparo.', 409);
  let c = {}; try { c = await request.json(); } catch { /* vazio */ }
  const bucket = `whats-aviso|${id}|${new Date().toISOString().slice(0, 13)}`;
  await db.prepare('INSERT INTO tentativa (chave, falhas) VALUES (?, 1) ON CONFLICT(chave) DO UPDATE SET falhas = falhas + 1').bind(bucket).run();
  if ((await db.prepare('SELECT falhas FROM tentativa WHERE chave = ?').bind(bucket).first())?.falhas > LIMITE_HORA) return erro('Muitos pedidos de código. Espere um pouco.', 429);
  await db.prepare('DELETE FROM whats_aviso_codigo WHERE expira_em < ?').bind(agora(Date.now() - 86400000)).run();
  await db.prepare('DELETE FROM whats_aviso_codigo WHERE pedido_id = ? AND usado_em IS NULL').bind(id).run();   // o novo troca o anterior
  const codigo = await codigoLivre(db); if (!codigo) return erro('Não consegui gerar o código. Tente de novo.', 500);
  await db.prepare('INSERT INTO whats_aviso_codigo (codigo, pedido_id, novidades, expira_em) VALUES (?, ?, ?, ?)').bind(codigo, id, c?.novidades ? 1 : 0, agora(Date.now() + MINUTOS * 60000)).run();
  const texto = `MUKIFO ${codigo}`;
  return json({ codigo, texto, link: `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` });
}

async function situacao(db, env, request, id) {
  const p = await pedidoComChave(db, request, id); if (!p) return erro('Pedido não encontrado.', 404);
  const fim = p.whats_aviso ? p.whats_aviso.slice(-4) : null;
  return json({ disponivel: disponivel(env), ligado: !!p.whats_aviso, final: fim });
}

/** Rotas do app (sem conta; a chave do pedido prova que é o dono do pedido). */
export async function rotearWhatsAviso(request, env, url) {
  const m = request.method, k = url.pathname.match(/^\/api\/cliente\/pedidos\/([\w-]+)\/whats$/); if (!k) return null;
  if (m === 'POST') return pedirCodigo(env.DB, env, request, k[1]);
  if (m === 'GET') return situacao(env.DB, env, request, k[1]);
  return erro('Método não aceito.', 405);
}

/** Chamado pelo webhook quando o código não é de conta. Devolve true se o código era de um pedido. */
export async function confirmarAvisoPedido(env, codigo, remetente, enviar = fetch) {
  const db = env.DB, local = celularValido(remetente); if (!local) return false;
  const pend = await db.prepare('SELECT pedido_id, novidades FROM whats_aviso_codigo WHERE codigo = ? AND usado_em IS NULL AND expira_em > ?').bind(codigo, agora()).first();
  if (!pend) return false;
  const marcado = await db.prepare('UPDATE whats_aviso_codigo SET usado_em = ?, celular_recebido = ? WHERE codigo = ? AND usado_em IS NULL').bind(agora(), local, codigo).run();
  if (!marcado?.meta?.changes) return true;   // outra mensagem pegou o código um instante antes
  const ped = await db.prepare('SELECT numero, status, nome_cliente FROM pedido WHERE id = ?').bind(pend.pedido_id).first();
  const ops = [
    db.prepare('UPDATE pedido SET whats_aviso = ? WHERE id = ?').bind(local, pend.pedido_id),
    db.prepare(`INSERT INTO contato_whats (celular, nome) VALUES (?, ?)
      ON CONFLICT (celular) DO UPDATE SET ultimo_em = datetime('now'), pedidos = pedidos + 1, nome = COALESCE(excluded.nome, nome)`).bind(local, ped?.nome_cliente ?? null)];
  if (pend.novidades) ops.push(db.prepare("UPDATE contato_whats SET novidades_em = COALESCE(novidades_em, datetime('now')), novidades_texto = ? WHERE celular = ?").bind(TEXTO_NOVIDADES, local));
  await db.batch(ops);
  if (ped) await enviarWhats(env, local, ped.status === 'pronto'
    ? `✅ Pedido ${ped.numero} já está pronto! Pode buscar no balcão mostrando o QR.`
    : `👍 Fechado! Te aviso aqui quando o pedido ${ped.numero} ficar pronto. Pode curtir a noite.`, enviar);
  return true;
}

/** "Sair" pelo WhatsApp: tira das novidades (o aviso de pedido continua, porque foi pedido na hora). */
export async function sairDasNovidades(env, remetente) {
  const local = celularValido(remetente); if (!local) return false;
  const r = await env.DB.prepare('UPDATE contato_whats SET novidades_em = NULL WHERE celular = ? AND novidades_em IS NOT NULL').bind(local).run();
  return !!r?.meta?.changes;
}

/** Manda o aviso do pedido pelo WhatsApp, se o cliente ligou. Nunca derruba quem chamou. */
export async function avisarWhatsPedido(env, pedidoId, texto, enviar = fetch) {
  try {
    const p = await env.DB.prepare('SELECT whats_aviso FROM pedido WHERE id = ?').bind(pedidoId).first();
    if (!p?.whats_aviso) return { enviados: 0 };
    const r = await enviarWhats(env, p.whats_aviso, texto, enviar);
    return { enviados: r.ok ? 1 : 0, erro: r.erro };
  } catch { return { enviados: 0 }; }
}
