// Lote C: adicionais e opcionais, ficha de produção, comida da equipe, faixa de tempo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { gruposVisiveis, validarEscolha, chaveLinha } from '../src/dominio/opcionais.js';

import '../public/espera.js';
const Espera = globalThis.Espera;
const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const novoEnv = () => ({ DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' });
const chamar = async (env, caminho, corpo, metodo, cab = { authorization: 'Bearer segredo-teste' }) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9', ...cab } }), env);
  const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch { /* texto */ }
  return { status: r.status, corpo: j };
};
const G = (min, max, ops) => ({ id: 1, nome: 'Acomp', minimo: min, maximo: max, opcoes: ops.map(([id, preco, disp = true]) => ({ produto_id: id, nome: 'P' + id, preco, disponivel: disp })) });

test('regras: opção indisponível some; obrigatório sem opção tira o produto; mínimo e máximo', () => {
  assert.equal(gruposVisiveis([G(1, 1, [[10, 0, false]])]), null);
  assert.deepEqual(gruposVisiveis([G(0, 2, [[10, 0, false], [11, 4]])])[0].opcoes.map((o) => o.produto_id), [11]);
  assert.match(validarEscolha([G(1, 1, [[10, 0], [11, 0]])], []).erro, /Escolha uma opção/);
  assert.match(validarEscolha([G(0, 1, [[10, 0], [11, 0]])], [10, 11]).erro, /até 1/);
  assert.match(validarEscolha([G(0, 1, [[10, 0]])], [99]).erro, /não está disponível/);
  assert.deepEqual(validarEscolha([G(1, 2, [[10, 0], [11, 4]])], [11]).opcoes.map((o) => [o.produto_id, o.preco]), [[11, 4]]);
  assert.equal(chaveLinha(5, [3, 1]), chaveLinha(5, [1, 3]));
});

async function montar(env) {
  await chamar(env, '/api/saude');
  const prods = (await chamar(env, '/api/produtos')).corpo;
  const comFicha = prods.filter((p) => p.ficha?.length && p.preco_venda > 0 && !p.agenda);
  const [prato, ovo, feijao] = comFicha;
  const g = (await chamar(env, '/api/opcionais/grupos', { nome: 'Acompanhamento', minimo: 1, maximo: 2 })).corpo.id;
  assert.equal((await chamar(env, `/api/opcionais/grupos/${g}/opcoes`, { produto_id: ovo.id, preco: '4,5' })).status, 201);
  assert.equal((await chamar(env, `/api/opcionais/grupos/${g}/opcoes`, { produto_id: feijao.id, preco: 0 })).status, 201);
  assert.equal((await chamar(env, `/api/opcionais/grupos/${g}/produtos`, { produtos: [prato.id] }, 'PUT')).status, 200);
  return { prato, ovo, feijao, g };
}
const noCardapio = async (env, id) => (await chamar(env, '/api/venda/cardapio')).corpo.categorias.flatMap((c) => c.produtos).find((p) => p.id === id);

test('cardápio mostra os grupos; opção arquivada some; obrigatório sem opção tira o produto', async () => {
  const env = novoEnv(); const { prato, ovo, feijao } = await montar(env);
  const c = await noCardapio(env, prato.id);
  assert.equal(c.grupos[0].opcoes.length, 2);
  await env.DB.prepare('UPDATE produto SET ativo = 0 WHERE id = ?').bind(ovo.id).run();
  assert.deepEqual((await noCardapio(env, prato.id)).grupos[0].opcoes.map((o) => o.produto_id), [feijao.id]);
  await env.DB.prepare('UPDATE produto SET ativo = 0 WHERE id = ?').bind(feijao.id).run();
  assert.equal(await noCardapio(env, prato.id), undefined, 'grupo obrigatório sem opção tira o produto');
});

test('balcão: linha com opcionais vira item pai + filhos, preço soma, baixa usa a ficha do filho', async () => {
  const env = novoEnv(); const { prato, ovo } = await montar(env);
  const cmd = (await chamar(env, '/api/venda/comandas', { mesa: '' })).corpo.comanda;
  assert.equal((await chamar(env, `/api/venda/comandas/${cmd.id}/itens`, { produto_id: prato.id, delta: 1 })).status, 409, 'produto com grupo pede escolha');
  assert.equal((await chamar(env, `/api/venda/comandas/${cmd.id}/itens`, { produto_id: prato.id, delta: 1, opcionais: [] })).status, 409, 'obrigatório');
  const r = await chamar(env, `/api/venda/comandas/${cmd.id}/itens`, { produto_id: prato.id, delta: 1, opcionais: [ovo.id] });
  assert.equal(r.status, 200);
  const pai = r.corpo.comanda.itens.find((i) => !i.pai_id), filho = r.corpo.comanda.itens.find((i) => i.pai_id);
  assert.equal(filho.pai_id, pai.id); assert.equal(filho.nome, '+ ' + ovo.produto); assert.equal(filho.preco, 4.5);
  assert.equal(r.corpo.comanda.total, Math.round((pai.preco + 4.5) * 100) / 100);
  const mais = await chamar(env, `/api/venda/comandas/${cmd.id}/itens`, { item_id: pai.id, delta: 1 });
  assert.deepEqual(mais.corpo.comanda.itens.map((i) => i.quantidade), [2, 2]);
  const ins = (await env.DB.prepare('SELECT insumo_id FROM ficha_tecnica WHERE produto_id = ? LIMIT 1').bind(ovo.id).first()).insumo_id;
  const est = async () => (await env.DB.prepare('SELECT COALESCE(SUM(quantidade), 0) AS q FROM movimento_estoque WHERE insumo_id = ?').bind(ins).first()).q;
  const antes = await est();
  const cob = await chamar(env, `/api/venda/comandas/${cmd.id}/cobrar`, { forma: 'dinheiro' });
  await chamar(env, `/api/venda/cobrancas/${cob.corpo.cobranca_id}/confirmar`, {});
  assert.ok(await est() < antes, 'o opcional baixou o estoque pela ficha dele');
});

test('app: pedido com opcionais confere a escolha e grava os filhos', async () => {
  const env = novoEnv(); const { prato, ovo, feijao } = await montar(env);
  await chamar(env, '/api/venda/pix', { chave: 'bar@mukifo.app' }, 'PUT');
  const sem = {};
  assert.equal((await chamar(env, '/api/cliente/pedidos', { nome: 'Ana', itens: [{ produto_id: prato.id, quantidade: 1 }] }, undefined, sem)).status, 409);
  const r = await chamar(env, '/api/cliente/pedidos', { nome: 'Ana', itens: [{ produto_id: prato.id, quantidade: 2, opcionais: [feijao.id, ovo.id] }] }, undefined, sem);
  assert.equal(r.status, 201, JSON.stringify(r.corpo));
  const { results } = await env.DB.prepare('SELECT produto_id, quantidade, preco, pai_id FROM item_pedido WHERE pedido_id = ? ORDER BY id').bind(r.corpo.id).all();
  assert.equal(results.length, 3); assert.ok(results.slice(1).every((x) => x.pai_id && x.quantidade === 2));
  assert.equal(r.corpo.total, Math.round(2 * (results[0].preco + 4.5) * 100) / 100);
});

test('ficha de produção: produzir baixa os ingredientes na proporção', async () => {
  const env = novoEnv(); await chamar(env, '/api/saude');
  const prod = await env.DB.prepare('SELECT id FROM insumo WHERE producao_propria = 1 LIMIT 1').first();
  const ing = await env.DB.prepare("SELECT id, conteudo FROM insumo WHERE producao_propria = 0 AND unidade_ficha IN ('g', 'ml') LIMIT 1").first();
  assert.equal((await chamar(env, `/api/insumos/${prod.id}/producao`, { rendimento: '2', ingredientes: [{ insumo_id: ing.id, quantidade: '500' }] }, 'PUT')).status, 200);
  const est = async (id) => (await env.DB.prepare('SELECT COALESCE(SUM(quantidade), 0) AS q FROM movimento_estoque WHERE insumo_id = ?').bind(id).first()).q;
  const nome = (await env.DB.prepare('SELECT nome FROM insumo WHERE id = ?').bind(prod.id).first()).nome;
  const a0 = await est(ing.id), p0 = await est(prod.id);
  assert.equal((await chamar(env, '/api/compras', { fornecedor: null, itens: [{ insumo: nome, quantidade: 4 }] })).status, 201);
  assert.equal(await est(prod.id), p0 + 4);
  assert.ok(Math.abs((a0 - await est(ing.id)) - (4 / 2) * (500 / ing.conteudo)) < 1e-6);
});

test('comida da equipe: produto interno fora do cardápio; baixa sem venda e entra no financeiro', async () => {
  const env = novoEnv(); await chamar(env, '/api/saude');
  const p = (await chamar(env, '/api/produtos')).corpo.find((x) => x.ficha?.length && x.preco_venda > 0 && !x.agenda);
  const atual = (await chamar(env, '/api/produtos/' + p.id)).corpo.produto ?? (await chamar(env, '/api/produtos/' + p.id)).corpo;
  const put = await chamar(env, '/api/produtos/' + p.id, { ...atual, interno: true, ficha: atual.ficha.map((f) => ({ insumo_id: f.insumo_id, quantidade: f.quantidade })) }, 'PUT');
  assert.equal(put.status, 200, JSON.stringify(put.corpo));
  assert.equal(await noCardapio(env, p.id), undefined);
  const r = await chamar(env, '/api/atividades/comida', { produto_id: p.id, quantidade: 2 });
  assert.equal(r.status, 200);
  const mov = await env.DB.prepare("SELECT COUNT(*) AS n FROM movimento_estoque WHERE tipo = 'interno'").first();
  assert.ok(mov.n > 0);
  const vendas = await env.DB.prepare("SELECT COUNT(*) AS n FROM pedido WHERE origem <> 'relatorio'").first();
  assert.equal(vendas.n, 0, 'sem faturamento');
});

test('faixa de tempo: margem soma ao tempo mostrado', async () => {
  assert.equal(Espera.texto(Espera.estimar({ padrao_min: 5, margem_min: 10 }, [{ tempo: 5, q: 1 }])), '⏱ Tempo estimado: 5 a 15 min');
  assert.equal(Espera.texto(Espera.estimar({ padrao_min: 5 }, [{ tempo: 5, q: 1 }])), '⏱ Tempo estimado: ~5 min');
  const env = novoEnv(); await chamar(env, '/api/saude');
  assert.equal((await chamar(env, '/api/producao/ajustes', { margem_min: 7 })).status, 400);
  assert.equal((await chamar(env, '/api/producao/ajustes', { margem_min: 10, pessoas: 2 })).corpo.margem_min, 10);
  assert.equal((await chamar(env, '/api/venda/cardapio')).corpo.espera.margem_min, 10);
});
