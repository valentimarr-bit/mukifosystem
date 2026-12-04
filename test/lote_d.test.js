// Lote D: tempo estimado pela fila (pessoas e fator do dia) e fila de impressão por setor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { diaDoTurno } from '../src/venda.js';
import { setorDe } from '../src/impressao.js';
import '../public/espera.js';
import '../public/rawbt.js';

const Espera = globalThis.Espera, Rawbt = globalThis.Rawbt;
const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const novoEnv = () => ({ DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' });
const chamar = async (env, caminho, corpo, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer segredo-teste' } }), env);
  const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch { /* texto */ }
  return { status: r.status, corpo: j };
};

test('estimativa: 1 e 2 pessoas, fator de correção limitado entre 0,5 e 2', () => {
  assert.equal(Espera.pelaFila({ frente_min: 20, itens: [{ tempo: 5, q: 2 }], pessoas: 1 }), 30);
  assert.equal(Espera.pelaFila({ frente_min: 20, itens: [{ tempo: 5, q: 2 }], pessoas: 2 }), 15);
  assert.equal(Espera.pelaFila({ frente_min: 20, itens: [{ tempo: 5, q: 2 }], pessoas: 2, fator: 1.5 }), 23);
  assert.equal(Espera.fator([]), 1);
  assert.equal(Espera.fator([{ real: 20, estimado: 10 }, { real: 10, estimado: 10 }]), 1.5);
  assert.equal(Espera.fator([{ real: 100, estimado: 10 }]), 2);
  assert.equal(Espera.fator([{ real: 1, estimado: 10 }]), 0.5);
  const r = Espera.estimar({ fila_min: 10, pessoas: 2, fator: 1, padrao_min: 5, margem_min: 5 }, [{ tempo: 4, q: 1 }]);
  assert.equal(r.minutos, 7); assert.equal(Espera.texto(r), '⏱ Fica pronto em 7 a 12 min');
});

test('cardápio leva a fila do dia; pagar grava a estimativa do pedido', async () => {
  const env = novoEnv(); await chamar(env, '/api/saude');
  const dia = diaDoTurno();
  await env.DB.prepare("UPDATE produto SET tempo_preparo_min = 6 WHERE id = 1").run();
  await env.DB.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, total, pago_em) VALUES ('frente', 'C1', ?, 'celular', 'recebido', 10, datetime('now', '-1 minute'))`).bind(dia).run();
  await env.DB.prepare("INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES ('frente', 1, 'x', 2, 5)").run();
  await chamar(env, '/api/producao/ajustes', { pessoas: 2 });
  const e = (await chamar(env, '/api/venda/cardapio')).corpo.espera;
  assert.equal(e.fila_min, 12); assert.equal(e.pessoas, 2); assert.equal(e.fator, 1);
  const cmd = (await chamar(env, '/api/venda/comandas', { mesa: '' })).corpo.comanda;
  await chamar(env, `/api/venda/comandas/${cmd.id}/itens`, { produto_id: 1, delta: 1 });
  const cob = await chamar(env, `/api/venda/comandas/${cmd.id}/cobrar`, { forma: 'dinheiro' });
  const fim = cob.corpo.cobranca_id ? (await chamar(env, `/api/venda/cobrancas/${cob.corpo.cobranca_id}/confirmar`, {})).corpo : cob.corpo;
  const est = (await env.DB.prepare('SELECT estimado_min FROM pedido WHERE id = ?').bind(cmd.id).first()).estimado_min;
  assert.equal(est, 9, '(12 à frente + 6 do pedido) ÷ 2 pessoas');
  assert.equal(fim.comanda?.estimado_min ?? est, 9);
});

test('impressão: setor pela categoria; cupom sai uma vez só, com os opcionais', async () => {
  assert.equal(setorDe(null, 'Drinks'), 'drinks'); assert.equal(setorDe(null, 'Cervejas e long necks'), 'bebidas');
  assert.equal(setorDe(null, 'Porções'), 'cozinha'); assert.equal(setorDe('cozinha', 'Drinks'), 'cozinha');
  const env = novoEnv(); await chamar(env, '/api/saude');
  const dia = diaDoTurno();
  const p = await env.DB.prepare("SELECT id, categoria FROM produto WHERE ativo = 1 AND categoria IS NOT NULL LIMIT 1").first();
  const setor = setorDe(null, p.categoria);
  await env.DB.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, total, pago_em) VALUES ('imp', '7', ?, 'balcao', 'entregue', 10, datetime('now'))`).bind(dia).run();
  await env.DB.prepare("INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES ('imp', ?, 'Item', 1, 10)").bind(p.id).run();
  await env.DB.prepare("INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco, pai_id) VALUES ('imp', ?, '+ Ovo', 1, 0, (SELECT MAX(id) FROM item_pedido WHERE pedido_id = 'imp' AND pai_id IS NULL))").bind(p.id).run();
  const r = await chamar(env, '/api/impressao?setor=' + setor);
  assert.equal(r.corpo.cupons.length, 1); assert.equal(r.corpo.cupons[0].itens[0].opcionais[0].nome, '+ Ovo');
  const outro = ['drinks', 'bebidas', 'cozinha', 'balcao'].find((s) => s !== setor);
  assert.equal((await chamar(env, '/api/impressao?setor=' + outro)).corpo.cupons.length, 0);
  assert.equal((await chamar(env, '/api/impressao/marcar', { itens: [r.corpo.cupons[0].itens[0].id] })).status, 200);
  assert.equal((await chamar(env, '/api/impressao?setor=' + setor)).corpo.cupons.length, 0, 'não repete');
  const txt = Rawbt.cupomSetor(r.corpo.cupons[0], 'Drinks');
  assert.match(txt, /PEDIDO 7/); assert.match(txt, /\+ Ovo/);
  assert.ok(txt.split('\n').every((l) => l.replace(/[\x00-\x1f]/g, '').length <= 34), 'cabe em 58 mm');
});
