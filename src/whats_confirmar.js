// Confirmar celular pelo WhatsApp (grátis). O cliente toca em "Confirmar", recebe um código de 6 dígitos
// e manda a mensagem "MUKIFO <código>" para o número do bar. A Meta avisa o sistema pelo webhook (API oficial).
// Conta: o bar não responde. Pedido sem conta (whats_aviso.js): responde dentro da janela de 24 h aberta pelo cliente. Segredos: WHATSAPP_NUMERO, WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET.
import { json } from './api.js';
import { igual } from './auth.js';
import { celularValido } from './cliente.js';
import { numeroWhats } from './whatsapp.js';
import { confirmarAvisoPedido, sairDasNovidades } from './whats_aviso.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const MINUTOS = 10, LIMITE_HORA = 5;
const agora = (ms = Date.now()) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);

/** Celular sem o 9 depois do DDD (11 dígitos com 9 → 10 dígitos). Só mexe se o terceiro dígito for 9. */
const semNove = (d) => (d.length === 11 && d[2] === '9' ? d.slice(0, 2) + d.slice(3) : d);
/** Dois celulares são o mesmo se forem iguais, com ou sem o 9 depois do DDD. */
export function mesmoCelular(a, b) {
  const x = celularValido(a), y = celularValido(b);
  return !!x && !!y && semNove(x) === semNove(y);
}
/** As duas grafias de um celular (com e sem o 9), para achar conta que já use esse número. */
export function variantesCelular(celular) {
  const d = celularValido(celular); if (!d) return [];
  return d.length === 11 && d[2] === '9' ? [d, semNove(d)] : d.length === 10 ? [d, d.slice(0, 2) + '9' + d.slice(2)] : [d];
}
/** Código dentro do texto: "MUKIFO 123456" (sem diferenciar maiúscula, aceita espaços). */
export function extrairCodigo(texto) { return String(texto ?? '').match(/MUKIFO\s*(\d{6})/i)?.[1] ?? null; }

const codigoSeis = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');

/** Assinatura da Meta: 'sha256=' + HMAC-SHA256(corpo bruto, chave secreta do app). */
export async function assinaturaValida(corpo, cabecalho, segredo) {
  if (!cabecalho || !segredo || !cabecalho.startsWith('sha256=')) return false;
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(corpo)));
  const esperada = 'sha256=' + [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
  return igual(esperada, cabecalho);
}

async function gerarCodigo(db, clienteId) {
  // códigos velhos (vencidos há mais de um dia) saem para liberar espaço; os usados ficam até lá
  await db.prepare("DELETE FROM whats_codigo WHERE expira_em < ?").bind(agora(Date.now() - 86400000)).run();
  await db.prepare('DELETE FROM whats_codigo WHERE cliente_id = ? AND usado_em IS NULL').bind(clienteId).run();   // o código novo troca os anteriores
  for (let i = 0; i < 20; i++) {
    const codigo = codigoSeis();
    if (!(await db.prepare('SELECT 1 AS x FROM whats_codigo WHERE codigo = ?').bind(codigo).first())) return codigo;
  }
  return null;
}

