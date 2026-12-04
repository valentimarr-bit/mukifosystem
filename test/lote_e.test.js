// Lote E (MUKIFO UPGRADE): tarefa opcional e com foto, impressora por categoria, previsão de feriado/chuva, início e cargos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { setorDe } from '../src/impressao.js';
import { fatoresDaSemana, percentualValido } from '../src/dominio/previsao.js';
import { estoqueMinimo } from '../src/dominio/estoque.js';
import { papelDe, modulosDe, NOME_CARGO, PADRAO_OPERACIONAL } from '../src/dominio/modulos.js';
import { descreverTempo, montarInsight, metaDoDia } from '../src/inicio.js';
import { pascoa, feriadoDe, proximosFeriados } from '../src/dominio/feriados.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const ADMIN = { authorization: 'Bearer segredo-teste' };
const novoEnv = () => ({ DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' });
const chamar = async (env, caminho, corpo, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', ...ADMIN } }), env);
  const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch { /* binário ou texto */ }
  return { status: r.status, corpo: j, tipo: r.headers.get('content-type') };
};
const FOTO = 'data:image/jpeg;base64,' + Buffer.from('foto-de-teste').toString('base64');

test('tarefa com foto obrigatória só conclui com foto; opcional não atrasa nem entra na chegada', async () => {
  const env = novoEnv();
  const t = await chamar(env, '/api/atividades', { nome: 'Foto do banheiro', tipo: 'tarefa', minutos: 10, horario_limite: '00:01', foto_modo: 'obrigatoria' });
  const o = await chamar(env, '/api/atividades', { nome: 'Lustrar balcão', tipo: 'tarefa', minutos: 30, horario_limite: '00:01', opcional: true, dias: [0, 2, 3, 4, 5, 6] });
  assert.equal(t.status, 201); assert.equal(o.status, 201);
  const hoje = (await chamar(env, '/api/atividades')).corpo;
  const a = hoje.atividades.find((x) => x.id === t.corpo.id), b = hoje.atividades.find((x) => x.id === o.corpo.id);
  assert.equal(a.foto_modo, 'obrigatoria'); if (b) { assert.equal(b.opcional, true); assert.equal(b.atrasada, false); }
  assert.equal((await chamar(env, `/api/atividades/${t.corpo.id}/feito`, { dia: hoje.dia })).status, 400, 'sem foto não conclui');
  assert.equal((await chamar(env, `/api/atividades/${t.corpo.id}/feito`, { dia: hoje.dia, foto: 'não é base64!' })).status, 400);
  const ok = await chamar(env, `/api/atividades/${t.corpo.id}/feito`, { dia: hoje.dia, foto: FOTO });
  assert.equal(ok.status, 200);
  assert.equal(ok.corpo.atividades.find((x) => x.id === t.corpo.id).feita.tem_foto, true);
  const img = await chamar(env, `/api/atividades/${t.corpo.id}/foto?dia=${hoje.dia}`);
  assert.equal(img.status, 200); assert.equal(img.tipo, 'image/jpeg');
  const ch = (await chamar(env, `/api/atividades/chegada?dia=${hoje.dia}`)).corpo;
  assert.ok(!JSON.stringify(ch.plano).includes('Lustrar'), 'opcional não muda o horário de chegada');
});

test('impressora por categoria: o escolhido na categoria vale, o do produto vale mais', async () => {
  const mapa = new Map([['Petiscos', 'bebidas']]);
  assert.equal(setorDe(null, 'Petiscos', mapa), 'bebidas');
  assert.equal(setorDe('cozinha', 'Petiscos', mapa), 'cozinha');
  assert.equal(setorDe(null, 'Petiscos'), 'balcao');
  const env = novoEnv();
  const l = await chamar(env, '/api/impressao/categorias');
  assert.equal(l.status, 200); assert.ok(l.corpo.categorias.length > 0);
  const cat = l.corpo.categorias[0].categoria;
  assert.equal((await chamar(env, '/api/impressao/categorias', { categoria: cat, setor: 'xyz' }, 'PUT')).status, 400);
  assert.equal((await chamar(env, '/api/impressao/categorias', { categoria: cat, setor: 'cozinha' }, 'PUT')).status, 200);
  assert.equal((await chamar(env, '/api/impressao/categorias')).corpo.categorias.find((c) => c.categoria === cat).setor, 'cozinha');
  assert.equal((await chamar(env, '/api/impressao/categorias', { categoria: cat, setor: '' }, 'PUT')).status, 200);
  assert.equal((await chamar(env, '/api/impressao/categorias')).corpo.categorias.find((c) => c.categoria === cat).setor, null);
});

test('previsão: passos de 25, fator por dia da semana e efeito no estoque mínimo', async () => {
  assert.ok(percentualValido(25) && percentualValido(-50) && !percentualValido(30) && !percentualValido(0) && !percentualValido(400));
  // 2026-12-04 é sexta; sábado 05/12 com +50% → fator 1,5 só no sábado (posição 4)
  const f = fatoresDaSemana([{ data: '2026-12-05', percentual: 50 }, { data: '2026-12-05', percentual: -25 }, { data: '2026-12-08', percentual: -100 }], '2026-12-04');
  assert.deepEqual(f, [0, 1, 1, 1, 1.25, 1]);   // terça 08/12 zerada; sábado soma +50 e −25
  const ins = { arredondamento: 'inteiro_cima' }, c = [10, 10, 10, 10, 10, 10];
  assert.equal(estoqueMinimo(ins, c, 'quinta', 0), 40);
  assert.equal(estoqueMinimo(ins, c, 'quinta', 0, 0, [1, 1, 1, 1, 1.5, 1]), 45);
  const env = novoEnv();
  assert.equal((await chamar(env, '/api/previsao/ajustes', { data: '2020-01-01', percentual: 25 })).status, 400, 'data passada');
  assert.equal((await chamar(env, '/api/previsao/ajustes', { data: '2099-01-01', percentual: 30 })).status, 400, 'fora do passo de 25');
  const n = await chamar(env, '/api/previsao/ajustes', { data: '2099-01-01', tipo: 'chuva', percentual: -25 });
  assert.equal(n.status, 201);
  assert.equal((await chamar(env, '/api/previsao/ajustes')).corpo.ajustes.length, 1);
  assert.equal((await chamar(env, `/api/previsao/ajustes/${n.corpo.id}`, null, 'DELETE')).status, 200);
  assert.equal((await chamar(env, '/api/previsao/ajustes')).corpo.ajustes.length, 0);
});

test('cargos: Superadmin, Gestor, Caixa e Operacional', () => {
  assert.deepEqual(NOME_CARGO, { superadmin: 'Superadmin', gerente: 'Gestor', atendente: 'Caixa', operacional: 'Operacional' });
  assert.equal(papelDe({ papel: 'gerente', cargo: 'operacional' }), 'operacional');
  assert.deepEqual(modulosDe({ papel: 'gerente', cargo: 'operacional', modulos: null }), PADRAO_OPERACIONAL);
});

test('criar login Operacional pela API', async () => {
  const env = novoEnv();
  const r = await chamar(env, '/api/usuarios', { nome: 'Zé', email: 'ze@mukifo.test', senha: 'senha-do-ze', cargo: 'operacional' });
  assert.equal(r.status, 200);
  const lista = (await chamar(env, '/api/usuarios')).corpo;
  assert.equal(lista.find((u) => u.nome === 'Zé').papel, 'operacional');
});

test('início: clima e últimas semanas', async () => {
  assert.equal(descreverTempo(0).icone, '☀️'); assert.equal(descreverTempo(63).texto, 'Chuva'); assert.equal(descreverTempo(95).texto, 'Temporal');
  const env = novoEnv();
  const r = await chamar(env, '/api/inicio/resumo');
  assert.equal(r.status, 200); assert.equal(r.corpo.semanas.length, 6);   // padrão: 6 semanas
  assert.equal((await chamar(env, '/api/inicio/resumo?semanas=12')).corpo.semanas.length, 12);
  assert.equal((await chamar(env, '/api/inicio/resumo?semanas=99')).corpo.semanas.length, 12);   // limite
  assert.equal((await chamar(env, '/api/inicio/resumo?semanas=3')).corpo.semanas.length, 3);
});

test('embalagem por canal: um produto só, CMV e baixa do estoque diferentes no salão e no delivery', async () => {
  const env = novoEnv();
  const { results } = await env.DB.prepare('SELECT id FROM insumo ORDER BY id LIMIT 4').all();
  const [carne, emb_salao, emb_deliv, outro] = results.map((r) => r.id);
  // preço fixo e conteúdo 1: custo = quantidade × preço
  await env.DB.prepare('UPDATE insumo SET conteudo = 1, preco_unidade = ? WHERE id = ?').bind(10, carne).run();
  await env.DB.prepare('UPDATE insumo SET conteudo = 1, preco_unidade = ? WHERE id = ?').bind(0.2, emb_salao).run();
  await env.DB.prepare('UPDATE insumo SET conteudo = 1, preco_unidade = ? WHERE id = ?').bind(0.5, emb_deliv).run();
  assert.equal((await chamar(env, '/api/produtos', { nome: 'X-Teste', preco_venda: 30, ficha: [{ insumo_id: carne, quantidade: 1, canal: 'mesa' }] })).status, 400, 'canal inválido');
  const ok = await chamar(env, '/api/produtos', { nome: 'X-Teste', preco_venda: 30, ficha: [
    { insumo_id: carne, quantidade: 1 }, { insumo_id: emb_salao, quantidade: 1, canal: 'salao' }, { insumo_id: emb_deliv, quantidade: 1, canal: 'delivery' }] });
  assert.equal(ok.status, 201, JSON.stringify(ok.corpo));
  const ler = (await chamar(env, `/api/produtos/${ok.corpo.produto.id}`)).corpo;
  assert.deepEqual(ler.ficha.map((l) => l.canal).sort(), ['delivery', 'salao', 'todos']);
  const prod = (await chamar(env, '/api/produtos')).corpo.find((x) => x.id === ok.corpo.produto.id);
  assert.equal(prod.cmv, 10.2); assert.equal(prod.cmv_delivery, 10.5);
  void outro;
  // baixa: pedido de salão não gasta a embalagem do delivery e vice-versa
  const { darBaixa } = await import('../src/venda.js');
  const pedido = async (id, externo) => {
    await env.DB.prepare("INSERT INTO pedido (id, numero, dia, origem, status, total) VALUES (?, ?, '2026-12-05', 'balcao', 'recebido', 30)").bind(id, id).run();
    await env.DB.prepare('INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES (?, ?, ?, 1, 30)').bind(id, ok.corpo.produto.id, 'X-Teste').run();
    if (externo) await env.DB.prepare("INSERT INTO pedido_externo (id, canal, ref_externa, tipo, cliente, total_canal, taxa_entrega, itens_sem_vinculo) VALUES (?, 'ifood', ?, 'delivery', 'c', 30, 0, 0)").bind(id, id).run();
    await darBaixa(env.DB, id);
    const { results: mov } = await env.DB.prepare("SELECT insumo_id FROM movimento_estoque WHERE tipo = 'venda' AND referencia = ?").bind(id).all();
    return mov.map((m) => m.insumo_id).sort((x, y) => x - y);
  };
  assert.deepEqual(await pedido('P-SALAO'), [carne, emb_salao].sort((x, y) => x - y));
  assert.deepEqual(await pedido('P-DELIV', true), [carne, emb_deliv].sort((x, y) => x - y));
});

test('salão: criar mesas, abrir conta por mesa, mapa e remoção só de mesa livre', async () => {
  const env = novoEnv();
  assert.equal((await chamar(env, '/api/salao/mesas', { quantidade: 0 })).status, 400);
  assert.equal((await chamar(env, '/api/salao/mesas', { quantidade: 3 })).status, 201);
  assert.equal((await chamar(env, '/api/salao/mesas', { nome: 'Varanda 1' })).status, 201);
  assert.equal((await chamar(env, '/api/salao/mesas', { nome: 'Varanda 1' })).status, 409, 'nome repetido');
  let { corpo } = await chamar(env, '/api/salao/mesas');
  assert.deepEqual(corpo.mesas.map((m) => m.nome), ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Varanda 1']);
  assert.ok(corpo.mesas.every((m) => !m.ocupada));
  const m2 = corpo.mesas[1];
  const a = await chamar(env, `/api/salao/mesas/${m2.id}/abrir`, {});
  assert.equal(a.status, 201); assert.equal(a.corpo.ja_aberta, false);
  const b = await chamar(env, `/api/salao/mesas/${m2.id}/abrir`, {});
  assert.equal(b.corpo.comanda_id, a.corpo.comanda_id, 'abrir de novo devolve a mesma conta');
  corpo = (await chamar(env, '/api/salao/mesas')).corpo;
  assert.equal(corpo.mesas.filter((m) => m.ocupada).length, 1);
  assert.equal(corpo.mesas[1].comanda.id, a.corpo.comanda_id);
  const c = (await chamar(env, `/api/venda/comandas/${a.corpo.comanda_id}`)).corpo.comanda;
  assert.equal(c.mesa, 'Mesa 2'); assert.equal(c.status, 'aberta');
  assert.equal((await chamar(env, `/api/salao/mesas/${m2.id}`, null, 'DELETE')).status, 409, 'mesa ocupada não sai');
  assert.equal((await chamar(env, `/api/salao/mesas/${corpo.mesas[0].id}`, null, 'DELETE')).status, 200);
  assert.deepEqual((await chamar(env, '/api/salao/mesas')).corpo.mesas.map((x) => x.nome), ['Mesa 2', 'Mesa 3', 'Varanda 1']);
  assert.equal((await chamar(env, '/api/salao/mesas', { nome: 'Mesa 1' })).status, 201, 'nome de mesa removida pode voltar');
});

test('divisão da conta em centavos', async () => {
  const { dividirConta } = await import('../src/dominio/salao.js');
  assert.deepEqual(dividirConta(100, 3), [33.34, 33.33, 33.33]);
  assert.deepEqual(dividirConta(90, 3), [30, 30, 30]);
  assert.equal(dividirConta(0.05, 2).reduce((s, x) => s + Math.round(x * 100), 0), 5);
  assert.throws(() => dividirConta(10, 0)); assert.throws(() => dividirConta(10, 51));
});

test('salão: trocar de mesa, juntar contas, garçom e conta para imprimir/dividir', async () => {
  const env = novoEnv();
  await chamar(env, '/api/salao/mesas', { quantidade: 4 });
  const mesas = (await chamar(env, '/api/salao/mesas')).corpo.mesas;
  const [m1, m2, m3] = mesas;
  const abrir = async (m) => (await chamar(env, `/api/salao/mesas/${m.id}/abrir`, {})).corpo.comanda_id;
  const c1 = await abrir(m1), c2 = await abrir(m2);
  const item = (c, nome, q, preco) => env.DB.prepare('INSERT INTO item_pedido (pedido_id, nome, quantidade, preco) VALUES (?, ?, ?, ?)').bind(c, nome, q, preco).run();
  await item(c1, 'Chopp', 2, 12.5); await item(c2, 'Porção', 1, 40);
  await env.DB.prepare('UPDATE pedido SET total = 25 WHERE id = ?').bind(c1).run();
  await env.DB.prepare('UPDATE pedido SET total = 40 WHERE id = ?').bind(c2).run();
  // conta para dividir
  const conta = (await chamar(env, `/api/salao/mesas/${m1.id}/conta?pessoas=3`)).corpo;
  assert.equal(conta.total, 25); assert.deepEqual(conta.partes, [8.34, 8.33, 8.33]); assert.equal(conta.itens[0].nome, 'Chopp');
  assert.equal((await chamar(env, `/api/salao/mesas/${m3.id}/conta`)).status, 409, 'mesa livre não tem conta');
  // garçom
  await chamar(env, '/api/usuarios', { nome: 'Bia', email: 'bia@mukifo.test', senha: 'senha-da-bia', cargo: 'atendente' });
  assert.equal((await chamar(env, `/api/salao/mesas/${m1.id}/garcom`, { nome: 'Fulano' })).status, 404);
  assert.equal((await chamar(env, `/api/salao/mesas/${m1.id}/garcom`, { nome: 'Bia' })).status, 200);
  assert.equal((await chamar(env, '/api/salao/mesas')).corpo.mesas[0].comanda.garcom, 'Bia');
  assert.ok((await chamar(env, '/api/salao/garcons')).corpo.garcons.includes('Bia'));
  // trocar: só para mesa livre
  assert.equal((await chamar(env, `/api/salao/mesas/${m1.id}/transferir`, { para_id: m2.id })).status, 409);
  assert.equal((await chamar(env, `/api/salao/mesas/${m1.id}/transferir`, { para_id: m3.id })).status, 200);
  let mapa = (await chamar(env, '/api/salao/mesas')).corpo.mesas;
  assert.equal(mapa.find((x) => x.id === m1.id).ocupada, false); assert.equal(mapa.find((x) => x.id === m3.id).comanda.id, c1);
  // juntar: itens da mesa 3 vão para a mesa 2
  assert.equal((await chamar(env, `/api/salao/mesas/${m3.id}/juntar`, { com_id: m1.id })).status, 409, 'destino livre');
  const j = await chamar(env, `/api/salao/mesas/${m3.id}/juntar`, { com_id: m2.id });
  assert.equal(j.status, 200); assert.equal(j.corpo.comanda_id, c2);
  const c = (await chamar(env, `/api/venda/comandas/${c2}`)).corpo.comanda;
  assert.equal(c.itens.length, 2); assert.equal(c.total, 65);
  assert.equal((await chamar(env, `/api/venda/comandas/${c1}`)).status, 404, 'a conta de origem some');
  mapa = (await chamar(env, '/api/salao/mesas')).corpo.mesas;
  assert.equal(mapa.filter((x) => x.ocupada).length, 1);
});

test('boas-vindas: comenta a última sexta, o tempo e muda de um dia para o outro', () => {
  const semanas = [{ dia: '2026-11-27', pedidos: 80, faturamento: 6000 }, { dia: '2026-11-20', pedidos: 60, faturamento: 4000 }, { dia: '2026-11-13', pedidos: 60, faturamento: 4000 }];
  const a = montarInsight({ hoje: '2026-12-04', semanas, clima: [{ chuva: 80, max: 20 }], nome: 'Ana Souza' });
  assert.match(a.texto, /sexta/); assert.match(a.titulo, /Ana/); assert.match(a.texto, /29% acima/); assert.match(a.texto, /[Cc]huva/);
  const b = montarInsight({ hoje: '2026-12-05', semanas: null, clima: null });
  assert.ok(b.titulo && b.texto); assert.notEqual(a.titulo, b.titulo);
});

test('calendário de feriados: Páscoa, feriados móveis, locais e próximos', async () => {
  assert.equal(pascoa(2026), '2026-04-05'); assert.equal(pascoa(2027), '2027-03-28');
  assert.equal(feriadoDe('2026-04-03')?.nome, 'Sexta-feira Santa');
  assert.equal(feriadoDe('2026-02-16')?.nome, 'Segunda de Carnaval');
  assert.equal(feriadoDe('2026-09-20')?.tipo, 'local');
  assert.equal(feriadoDe('2026-12-25')?.nome, 'Natal'); assert.equal(feriadoDe('2026-12-26'), null);
  const p = proximosFeriados('2026-12-26', 3); assert.equal(p[0].data, '2026-12-31'); assert.equal(p[1].data, '2027-01-01');
  const env = novoEnv();
  const r = await chamar(env, '/api/previsao/feriados'); assert.equal(r.status, 200); assert.ok(r.corpo.feriados.length >= 8 && r.corpo.feriados.every((f) => f.anotado === false));
  const ins = montarInsight({ hoje: '2026-12-21', semanas: null, clima: null }); assert.match(ins.texto, /Natal/);
});

test('início: cada semana da tabela traz o clima daquele dia (histórico da Open-Meteo)', async () => {
  const env = novoEnv();
  const hoje = (await chamar(env, '/api/inicio/resumo')).corpo.dia;
  const dias = Array.from({ length: 87 }, (_, i) => new Date(Date.parse(hoje + 'T12:00:00Z') + (i - 84) * 86400000).toISOString().slice(0, 10));
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => { assert.match(String(url), /past_days=84/); assert.match(String(url), /latitude=-30\.029/); return new Response(JSON.stringify({ daily: { time: dias, weather_code: dias.map((_, i) => (i % 2 ? 63 : 0)), temperature_2m_max: dias.map(() => 27.4), temperature_2m_min: dias.map(() => 18), precipitation_probability_max: dias.map(() => 10), precipitation_sum: dias.map(() => 2.5) } })); };
  try {
    const r = await chamar(env, '/api/inicio/resumo?semanas=3');
    assert.equal(r.corpo.semanas.length, 3); assert.equal(r.corpo.clima.length, 3);
    for (const x of r.corpo.semanas) { assert.ok(x.tempo?.icone, 'sem clima em ' + x.dia); assert.equal(x.tempo.max, 27); }
  } finally { globalThis.fetch = original; }
});

test('gamificação: meta do dia, medalhas e sequência de semanas crescendo', () => {
  const sem = [{ faturamento: 6000 }, { faturamento: 5000 }, { faturamento: 4000 }, { faturamento: 4000 }];
  const m = metaDoDia(sem, 5700); assert.equal(m.meta, 4750); assert.equal(m.pct, 120); assert.equal(m.medalha.icone, '🥇'); assert.equal(m.sequencia, 2);
  assert.equal(metaDoDia(sem, 2000).medalha, null); assert.equal(metaDoDia(sem, 2500).medalha.icone, '🥉'); assert.equal(metaDoDia(sem, 4800).medalha.icone, '🥈');
  assert.equal(metaDoDia([{ faturamento: 0 }, { faturamento: 0 }], 100), null);
});
