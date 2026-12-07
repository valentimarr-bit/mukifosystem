// Motor de sugestões de lucro (Início) e o botão Implementar: elasticidade, ponto de empate, janelas fracas,
// reajuste, combo pela cesta, avaliação de promoção ativa e as rotas aplicar/desfazer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { gerarSugestoes, estimarElasticidade, simular, melhorDesconto, precoBonito, janelasCandidatas, avaliarPromocoes } from '../src/dominio/sugestoes.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const somar = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dow = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();

test('preço de cardápio: 50 em 50 centavos até R$ 30, real em real acima', () => {
  assert.equal(precoBonito(22.4, 'baixo'), 22); assert.equal(precoBonito(22.6, 'baixo'), 22.5); assert.equal(precoBonito(14.74), 14.5);
  assert.equal(precoBonito(42.7, 'baixo'), 42); assert.equal(precoBonito(42.7), 43);
});

test('simulação: ponto de empate e ganho; desconto sem resposta de venda dá prejuízo', () => {
  const s = simular({ q0: 10, P0: 20, P1: 16, custo: 6, e: -1.5 });
  assert.equal(Math.round(s.empate * 100), 40);                     // (20-6)/(16-6) - 1 = 40%
  assert.ok(s.m > 1.39 && s.m < 1.41);                              // (0,8)^-1,5 ≈ 1,40
  assert.ok(Math.abs(s.ganho - (10 * 1.3975 * 10 - 140)) < 0.5);
  assert.ok(simular({ q0: 10, P0: 20, P1: 16, custo: 6, e: -0.5 }).ganho < 0);
  assert.equal(melhorDesconto({ q0: 10, P0: 20, custo: 6, e: -0.4 }), null, 'pouco sensível: nenhum desconto se paga');
  const b = melhorDesconto({ q0: 10, P0: 28, custo: 6, e: -2.2 });
  assert.ok(b && b.d >= 5 && b.d <= 30 && 6 / b.P1 <= 0.45 && b.ganho > 0 && b.faixa[0] <= b.ganho && b.faixa[1] >= b.ganho);
});

test('elasticidade: mede nos dias com preço diferente e encolhe para a referência com pouco dado', () => {
  const mov = new Map(), dias = [];
  for (let i = 0; i < 40; i++) {
    const dia = somar('2026-10-01', i), preco = i % 4 === 0 ? 10 : 14;   // 1 dia em 4 em promoção
    mov.set(dia, 3000); dias.push({ dia, preco, qtd: Math.round(20 * (preco / 14) ** -2.5) });
  }
  const e = estimarElasticidade({ nome: 'Água com gás', categoria: 'Bebidas' }, dias, mov);
  assert.equal(e.fonte, 'dados'); assert.equal(e.n, 10);
  assert.ok(e.e < -1.5 && e.e > -2.5, String(e.e));                 // entre o medido (-2,5) e a referência da água (-0,7), mais perto do medido
  const ref = estimarElasticidade({ nome: 'Chope Pilsen', categoria: 'Bebidas' }, dias.map((x) => ({ ...x, preco: 14 })), mov);
  assert.equal(ref.fonte, 'referencia'); assert.equal(ref.e, -1.8);
});

// ---- cenário sintético: 8 semanas, happy hour fraco, quarta fraca, drink de margem alta, água pouco sensível ----
function cenario() {
  const de = '2026-10-13', dias = [], grade = [], diasProd = [];
  const PROD = [
    { id: 1, nome: 'Chope Pilsen', categoria: 'Chopes', preco: 14, custo: 4.2 },
    { id: 2, nome: 'Gin Tônica', categoria: 'Drinks', preco: 28, custo: 6 },
    { id: 3, nome: 'Água sem gás', categoria: 'Bebidas', preco: 6, custo: 2.8 },
    { id: 4, nome: 'Porção de fritas', categoria: 'Porções', preco: 32, custo: 9 },
    { id: 5, nome: 'Hambúrguer', categoria: 'Comidas', preco: 40, custo: 25 },
  ];
  const ritmo = { 1: 60, 2: 5, 3: 25, 4: 10, 5: 18 };   // unidades num sábado
  const horas = { 18: 0.03, 19: 0.05, 20: 0.15, 21: 0.25, 22: 0.27, 23: 0.18, 0: 0.07 };
  const qt = new Map();
  for (let i = 0; i < 56; i++) {
    const dia = somar(de, i), w = dow(dia); if (w === 1) continue;
    const peso = w === 5 || w === 6 ? 1 : w === 3 ? 0.25 : 0.45;
    let fat = 0;
    for (const p of PROD) {
      const q = Math.max(1, Math.round(ritmo[p.id] * peso)); fat += q * p.preco;
      diasProd.push({ produto_id: p.id, dia, qtd: q, preco: p.preco });
      qt.set(p.id, (qt.get(p.id) ?? 0) + q);
      for (const [h, f] of Object.entries(horas)) grade.push({ produto_id: p.id, dow: w, hora: Number(h), qtd: q * f, fat: q * f * p.preco });
    }
    dias.push({ dia, fat });
  }
  const produtos = PROD.map((p) => ({ ...p, qtd: qt.get(p.id), fat: qt.get(p.id) * p.preco }));
  return { hoje: '2026-12-08', semanas: 8, produtos, grade, diasProd, dias, margemCasa: 0.65, extras: { 1: 40, 2: 50, 3: 30, 4: 45, 5: 35 },
    cesta: { pedidos: 2000, porProduto: { 1: 900, 2: 80, 3: 400, 4: 150, 5: 300 }, pares: [{ a: 1, b: 3, n: 200 }, { a: 1, b: 4, n: 30 }, { a: 1, b: 2, n: 10 }] },
    promos: [], vendasPromo: [], combos: [], parados: [], cobertura_ficha_pct: 95, previsao: [{ dia: '2026-12-08', max: 31, chuva: 10 }], historico: {} };
}