async function pedirCodigo(request, env, cli) {
  const db = env.DB;
  const numero = numeroWhats(env.WHATSAPP_NUMERO);
  if (!numero) return erro('A confirmação por WhatsApp ainda não foi ligada.', 503);
  const bucket = `whats-codigo|${cli.id}|${new Date().toISOString().slice(0, 13)}`;   // mesmo contador por hora do "esqueci a senha"
  await db.prepare('INSERT INTO tentativa (chave, falhas) VALUES (?, 1) ON CONFLICT(chave) DO UPDATE SET falhas = falhas + 1').bind(bucket).run();
  if ((await db.prepare('SELECT falhas FROM tentativa WHERE chave = ?').bind(bucket).first())?.falhas > LIMITE_HORA) return erro('Muitos pedidos de código. Espere 1 hora e tente de novo.', 429);
  const codigo = await gerarCodigo(db, cli.id);
  if (!codigo) return erro('Não consegui gerar o código. Tente de novo.', 500);
  const expira = agora(Date.now() + MINUTOS * 60000);
  await db.prepare('INSERT INTO whats_codigo (codigo, cliente_id, expira_em) VALUES (?, ?, ?)').bind(codigo, cli.id, expira).run();
  const texto = `MUKIFO ${codigo}`;
  return json({ codigo, texto, link: `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, expira_em: new Date(Date.now() + MINUTOS * 60000).toISOString() });
}

/** Situação para a tela (a tela consulta a cada 3 s). em_uso vale só para o último código pedido. */
async function situacao(db, cli) {
  const ultimo = await db.prepare('SELECT resultado FROM whats_codigo WHERE cliente_id = ? ORDER BY criado_em DESC, rowid DESC LIMIT 1').bind(cli.id).first();
  const quem = await db.prepare('SELECT celular, celular_verificado_em FROM cliente WHERE id = ?').bind(cli.id).first();
  return json({ verificado: !!quem?.celular_verificado_em, celular: quem?.celular ?? null, em_uso: !quem?.celular_verificado_em && ultimo?.resultado === 'em_uso' });
}

/** Rotas do cliente logado (chamado por rotearConta, que já barra quem não entrou). */
export async function rotearWhatsConta(request, env, cli) {
  const m = request.method, p = new URL(request.url).pathname;
  if (m === 'POST' && p === '/api/conta/whats/codigo') return pedirCodigo(request, env, cli);
  if (m === 'GET' && p === '/api/conta/whats/status') return situacao(env.DB, cli);
  return null;
}

/** Quem entrou no pedido: o celular (com 55) vira o formato da conta. */
async function confirmar(db, codigo, remetente) {
  const local = celularValido(remetente); if (!local) return;   // número que não é celular brasileiro: ignora
  const pendente = await db.prepare("SELECT cliente_id FROM whats_codigo WHERE codigo = ? AND usado_em IS NULL AND expira_em > ?").bind(codigo, agora()).first();
  if (!pendente) return;   // errado, vencido ou já usado: nada muda
  const marcado = await db.prepare('UPDATE whats_codigo SET usado_em = ?, celular_recebido = ? WHERE codigo = ? AND usado_em IS NULL AND expira_em > ?').bind(agora(), local, codigo, agora()).run();
  if (!marcado?.meta?.changes) return;   // outra mensagem pegou o código um instante antes
  const cid = pendente.cliente_id;
  const [grafia, outraGrafia = ''] = variantesCelular(local);
  const outro = await db.prepare('SELECT id FROM cliente WHERE id <> ? AND celular IN (?, ?) LIMIT 1').bind(cid, grafia, outraGrafia).first();
  if (outro) { await db.prepare("UPDATE whats_codigo SET resultado = 'em_uso' WHERE codigo = ?").bind(codigo).run(); return; }
  const cli = await db.prepare('SELECT celular FROM cliente WHERE id = ?').bind(cid).first();
  const novo = cli?.celular && mesmoCelular(cli.celular, local) ? cli.celular : local;   // mesmo número (com ou sem o 9): mantém o que já estava salvo
  await db.batch([
    db.prepare("UPDATE cliente SET celular = ?, celular_verificado_em = ? WHERE id = ?").bind(novo, agora(), cid),
    db.prepare("UPDATE whats_codigo SET resultado = 'ok' WHERE codigo = ?").bind(codigo)]);
}

/** Webhook da Meta. GET: verificação (token). POST: mensagens (assinatura). Nunca responde mensagem ao cliente. */
export async function rotearWebhookWhats(request, env) {
  if (request.method === 'GET') {
    const u = new URL(request.url), modo = u.searchParams.get('hub.mode'), token = u.searchParams.get('hub.verify_token') ?? '';
    if (modo === 'subscribe' && env.WHATSAPP_VERIFY_TOKEN && igual(token, env.WHATSAPP_VERIFY_TOKEN)) return new Response(u.searchParams.get('hub.challenge') ?? '', { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    return new Response('Proibido', { status: 403 });
  }
  if (request.method !== 'POST') return erro('Método não aceito.', 405);
  const corpo = await request.text();
  if (!(await assinaturaValida(corpo, request.headers.get('X-Hub-Signature-256'), env.WHATSAPP_APP_SECRET))) return erro('Assinatura inválida.', 401);
  let dados = null; try { dados = JSON.parse(corpo); } catch { /* corpo inválido: responde 200 mesmo assim */ }
  for (const entrada of dados?.entry ?? []) for (const mudanca of entrada?.changes ?? []) for (const msg of mudanca?.value?.messages ?? []) {
    if (msg?.type !== 'text') continue;
    const codigo = extrairCodigo(msg.text?.body);
    if (codigo) { if (!(await confirmarAvisoPedido(env, codigo, msg.from))) await confirmar(env.DB, codigo, msg.from); }   // pedido sem conta primeiro; senão, conta
    else if (/^\s*sair\s*$/i.test(msg.text?.body ?? '')) await sairDasNovidades(env, msg.from);
  }
  return json({ ok: true });
}
