// Desempenho: tabela hora × dia (só quando o período tem mais de 1 dia).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const env = { DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' };
let ip = 40;
const chamar = async (caminho, metodo = 'GET', corpo, token = 'segredo-teste') => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': `7.7.7.${ip++ % 250}`, ...(token ? { authorization: `Bearer ${token}` } : {}) } }), env);
  return { status: r.status, corpo: await r.json().catch(() => null) };
};

// Uma venda de balcão paga no horário UTC informado (pago_em) e atribuída ao dia `dia` do turno.
async function venda(dia, pagoEmUtc, quantidade) {
  const prod = (await env.DB.prepare('SELECT id FROM produto WHERE preco_venda IS NOT NULL AND ativo = 1 LIMIT 1').first()).id;
  const id = (await chamar('/api/venda/comandas', 'POST', {})).corpo.comanda.id;
  await chamar(`/api/venda/comandas/${id}/itens`, 'POST', { produto_id: prod, delta: quantidade });
  await chamar(`/api/venda/comandas/${id}/cobrar`, 'POST', { forma: 'dinheiro' });
  await env.DB.prepare('UPDATE pedido SET dia = ?, pago_em = ? WHERE id = ?').bind(dia, pagoEmUtc, id).run();
  return id;
}

test('hora × dia: período de 3 dias traz uma coluna por dia com faturamento e itens', async () => {
  await chamar('/api/venda/trava', 'PUT', { ativa: false });
  const a = await venda('2026-02-10', '2026-02-10 13:05:00', 2);   // 10h de Brasília
  await venda('2026-02-11', '2026-02-11 13:20:00', 3);              // 10h, outro dia
  await venda('2026-02-12', '2026-02-12 22:10:00', 1);              // 19h, outro dia
  await chamar('/api/venda/trava', 'PUT', { ativa: true });

  const d = (await chamar('/api/desempenho?de=2026-02-10&ate=2026-02-12')).corpo;
  assert.equal(d.por_hora_dia.dias.length, 3);
  assert.deepEqual(d.por_hora_dia.dias, ['2026-02-10', '2026-02-11', '2026-02-12']);

  const total = (await env.DB.prepare('SELECT total FROM pedido WHERE id = ?').bind(a).first()).total;
  const linha10 = d.por_hora_dia.linhas.find((l) => l.hora === 10);
  assert.ok(linha10, 'há linha das 10h');
  assert.equal(linha10.por_dia['2026-02-10'].faturamento, Math.round(total * 100) / 100);
  assert.equal(linha10.por_dia['2026-02-10'].itens, 2);
  assert.equal(linha10.por_dia['2026-02-11'].itens, 3);
  assert.equal(d.por_hora_dia.linhas.find((l) => l.hora === 19).por_dia['2026-02-12'].itens, 1);

  // os campos já existentes continuam lá
  assert.ok(Array.isArray(d.hora) && Array.isArray(d.dias) && typeof d.fat === 'number');
});

test('hora × dia: período de 1 dia não traz a tabela', async () => {
  const d = (await chamar('/api/desempenho?de=2026-02-11&ate=2026-02-11')).corpo;
  assert.equal(d.por_hora_dia, null);
});