test('janelas: happy hour antes do pico, quarta como dia fraco e o calor de hoje', () => {
  const c = cenario();
  const w = janelasCandidatas({ grade: c.grade, dias: c.dias, previsao: c.previsao, hoje: c.hoje });
  const hh = w.find((x) => x.chave.startsWith('hh'));
  assert.ok(hh, 'happy hour'); assert.equal(hh.h1, 18); assert.equal(hh.h2, 20); assert.ok(!hh.dias.includes(1), 'segunda fechada');
  assert.ok(w.find((x) => x.chave === 'dia3'), 'quarta é o dia fraco');
  assert.ok(w.find((x) => x.clima === 'gelado' && x.data === '2026-12-08'));
});

test('motor: promoções com ação pronta, ganho positivo, prazo e sem canibalizar o pico', () => {
  const r = gerarSugestoes(cenario());
  const acoes = r.filter((x) => x.acao);
  assert.ok(acoes.length >= 2, JSON.stringify(r.map((x) => x.titulo)));
  for (const s of acoes) {
    assert.ok(s.id && s.titulo && s.texto && s.ganho_semana > 0, s.titulo);
    assert.ok(['alta', 'media', 'baixa'].includes(s.confianca));
  }
  const promos = acoes.filter((x) => x.acao.tipo === 'promocao');
  assert.ok(promos.length >= 1);
  for (const s of promos) {
    const p = cenario().produtos.find((x) => x.id === s.acao.produto_id);
    assert.ok(s.acao.preco < p.preco && p.custo / s.acao.preco <= 0.45, 'custo até 45% do preço com desconto');
    assert.ok(s.acao.data_inicio && s.acao.data_fim >= s.acao.data_inicio, 'toda promoção tem prazo');
    assert.match(s.texto, /empatar/);
  }
  assert.ok(!acoes.some((x) => x.acao.tipo === 'promocao' && x.acao.produto_id === 5), 'hambúrguer (margem baixa) não entra em promoção');
  assert.ok(r.some((x) => (x.tipo === 'cuidado' && /Hambúrguer/.test(x.titulo)) || (x.acao?.tipo === 'preco' && x.acao.produto_id === 5)), 'hambúrguer: cuidado ou reajuste');
  const ids = new Set(acoes.map((x) => x.acao.produto_id).filter(Boolean));
  assert.equal(ids.size, acoes.filter((x) => x.acao.produto_id).length, 'no máximo uma sugestão por produto');
  assert.deepEqual(gerarSugestoes(cenario()).map((x) => x.id), r.map((x) => x.id), 'mesmos dados, mesmos ids (o botão acha a sugestão)');
});

test('motor: reajuste de preço do pouco sensível e combo do que quase nunca vai junto', () => {
  const c = cenario(); c.previsao = [];
  const r = gerarSugestoes(c);
  const preco = r.find((x) => x.acao?.tipo === 'preco');
  assert.ok(preco, JSON.stringify(r.map((x) => x.titulo)));
  const agua = r.find((x) => x.acao?.tipo === 'preco' && x.acao.produto_id === 3);
  assert.ok(agua, 'água: pouco sensível a preço'); assert.equal(agua.acao.preco, 6.5, 'sem dado próprio, só +5% (arredondado)');
  const combo = r.find((x) => x.acao?.tipo === 'combo');
  assert.ok(combo); assert.equal(combo.acao.itens.length, 2); assert.ok(combo.acao.itens.some((i) => i.produto_id === 1));
  assert.ok(!combo.acao.itens.some((i) => i.produto_id === 3), 'chope + água já vão juntos: não vira combo');
});

