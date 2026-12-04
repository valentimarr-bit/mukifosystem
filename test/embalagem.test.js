// Embalagens por produto: uma para delivery e outra para salão; a venda baixa a certa, ou nenhuma.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { darBaixa } from '../src/venda.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const todas = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const env = { DB: criarD1([...todas, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' };
const chamar = async (caminho, corpo, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', authorization: 'Bearer segredo-teste' } }), env);
  return { status: r.status, corpo: await r.json() };
};
const baixa = async (pedido, insumo) => (await env.DB.prepare("SELECT COALESCE(SUM(quantidade), 0) AS q FROM movimento_estoque WHERE tipo = 'venda' AND referencia = ? AND insumo_id = ?").bind(pedido, insumo).first()).q;

test('embalagem: delivery baixa a de delivery, salão baixa a de salão, e valida o insumo', async () => {
  const ins = (await env.DB.prepare('SELECT id FROM insumo ORDER BY id LIMIT 2').all()).results.map((r) => r.id);
  const [dId, sId] = ins;
  const ruim = await chamar('/api/produtos', { nome: 'Teste Emb', preco_venda: 10, embalagem_delivery_id: 99999 });
  assert.equal(ruim.status, 400);
  const criado = await chamar('/api/produtos', { nome: 'Teste Emb', preco_venda: 10, embalagem_delivery_id: dId, embalagem_salao_id: sId });
  assert.equal(criado.status, 201);
  const p = criado.corpo.produto;
  assert.equal(p.embalagem_delivery_id, dId); assert.equal(p.embalagem_salao_id, sId);
  for (const [id, externo] of [['ped-salao', false], ['ped-delivery', true]]) {
    await env.DB.prepare("INSERT INTO pedido (id, numero, dia, origem, status, pago_em) VALUES (?, ?, '2026-12-04', 'balcao', 'entregue', datetime('now'))").bind(id, id).run();
    await env.DB.prepare('INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES (?, ?, ?, 2, 10)').bind(id, p.id, 'Teste Emb').run();
    if (externo) await env.DB.prepare("INSERT INTO pedido_externo (id, canal, ref_externa, numero_canal, tipo, cliente, total_canal, taxa_entrega, itens_sem_vinculo) VALUES (?, 'ifood', 'x1', '1', 'delivery', 'c', 20, 0, 0)").bind(id).run();
    await darBaixa(env.DB, id);
  }
  const conteudo = async (id) => (await env.DB.prepare('SELECT conteudo FROM insumo WHERE id = ?').bind(id).first()).conteudo;
  assert.ok(Math.abs((await baixa('ped-salao', sId)) + 2 / await conteudo(sId)) < 1e-9, 'salão: 2 embalagens de salão');
  assert.equal(await baixa('ped-salao', dId), 0, 'salão não baixa a de delivery');
  assert.ok(Math.abs((await baixa('ped-delivery', dId)) + 2 / await conteudo(dId)) < 1e-9, 'delivery: 2 embalagens de delivery');
  assert.equal(await baixa('ped-delivery', sId), 0, 'delivery não baixa a de salão');
  const sem = await chamar('/api/produtos/' + p.id, { nome: 'Teste Emb', preco_venda: 10, embalagem_delivery_id: '', embalagem_salao_id: null, ativo: true }, 'PUT');
  assert.equal(sem.corpo.produto.embalagem_salao_id, null, 'dá para ficar sem embalagem');
});

test('impressora: cada categoria tem o seu setor; o produto ainda pode ter setor próprio', async () => {
  const { setorDe } = await import('../src/impressao.js');
  const mapa = new Map([['Combos da casa', 'cozinha']]);
  assert.equal(setorDe(null, 'Combos da casa', mapa), 'cozinha');
  assert.equal(setorDe('drinks', 'Combos da casa', mapa), 'drinks', 'setor do produto vence o da categoria');
  assert.equal(setorDe(null, 'Drinks', mapa), 'drinks', 'sem linha, vale a regra automática');
  const cats = await chamar('/api/impressao/categorias');
  assert.equal(cats.status, 200);
  assert.ok(cats.corpo.categorias.length > 0);
  const cat = cats.corpo.categorias[0].categoria;
  assert.equal((await chamar('/api/impressao/categorias', { categoria: cat, setor: 'cozinha' }, 'PUT')).status, 200);
  assert.equal((await chamar('/api/impressao/categorias')).corpo.categorias.find((c) => c.categoria === cat).setor, 'cozinha');
  assert.equal((await chamar('/api/impressao/categorias', { categoria: cat, setor: 'xis' }, 'PUT')).status, 400);
});
