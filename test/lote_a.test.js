// Lote A: confiança e prazo de entrega, vários fornecedores por insumo, histórico de compras.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { comandosSql } from '../src/banco/dividir.js';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { estoqueMinimo, diasExtras, painelEstoque } from '../src/dominio/estoque.js';
import { historicoCompras } from '../src/dominio/compras.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const todas = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const ADMIN = { authorization: 'Bearer segredo-teste' };
const novoEnv = (arquivos = [...todas, arq('../seed/seed.sql')]) => ({ DB: criarD1(arquivos), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' });
const chamar = async (env, caminho, corpo, metodo, cab = ADMIN) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', ...cab } }), env);
  const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch { /* texto */ }
  return { status: r.status, corpo: j };
};

test('migração: principal e "outros fornecedores" viram vínculos (sem acento e maiúscula); o que não casa fica no texto', async () => {
  // banco antigo: migrações até a 0045 e o seed já carregado; um texto escrito sem acento; depois chega a 0046
  const db = criarD1([...todas.filter((f) => !/0046_/.test(f)), arq('../seed/seed.sql')]);
  await db.prepare("UPDATE insumo SET outros_fornecedores = 'sanguine ; Fornecedor Que Nao Existe' WHERE id = 2").run();
  for (const c of comandosSql(readFileSync(todas.find((f) => /0046_/.test(f)), 'utf-8'))) await db.prepare(c).run();
  const vinc = async (id) => (await db.prepare(`SELECT f.nome, x.principal FROM insumo_fornecedor x JOIN fornecedor f ON f.id = x.fornecedor_id
    WHERE x.insumo_id = ? ORDER BY x.principal DESC, f.nome`).bind(id).all()).results.map((v) => [v.nome, v.principal]);
  assert.deepEqual(await vinc(1), [['Sanguiné', 1], ['NW', 0]]);
  assert.ok((await vinc(2)).some(([n, p]) => n === 'Sanguiné'), 'sem acento casa com acento');
  const env = { DB: db, ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' };
  const d = await chamar(env, '/api/insumos/2');
  assert.deepEqual(d.corpo.outros_texto, ['Fornecedor Que Nao Existe'], 'o que não casou continua visível');
});

test('folga por confiança: NULL/razoável não muda nada; pouco confiável soma 15 p.p.', () => {
  const i = { nome: 'X', arredondamento: 'inteiro_cima' }, c = [1, 1, 1, 3, 3, 1];
  assert.equal(estoqueMinimo(i, c, 'quinta', 0.2), estoqueMinimo(i, c, 'quinta', 0.2, 0));
  const base = { insumos: [{ nome: 'X', conteudo: 1, arredondamento: 'inteiro_cima', consumo_sabado_ref: 3 }], produtos: [], historico: [], atual: new Map(), dia: 'quinta' };
  const normal = painelEstoque(base)[0], razoavel = painelEstoque({ ...base, insumos: [{ ...base.insumos[0], confianca_efetiva: 'razoavel' }] })[0];
  const pouco = painelEstoque({ ...base, insumos: [{ ...base.insumos[0], confianca_efetiva: 'pouco' }] })[0];
  assert.equal(razoavel.minimo_quinta, normal.minimo_quinta);
  // quinta sem histórico: 1/3 + 1 + 1 + 1/3 sábados × 3 = 8 → 8 × 1,2 = 9,6 → 10; com 35%: 10,8 → 11
  assert.equal(normal.minimo_quinta, 10); assert.equal(pouco.minimo_quinta, 11);
});

test('prazo de entrega maior que a cobertura: soma os dias extras e avisa a antecedência', () => {
  assert.equal(diasExtras(null, 'segunda'), 0); assert.equal(diasExtras(2, 'segunda'), 0); assert.equal(diasExtras(3, 'segunda'), 1); assert.equal(diasExtras(6, 'quinta'), 2);
  const base = { insumos: [{ nome: 'X', conteudo: 1, arredondamento: 'inteiro_cima', consumo_sabado_ref: 3 }], produtos: [], historico: [], atual: new Map(), dia: 'segunda' };
  const sem = painelEstoque(base)[0], com = painelEstoque({ ...base, insumos: [{ ...base.insumos[0], entrega_efetiva: 3 }] })[0];
  // segunda cobre ter+qua (1 + 1 = 2 → 2,4 → 3); +1 dia (quinta, 1) = 3 → 3,6 → 4
  assert.equal(sem.minimo_segunda, 3); assert.equal(com.minimo_segunda, 4);
  assert.equal(sem.antecedencia, null); assert.equal(com.antecedencia, 3);
  assert.equal(com.antecedencia_quinta, null, 'quinta cobre 4 dias: 3 dias de entrega chega a tempo');
});

test('histórico de compras: variação contra a anterior, período, médio ponderado e agrupamento por mês', () => {
  const h = historicoCompras([
    { data: '2026-10-01', fornecedor: 'A', quantidade: 2, valor_pago: 100 },
    { data: '2026-10-20', fornecedor: 'B', quantidade: 1, valor_pago: null },
    { data: '2026-11-05', fornecedor: 'A', quantidade: 2, valor_pago: 110 }]);
  assert.equal(h.agrupado, false);
  assert.deepEqual(h.linhas.map((l) => l.preco), [50, null, 55]);
  assert.equal(h.linhas[2].variacao, 10); assert.equal(h.resumo.variacao_periodo, 10); assert.equal(h.resumo.preco_medio, 52.5);
  const muitas = Array.from({ length: 14 }, (_, k) => ({ data: `2026-${k < 7 ? '10' : '11'}-${String(k + 1).padStart(2, '0')}`, fornecedor: 'A', quantidade: 1, valor_pago: k < 7 ? 10 : 12 }));
  const g = historicoCompras(muitas);
  assert.equal(g.agrupado, true); assert.deepEqual(g.linhas.map((x) => [x.mes, x.compras, x.preco, x.variacao]), [['2026-10', 7, 10, null], ['2026-11', 7, 12, 20]]);
  assert.equal(historicoCompras(muitas, { agrupar: false }).linhas.length, 14);
});

test('API do insumo: confiança, fornecedores com ⭐ principal e histórico de compras', async () => {
  const env = novoEnv();
  const d = await chamar(env, '/api/insumos/1');
  assert.equal(d.status, 200); assert.equal(d.corpo.fornecedores[0].principal, true);
  assert.equal((await chamar(env, '/api/insumos/1', { confianca: 'nada' }, 'PUT')).status, 400);
  const s = await chamar(env, '/api/insumos/1', { confianca: 'pouco', entrega_dias: '5' }, 'PUT');
  assert.equal(s.corpo.efetivo.confianca, 'pouco'); assert.equal(s.corpo.efetivo.entrega_dias, 5);
  const est = (await chamar(env, '/api/estoque?dia=quinta')).corpo.itens.find((i) => i.insumo_id === 1);
  assert.equal(est.confianca, 'pouco'); assert.equal(est.antecedencia_quinta, 5);
  // adicionar outro fornecedor e trocar o principal
  const add = await chamar(env, '/api/insumos/1/fornecedores', { fornecedor_id: 1 });
  assert.equal(add.status, 201); assert.ok(add.corpo.fornecedores.some((f) => f.id === 1 && !f.principal));
  const princ = await chamar(env, '/api/insumos/1/fornecedores/1/principal', {}, 'PUT');
  assert.equal(princ.corpo.fornecedores[0].id, 1);
  assert.equal((await env.DB.prepare('SELECT fornecedor_id FROM insumo WHERE id = 1').first()).fornecedor_id, 1);
  assert.equal((await chamar(env, '/api/insumos/1/fornecedores/1', null, 'DELETE')).status, 409, 'não tira o principal');
  // histórico
  await chamar(env, '/api/compras', { fornecedor: 'Tomazoni', data: new Date().toISOString().slice(0, 10), itens: [{ insumo: 'Cachaça Ypióca Ouro', quantidade: 2, valor_pago: 80 }] });
  const h = await chamar(env, '/api/insumos/1/compras?meses=6');
  assert.equal(h.status, 200); assert.equal(h.corpo.resumo.compras, 1); assert.equal(h.corpo.linhas[0].preco, 40);
  // itens do fornecedor
  const fi = await chamar(env, '/api/fornecedores/1/insumos');
  assert.ok(fi.corpo.insumos.some((i) => i.id === 1 && i.principal));
  // folga por confiança
  const fo = await chamar(env, '/api/estoque/folgas', { pouco: '20' }, 'PUT');
  assert.equal(fo.corpo.folgas.pouco, 0.2);
  assert.equal((await chamar(env, '/api/insumos/1', undefined, undefined, {})).status, 401);
});

test('fornecedor guarda confiança e prazo de entrega', async () => {
  const env = novoEnv();
  const r = await chamar(env, '/api/fornecedores/2', { nome: 'NW', confianca: 'muito', entrega_dias: 3 }, 'PUT');
  assert.equal(r.status, 200);
  const f = (await chamar(env, '/api/fornecedores')).corpo.fornecedores.find((x) => x.id === 2);
  assert.equal(f.confianca, 'muito'); assert.equal(f.entrega_dias, 3);
  assert.equal((await chamar(env, '/api/fornecedores/2', { nome: 'NW', entrega_dias: 99 }, 'PUT')).status, 400);
});
