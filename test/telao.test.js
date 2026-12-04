// Telão: só o número do pedido, sem nome, celular ou valor. Só pedidos do turno de hoje.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { criarD1 } from './d1-falso.js';
import { rotearTelao } from '../src/telao.js';
import { diaDoTurno } from '../src/venda.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const env = { DB: criarD1([...migracoes, arq('../seed/seed.sql')]) };

const NOME = 'Fulano Teste Sigiloso';
const dia = diaDoTurno();

async function inserir(p) {
  const cols = ['id', 'numero', 'dia', 'origem', 'status', 'nome_cliente', 'celular', 'total', 'pago_em', 'pronto_em', 'retirado_em'];
  const vals = cols.map((c) => p[c] ?? null);
  await env.DB.prepare(`INSERT INTO pedido (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`).bind(...vals).run();
}

async function consultar() {
  const r = await rotearTelao(new Request('https://x/api/telao'), env, new URL('https://x/api/telao'));
  return { r, corpo: await r.json() };
}

test('pedido pago do celular em recebido aparece em preparando', async () => {
  await inserir({ id: 'cel-1', numero: '101', dia, origem: 'celular', status: 'recebido', nome_cliente: NOME, celular: '51999990000', total: 30, pago_em: '2026-12-04 20:00:00' });
  const { corpo } = await consultar();
  assert.deepEqual(corpo.preparando, [{ numero: '101' }]);
});

test('pedido pronto do celular aparece em pronto com pronto_em', async () => {
  await inserir({ id: 'cel-2', numero: '102', dia, origem: 'celular', status: 'pronto', nome_cliente: NOME, total: 20, pago_em: '2026-12-04 20:01:00', pronto_em: '2026-12-04 20:05:00' });
  const { corpo } = await consultar();
  assert.deepEqual(corpo.pronto, [{ numero: '102', pronto_em: '2026-12-04 20:05:00' }]);
});

test('pedido retirado há 10 minutos não aparece', async () => {
  await inserir({ id: 'cel-3', numero: '103', dia, origem: 'celular', status: 'entregue', nome_cliente: NOME, total: 15, pago_em: '2026-12-04 19:00:00', pronto_em: '2026-12-04 19:05:00', retirado_em: null });
  await env.DB.prepare("UPDATE pedido SET retirado_em = datetime('now', '-10 minutes') WHERE id = 'cel-3'").run();
  const { corpo } = await consultar();
  assert.ok(!corpo.pronto.some((x) => x.numero === '103'));
  assert.ok(!corpo.preparando.some((x) => x.numero === '103'));
});

test('pedido retirado há 1 minuto continua em pronto', async () => {
  await inserir({ id: 'cel-4', numero: '104', dia, origem: 'celular', status: 'entregue', nome_cliente: NOME, total: 15, pago_em: '2026-12-04 19:00:00', pronto_em: '2026-12-04 19:05:00' });
  await env.DB.prepare("UPDATE pedido SET retirado_em = datetime('now', '-1 minutes') WHERE id = 'cel-4'").run();
  const { corpo } = await consultar();
  assert.ok(corpo.pronto.some((x) => x.numero === '104'));
});

test('resposta não traz nome, celular nem valor, e vem sem cache', async () => {
  const { r, corpo } = await consultar();
  const texto = JSON.stringify(corpo);
  assert.ok(!texto.includes(NOME));
  assert.ok(!texto.includes('51999990000'));
  for (const chave of ['nome', 'celular', 'total']) {
    assert.ok(!texto.includes(`"${chave}"`), chave);
  }
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('outros caminhos devolvem null', async () => {
  const r = await rotearTelao(new Request('https://x/api/outra'), env, new URL('https://x/api/outra'));
  assert.equal(r, null);
});