test('promoção ativa que dá prejuízo vira sugestão de pausar; a que funciona vira aviso', () => {
  const c = cenario();
  const ini = '2026-11-24', dias = c.dias.map((x) => x.dia), vendas = [];
  for (const dia of dias) for (const h of [18, 19]) {
    const depois = dia >= ini;
    vendas.push({ produto_id: 1, dia, hora: h, qtd: depois ? 3 : 3, preco: depois ? 10 : 14 });     // não vendeu mais: prejuízo
    vendas.push({ produto_id: 2, dia, hora: h, qtd: depois ? 4 : 1, preco: depois ? 22 : 28 });     // vendeu 4×: lucro
  }
  const promos = [{ id: 7, produto_id: 1, nome: 'Chope Pilsen', preco: 10, dias: null, hora_inicio: '18:00', hora_fim: '20:00', criado_em: ini + ' 10:00:00', previsto: 40 },
    { id: 8, produto_id: 2, nome: 'Gin Tônica', preco: 22, dias: null, hora_inicio: '18:00', hora_fim: '20:00', criado_em: ini + ' 10:00:00' }];
  const av = avaliarPromocoes(promos, vendas, new Map([[1, 4.2], [2, 6]]), new Set(dias));
  assert.ok(av.find((x) => x.promocao_id === 7).ganhoSemana < 0); assert.ok(av.find((x) => x.promocao_id === 8).ganhoSemana > 0);
  const r = gerarSugestoes({ ...c, promos, vendasPromo: vendas });
  const pausar = r.find((x) => x.acao?.tipo === 'pausar');
  assert.ok(pausar); assert.equal(pausar.acao.promocao_id, 7); assert.match(pausar.texto, /previsão era/);
  assert.ok(r.some((x) => /Gin Tônica está funcionando/.test(x.titulo)));
  assert.ok(!r.some((x) => x.acao?.tipo === 'promocao' && [1, 2].includes(x.acao.produto_id)), 'não empilha promoção em quem já tem');
});

test('motor: poucos dados só avisa', () => {
  const r = gerarSugestoes({ hoje: '2026-12-08', dias: [{ dia: '2026-12-02', fat: 100 }] });
  assert.equal(r.length, 1); assert.equal(r[0].tipo, 'info'); assert.equal(r[0].acao, undefined);
});

// ---- API: implementar e desfazer ----
const migracoes = readdirSync(arq('../migrations')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const env = { DB: criarD1(migracoes.concat(arq('../seed/seed.sql'))), ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') } };
const chamar = async (caminho, metodo = 'GET', corpo, token = 'segredo-teste') => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '8.8.8.8', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), env);
  return { status: r.status, corpo: await r.json() };
};

