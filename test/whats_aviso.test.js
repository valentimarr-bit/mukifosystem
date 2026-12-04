// "Me avisa no WhatsApp" sem conta: pedido sem celular, código do pedido, webhook confirma o número, aviso de pronto, SAIR.
// Nada sai para a internet: o fetch global é trocado por um falso que só anota as mensagens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { avisarPedido } from '../src/push.js';
import { TEXTO_NOVIDADES } from '../src/whats_aviso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const SEGREDO = 'segredo-app-teste';
const novoEnv = (extra = {}) => ({
  DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste',
  WHATSAPP_NUMERO: '5551999990000', WHATSAPP_VERIFY_TOKEN: 'v', WHATSAPP_APP_SECRET: SEGREDO, WHATSAPP_TOKEN: 'tk', WHATSAPP_PHONE_ID: '123', ...extra,
});

const enviadas = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, op) => {
  if (String(url).startsWith('https://graph.facebook.com/')) { enviadas.push({ url: String(url), corpo: JSON.parse(op.body) }); return new Response('{}', { status: 200 }); }
  return fetchReal(url, op);
};

const chamar = async (env, caminho, corpo, cab = {}, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.30', ...cab } }), env);
  const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch { /* texto */ }
  return { status: r.status, corpo: j };
};
const assinar = async (texto) => {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(SEGREDO), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return 'sha256=' + [...new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texto)))].map((b) => b.toString(16).padStart(2, '0')).join('');
};
const mensagem = (texto, de = '5551988887777') => JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: de, type: 'text', text: { body: texto } }] } }] }] });
const webhook = async (env, corpo) => worker.fetch(new Request('https://mukifo.test/api/whatsapp/webhook', { method: 'POST', body: corpo, headers: { 'X-Hub-Signature-256': await assinar(corpo) } }), env);

const hash = (t) => createHash('sha256').update(t).digest('hex');
async function pedidoPago(env, id = 'app-1', chave = 'chave-1', numero = 'C7') {
  await chamar(env, '/api/saude');   // monta o banco
  await env.DB.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, nome_cliente, token_hash, total, pago_em, expira_em)
    VALUES (?, ?, '2026-12-04', 'celular', 'recebido', 'Carolina', ?, 10, datetime('now'), datetime('now', '+15 minutes'))`).bind(id, numero, hash(chave)).run();
  return { id, chave };
}

test('pedido pelo app sem celular é aceito; celular errado ainda é recusado', async () => {
  const env = novoEnv();
  await chamar(env, '/api/saude');
  await env.DB.prepare("INSERT INTO configuracao (chave, valor) VALUES ('pix_chave', 'bar@mukifo.app') ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").run();
  const prod = await env.DB.prepare('SELECT id FROM produto WHERE ativo = 1 AND preco_venda > 0 AND agenda IS NULL LIMIT 1').first();
  const sem = await chamar(env, '/api/cliente/pedidos', { nome: 'Carol', itens: [{ produto_id: prod.id, quantidade: 1 }] });
  assert.equal(sem.status, 201, JSON.stringify(sem.corpo));
  const errado = await chamar(env, '/api/cliente/pedidos', { nome: 'Carol', celular: '123', itens: [{ produto_id: prod.id, quantidade: 1 }] });
  assert.equal(errado.status, 400);
});

test('código do pedido: precisa da chave do pedido e só com o WhatsApp ligado', async () => {
  const env = novoEnv(); const p = await pedidoPago(env);
  assert.equal((await chamar(env, `/api/cliente/pedidos/${p.id}/whats`, {}, { 'X-Chave-Pedido': 'errada' })).status, 404);
  const ok = await chamar(env, `/api/cliente/pedidos/${p.id}/whats`, {}, { 'X-Chave-Pedido': p.chave });
  assert.equal(ok.status, 200);
  assert.match(ok.corpo.link, /^https:\/\/wa\.me\/5551999990000\?text=MUKIFO%20\d{6}$/);
  const desligado = novoEnv({ WHATSAPP_NUMERO: '' }); const q = await pedidoPago(desligado);
  assert.equal((await chamar(desligado, `/api/cliente/pedidos/${q.id}/whats`, {}, { 'X-Chave-Pedido': q.chave })).status, 503);
  assert.equal((await chamar(desligado, `/api/cliente/pedidos/${q.id}/whats`, undefined, { 'X-Chave-Pedido': q.chave })).corpo.disponivel, false);
});

test('mensagem com o código confirma o número, guarda o contato e responde; pronto avisa no WhatsApp', async () => {
  enviadas.length = 0;
  const env = novoEnv(); const p = await pedidoPago(env);
  const { corpo } = await chamar(env, `/api/cliente/pedidos/${p.id}/whats`, { novidades: true }, { 'X-Chave-Pedido': p.chave });
  assert.equal((await webhook(env, mensagem(corpo.texto))).status, 200);
  const st = await chamar(env, `/api/cliente/pedidos/${p.id}/whats`, undefined, { 'X-Chave-Pedido': p.chave });
  assert.equal(st.corpo.ligado, true); assert.equal(st.corpo.final, '7777');
  const c = await env.DB.prepare('SELECT * FROM contato_whats WHERE celular = ?').bind('51988887777').first();
  assert.equal(c.nome, 'Carolina'); assert.ok(c.novidades_em); assert.equal(c.novidades_texto, TEXTO_NOVIDADES);
  assert.equal(enviadas.length, 1); assert.match(enviadas[0].corpo.text.body, /Te aviso aqui quando o pedido C7/);
  await avisarPedido(env, p.id, { titulo: 'Seu pedido está pronto! 🎉', corpo: 'Pedido C7: pode buscar.', etapa: 'pronto' });
  assert.equal(enviadas.length, 2); assert.equal(enviadas[1].corpo.to, '5551988887777'); assert.match(enviadas[1].corpo.text.body, /pronto/);
  await avisarPedido(env, p.id, { titulo: 'Começamos', corpo: '...', etapa: 'preparando' });
  assert.equal(enviadas.length, 2, 'só avisa no WhatsApp quando fica pronto');
  // o mesmo código de novo não faz nada
  await webhook(env, mensagem(corpo.texto)); assert.equal(enviadas.length, 2);
});

test('sem a caixa marcada não entra em novidades; SAIR tira das novidades', async () => {
  const env = novoEnv(); const p = await pedidoPago(env);
  const a = await chamar(env, `/api/cliente/pedidos/${p.id}/whats`, {}, { 'X-Chave-Pedido': p.chave });
  await webhook(env, mensagem(a.corpo.texto, '5551977776666'));
  assert.equal((await env.DB.prepare('SELECT novidades_em FROM contato_whats WHERE celular = ?').bind('51977776666').first()).novidades_em, null);
  const q = await pedidoPago(env, 'app-2', 'chave-2', 'C8');
  const b = await chamar(env, `/api/cliente/pedidos/${q.id}/whats`, { novidades: true }, { 'X-Chave-Pedido': q.chave });
  await webhook(env, mensagem(b.corpo.texto, '5551977776666'));
  const c = await env.DB.prepare('SELECT novidades_em, pedidos FROM contato_whats WHERE celular = ?').bind('51977776666').first();
  assert.ok(c.novidades_em); assert.equal(c.pedidos, 2);
  await webhook(env, mensagem('sair', '5551977776666'));
  assert.equal((await env.DB.prepare('SELECT novidades_em FROM contato_whats WHERE celular = ?').bind('51977776666').first()).novidades_em, null);
});
