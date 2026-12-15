// Aviso ativo de falta de estoque e perdas (registro + relatório com CMV).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { alertasEstoque, proximaCompra, diaQueAcaba } from '../src/alertas_estoque.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const env = {
  DB: criarD1(['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap', '0045_whats_aviso_pedido', '0046_fornecedor_confianca', '0047_atividades', '0048_cardapio_fichas', '0049_pedidos_telas', '0050_tarefa_foto_opcional', '0051_categoria_setor', '0052_previsao_ajuste', '0053_embalagem_canal', '0054_salao_mesas', '0055_salao_garcom', '0056_campeonato_chamada', '0057_salao_mapa', '0058_feriados_jogos', '0059_quem_preparou', '0060_sugestao_aplicada', '0061_insumo_cadastro'].map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql'))),
  ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') },
};
const chamar = async (caminho, metodo = 'GET', corpo, token = 'segredo-teste') => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '7.7.7.7', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), env);
  return { status: r.status, corpo: await r.json() };
};
const um = (sql, ...a) => env.DB.prepare(sql).bind(...a).first();
const todos = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then((r) => r.results);

test('próxima compra e dia em que o estoque zera (contas puras)', () => {
  assert.equal(proximaCompra('2026-12-03'), '2026-12-07');   // quinta → segunda
  assert.equal(proximaCompra('2026-12-07'), '2026-12-10');   // segunda → quinta
  assert.equal(proximaCompra('2026-12-05'), '2026-12-07');   // sábado → segunda
  const c = [1, 1, 1, 1, 1, 1];   // ter qua qui sex sab dom
  assert.equal(diaQueAcaba(2, c, '2026-12-03'), '2026-12-04');   // quinta e sexta gastam 1 cada
  assert.equal(diaQueAcaba(1, c, '2026-12-06'), '2026-12-06');   // domingo gasta o que tem
  assert.equal(diaQueAcaba(3, c, '2026-12-06'), '2026-12-09');   // dom, (seg fechada), ter, qua
  assert.equal(diaQueAcaba(100, c, '2026-12-03'), null);   // dura mais de 14 dias
});

test('alertas: sem login é recusado; acabou e vai faltar aparecem; item cheio não aparece', async () => {
  assert.equal((await chamar('/api/estoque/alertas', 'GET', null, null)).status, 401);
  const ins = await todos('SELECT id, nome FROM insumo WHERE ativo = 1');
  // todos abastecidos com bastante; depois um zera (acabou) e outro fica quase zerado (vai faltar)
  for (const i of ins) await env.DB.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, motivo) VALUES (?, 'compra', 100000, 'teste')").bind(i.id).run();
  const antes = await chamar('/api/estoque/alertas');
  assert.equal(antes.status, 200);
  assert.equal(antes.corpo.total, 0, 'com estoque cheio nada alerta');
  // escolhe os dois itens que mais consomem (têm ficha com venda no histórico)
  const consumidores = (await todos(`SELECT i.id, i.nome FROM insumo i JOIN ficha_tecnica f ON f.insumo_id = i.id GROUP BY i.id ORDER BY SUM(f.quantidade) DESC LIMIT 2`));
  const [a, b] = consumidores;
  await env.DB.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, motivo) VALUES (?, 'perda', ?, 'zerar')").bind(a.id, -100000).run();
  await env.DB.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, motivo) VALUES (?, 'perda', ?, 'quase zerar')").bind(b.id, -99999.99).run();
  const r = await alertasEstoque(env.DB, '2026-12-03');   // quinta; próxima compra: segunda
  const x = (n) => r.itens.find((i) => i.insumo === n);
  assert.equal(x(a.nome)?.nivel, 'acabou');
  assert.equal(x(b.nome)?.nivel, 'vai_faltar');
  assert.equal(r.proxima_compra, '2026-12-07');
  assert.ok(x(b.nome).comprar > 0, 'diz quanto comprar');
  assert.ok(r.itens.findIndex((i) => i.nivel === 'acabou') < r.itens.findIndex((i) => i.nivel === 'vai_faltar'), 'acabou vem antes');
  assert.equal(r.total, r.acabou + r.vai_faltar + r.alerta);
  const api = await chamar('/api/estoque/alertas');
  assert.equal(api.status, 200); assert.ok(api.corpo.itens.some((i) => i.insumo === a.nome));
});