test('API: Início traz sugestões com ação; Implementar cria a promoção e Desfazer tira', async () => {
  const db = env.DB;
  // produto com custo (ficha) e 8 semanas de vendas com horário
  const ins = await db.prepare("INSERT INTO insumo (nome, tipo, embalagem, unidade_ficha, conteudo, preco_unidade) VALUES ('Gin teste', 'Destilados', 'Garrafa 1 L', 'ml', 1000, 60) RETURNING id").first();
  const p = await db.prepare("INSERT INTO produto (nome, nome_normalizado, categoria, preco_venda) VALUES ('Gin Teste Tônica', 'GIN TESTE TONICA', 'Drinks', 28) RETURNING id").first();
  await db.prepare('INSERT INTO ficha_tecnica (produto_id, insumo_id, quantidade) VALUES (?, ?, 100)').bind(p.id, ins.id).run();   // custo R$ 6
  const f0 = globalThis.fetch; globalThis.fetch = async () => { throw new Error('sem rede'); };
  try {
    const { diaDoTurno } = await import('../src/venda.js'); const hoje = diaDoTurno();
    let n = 0;
    for (let i = 1; i <= 56; i++) {
      const dia = somar(hoje, -i); if (dow(dia) === 1) continue;
      for (const [h, q] of [[18, 1], [21, 4], [22, 5], [23, 3]]) {
        const id = 'teste-' + (++n), utc = `${somar(dia, h + 3 >= 24 ? 1 : 0)} ${String((h + 3) % 24).padStart(2, '0')}:10:00`;
        await db.prepare("INSERT INTO pedido (id, numero, dia, origem, status, total, pago_em) VALUES (?, ?, ?, 'pos', 'entregue', ?, ?)").bind(id, 'T' + n, dia, q * 28 + 30, utc).run();
        await db.prepare('INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES (?, ?, ?, ?, 28)').bind(id, p.id, 'Gin Teste Tônica', q).run();
      }
    }
    const r = await chamar('/api/inicio/resumo');
    assert.equal(r.status, 200);
    const s = r.corpo.promocoes.find((x) => x.acao?.tipo === 'promocao' && x.acao.produto_id === p.id);
    assert.ok(s, JSON.stringify(r.corpo.promocoes.map((x) => x.titulo)));
    assert.equal((await chamar('/api/inicio/sugestoes/aplicar', 'POST', { id: 'promocao:999:x:1' })).status, 409, 'id que não existe mais');
    assert.equal((await chamar('/api/inicio/sugestoes/aplicar', 'POST', { id: s.id }, null)).status, 401);
    const ap = await chamar('/api/inicio/sugestoes/aplicar', 'POST', { id: s.id });
    assert.equal(ap.status, 200, JSON.stringify(ap.corpo)); assert.ok(ap.corpo.aplicada);
    const pr = await db.prepare('SELECT * FROM promocao WHERE produto_id = ? AND ativo = 1').bind(p.id).first();
    assert.equal(pr.preco, s.acao.preco); assert.equal(pr.data_fim, s.acao.data_fim);
    assert.ok((await db.prepare('SELECT ganho_previsto FROM sugestao_aplicada WHERE id = ?').bind(ap.corpo.aplicada).first()).ganho_previsto > 0);
    const de = await chamar('/api/inicio/sugestoes/desfazer', 'POST', { aplicada: ap.corpo.aplicada });
    assert.equal(de.status, 200);
    assert.equal((await db.prepare('SELECT ativo FROM promocao WHERE id = ?').bind(pr.id).first()).ativo, 0);
    assert.equal((await chamar('/api/inicio/sugestoes/desfazer', 'POST', { aplicada: ap.corpo.aplicada })).status, 404, 'não desfaz duas vezes');
  } finally { globalThis.fetch = f0; }
});

test('tela do Início tem o botão Implementar e chama as rotas', () => {
  const i = readFileSync(arq('../public/inicio.html'), 'utf8');
  assert.match(i, /Implementar promoção/); assert.match(i, /\/api\/inicio\/sugestoes\/aplicar/); assert.match(i, /\/api\/inicio\/sugestoes\/desfazer/); assert.match(i, /Desfazer/);
});

test('comentários dos números: carro-chefe, dias, pico, quem puxa o pedido e CMV', async () => {
  const r = gerarSugestoes(cenario());
  for (const id of ['dado:carro-chefe', 'dado:dias', 'dado:pico', 'dado:cmv']) assert.ok(r.some((x) => x.id === id), id);
  assert.match(r.find((x) => x.id === 'dado:pico').titulo, /21h às 23h/);
  assert.ok(r.some((x) => x.id.startsWith('dado:puxa:')));
  assert.ok(r.findIndex((x) => !x.acao) > r.findLastIndex((x) => x.acao), 'com botão primeiro, comentários depois');
});

test('juntar: ideias antigas viram comentários sem repetir produto, combo, calor nem título', async () => {
  const { juntarSugestoes } = await import('../src/inicio.js');
  const novas = [{ id: 'promocao:1', tipo: 'promocao', titulo: '⚡ Chope a R$ 10', nomes: ['Chope'], acao: { tipo: 'promocao' } }, { id: 'combo:x', tipo: 'combo', titulo: '🤝 Combo A + B', nomes: ['A', 'B'], acao: { tipo: 'combo' } }, { id: 'dado:calor', tipo: 'dado', titulo: '🌡️ Calor ajuda: +12%' }];
  const antigas = [{ tipo: 'promocao', titulo: '💡 Empurre Chope', texto: 'x' }, { tipo: 'promocao', titulo: '🤝 Combo: C + D', texto: 'x' }, { tipo: 'dado', titulo: '🌡️ Calor ajuda', texto: 'x' }, { tipo: 'promocao', titulo: '🍻 Happy hour das 18h às 20h', texto: 'x' }];
  const r = juntarSugestoes(novas, antigas);
  assert.deepEqual(r.map((x) => x.titulo), ['⚡ Chope a R$ 10', '🤝 Combo A + B', '🌡️ Calor ajuda: +12%', '🍻 Happy hour das 18h às 20h']);
  assert.equal(r.at(-1).comentario, true); assert.equal(r.at(-1).acao, undefined);
});