test('alerta: item nunca abastecido não vira "acabou"; nível de alerta vira "alerta"', async () => {
  const novo = await env.DB.prepare("INSERT INTO insumo (nome, tipo, embalagem, conteudo, unidade_ficha) VALUES ('ITEM NOVO TESTE', 'Outros', 'un', 1, 'un') RETURNING id").first();
  let r = await alertasEstoque(env.DB, '2026-12-03');
  assert.ok(!r.itens.some((i) => i.insumo === 'ITEM NOVO TESTE'));
  await env.DB.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, motivo) VALUES (?, 'compra', 5, 'teste')").bind(novo.id).run();
  await env.DB.prepare('UPDATE insumo SET minimo_alerta = 6 WHERE id = ?').bind(novo.id).run();
  r = await alertasEstoque(env.DB, '2026-12-03');
  assert.equal(r.itens.find((i) => i.insumo === 'ITEM NOVO TESTE')?.nivel, 'alerta');
});

test('perdas: validação, saída do estoque com custo, e só com login', async () => {
  const i = await um("SELECT id, nome, preco_unidade, preco_referencia FROM insumo WHERE preco_unidade IS NOT NULL OR preco_referencia IS NOT NULL LIMIT 1");
  assert.equal((await chamar('/api/perdas', 'POST', { insumo_id: i.id, quantidade: 1 }, null)).status, 401);
  assert.equal((await chamar('/api/perdas', 'POST', { insumo_id: i.id, quantidade: 0 })).status, 400);
  assert.equal((await chamar('/api/perdas', 'POST', { insumo_id: 999999, quantidade: 1 })).status, 400);
  const antes = (await um('SELECT COALESCE(SUM(quantidade), 0) AS s FROM movimento_estoque WHERE insumo_id = ?', i.id)).s;
  const r = await chamar('/api/perdas', 'POST', { insumo_id: i.id, quantidade: 2, motivo: 'quebrou', obs: 'caiu da prateleira' });
  assert.equal(r.status, 201);
  const preco = i.preco_unidade ?? i.preco_referencia;
  assert.equal(r.corpo.custo, Math.round(2 * preco * 100) / 100);
  const mov = await um("SELECT * FROM movimento_estoque WHERE tipo = 'perda' AND insumo_id = ? ORDER BY id DESC", i.id);
  assert.equal(mov.quantidade, -2); assert.equal(mov.motivo, 'quebrou: caiu da prateleira'); assert.ok(mov.custo < 0);
  assert.equal((await um('SELECT COALESCE(SUM(quantidade), 0) AS s FROM movimento_estoque WHERE insumo_id = ?', i.id)).s, antes - 2);
  const outro = await chamar('/api/perdas', 'POST', { insumo: i.nome, quantidade: 0.5, motivo: 'inventado' });   // motivo fora da lista vira "outro"
  assert.equal(outro.status, 201); assert.equal(outro.corpo.motivo, 'outro');
});

test('relatório de perdas: motivos, teórico × real e CMV; sem login recusa', async () => {
  assert.equal((await chamar('/api/perdas', 'GET', null, null)).status, 401);
  const r = await chamar('/api/perdas');
  assert.equal(r.status, 200);
  assert.ok(r.corpo.motivos.some((m) => m.motivo === 'quebrou' && m.valor > 0));
  assert.ok(r.corpo.motivos.some((m) => m.motivo === 'outro'));
  assert.ok(r.corpo.recentes.length >= 2);
  assert.ok(r.corpo.totais.perda_valor > 0);
  assert.ok(r.corpo.itens.some((x) => x.perda > 0));
  assert.equal(r.corpo.referencia_cmv_pct, 35);
  assert.ok('pct' in r.corpo.cmv && Array.isArray(r.corpo.produtos_caros));
  assert.ok(Array.isArray(r.corpo.motivos_lista) && r.corpo.motivos_lista.includes('venceu'));
  assert.equal((await chamar('/api/perdas?de=2020-01-01&ate=2026-12-01')).status, 400);   // mais de 1 ano
});

test('perdas e alertas respeitam o módulo (atendente do Caixa não entra)', async () => {
  const cria = await chamar('/api/usuarios', 'POST', { nome: 'Caixa Teste', email: 'caixa.teste@mukifo.test', senha: 'senha-do-caixa-1', cargo: 'atendente' });
  assert.ok([200, 201].includes(cria.status), JSON.stringify(cria.corpo));
  await env.DB.prepare("UPDATE usuario SET trocar_senha = 0 WHERE nome = 'Caixa Teste'").run();   // sem a troca obrigatória
  const lg = await chamar('/api/auth/entrar', 'POST', { nome: 'Caixa Teste', senha: 'senha-do-caixa-1' }, null);
  assert.equal(lg.status, 200, JSON.stringify(lg.corpo));
  const tok = lg.corpo.token;
  assert.equal((await chamar('/api/estoque/alertas', 'GET', null, tok)).status, 403);
  assert.equal((await chamar('/api/perdas', 'POST', { insumo: 'x', quantidade: 1 }, tok)).status, 403);
});
