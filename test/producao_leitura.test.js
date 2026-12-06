// Tela de produção só lê; pedidos vencidos são cancelados pelo cron (scheduled), não pela tela.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { prepararBanco } from '../src/banco/preparar.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const base = criarD1([
  '0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos',
  '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque',
  '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira',
  '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor',
  '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado',
  '0034_cancelamento', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap', '0045_whats_aviso_pedido', '0046_fornecedor_confianca', '0047_atividades', '0048_cardapio_fichas', '0049_pedidos_telas', '0050_tarefa_foto_opcional', '0051_categoria_setor', '0052_previsao_ajuste', '0053_embalagem_canal', '0054_salao_mesas', '0055_salao_garcom', '0056_campeonato_chamada', '0057_salao_mapa', '0058_feriados_jogos', '0059_quem_preparou',
].map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql')));

// Contador de consultas: cada prepare().all/first/run conta uma; cada batch conta como BATCH.
let consultas = [];
const contar = (s, sql) => ({
  bind: (...p) => contar(s.bind(...p), sql),
  all: () => (consultas.push(sql), s.all()),
  first: () => (consultas.push(sql), s.first()),
  run: () => (consultas.push(sql), s.run()),
  runSync: () => s.runSync(),
});
const DB = { prepare: (sql) => contar(base.prepare(sql), sql), batch: (st) => (consultas.push('BATCH'), base.batch(st)) };
const env = { DB, ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') } };

test('GET /api/producao só lê: nenhuma escrita', async () => {
  await prepararBanco(DB);   // monta o banco antes de começar a contar
  await base.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, nome_cliente, celular, token_hash, total, pago_em, expira_em)
    VALUES ('app-prod', 'C1', '2026-11-26', 'celular', 'recebido', 'Maria', '51999999999', 'x', 10, datetime('now'), datetime('now', '+15 minutes'))`).run();
  consultas = [];
  const r = await worker.fetch(new Request('https://mukifo.test/api/producao', {
    method: 'GET', headers: { authorization: 'Bearer segredo-teste' },
  }), env);
  assert.equal(r.status, 200);
  const corpo = await r.json();
  assert.ok(Array.isArray(corpo.pedidos));
  assert.equal(consultas.filter((s) => s === 'BATCH' || /^\s*(UPDATE|INSERT|DELETE)/i.test(s)).length, 0);
});

test('cron (scheduled) cancela pedido vencido e a cobrança', async () => {
  const hash = (t) => createHash('sha256').update(t).digest('hex');
  await base.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, nome_cliente, celular, token_hash, total, expira_em)
    VALUES ('app-vencido-cron', 'C2', '2026-11-26', 'celular', 'aguardando_pagamento', 'Joao', '51988888888', ?, 10, datetime('now', '+15 minutes'))`).bind(hash('k')).run();
  await base.prepare("INSERT INTO cobranca (id, pedido_id, forma, valor, status, operador) VALUES ('cob-cron', 'app-vencido-cron', 'pix', 10, 'pendente', 'app')").run();
  await base.prepare("UPDATE pedido SET expira_em = datetime('now','-1 minute') WHERE id = 'app-vencido-cron'").run();
  const pendentes = [];
  await worker.scheduled({}, env, { waitUntil: (p) => { pendentes.push(p); return p; } });
  await Promise.all(pendentes);
  const p = await base.prepare("SELECT status FROM pedido WHERE id = 'app-vencido-cron'").first();
  const c = await base.prepare("SELECT status FROM cobranca WHERE id = 'cob-cron'").first();
  assert.equal(p.status, 'cancelado');
  assert.equal(c.status, 'cancelada');
});

test('KDS: cada pedido traz o horário previsto de entrega (gravado no pagamento ou pela fila)', async () => {
  const { diaDoTurno } = await import('../src/venda.js');
  const dia = diaDoTurno();
  await base.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, nome_cliente, celular, token_hash, total, pago_em, expira_em, estimado_min)
    VALUES ('app-prev1', 'C7', ?, 'celular', 'recebido', 'Ana', '51977777777', 'y', 10, '2026-12-06 23:00:00', datetime('now', '+15 minutes'), 12)`).bind(dia).run();
  await base.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, nome_cliente, celular, token_hash, total, pago_em, expira_em)
    VALUES ('app-prev2', 'C8', ?, 'celular', 'recebido', 'Bia', '51966666666', 'z', 10, '2026-12-06 23:01:00', datetime('now', '+15 minutes'))`).bind(dia).run();
  const prod = await base.prepare("SELECT id, nome FROM produto WHERE COALESCE(pronta_entrega, 0) = 0 LIMIT 1").first();
  await base.prepare("INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES ('app-prev2', ?, ?, 2, 10)").bind(prod.id, prod.nome).run();
  const r = await worker.fetch(new Request('https://mukifo.test/api/producao', { headers: { authorization: 'Bearer segredo-teste' } }), env);
  const ps = (await r.json()).pedidos, p1 = ps.find((p) => p.id === 'app-prev1'), p2 = ps.find((p) => p.id === 'app-prev2');
  assert.equal(p1.previsto_em, '2026-12-06T23:12:00.000Z');
  assert.ok(p2.estimado_min > 0, 'sem estimativa gravada, calcula pela fila');
  assert.ok(Date.parse(p2.previsto_em) > Date.parse('2026-12-06T23:01:00Z'));
});

test('KDS compacto: cartões menores e o horário previsto aparece no cartão', async () => {
  const { readFileSync } = await import('node:fs');
  const h = readFileSync(arq('../public/producao.html'), 'utf8');
  assert.match(h, /\.num\{font-size:24px/); assert.match(h, /\.btn\{min-height:40px/);
  assert.match(h, /previsto\(p\)/); assert.match(h, /entrega /); assert.match(h, /\.prev\.passou/);
});

test('KDS: no RECEBIDO nenhum pedido mostra a receita (só depois de Começar a preparar); os outros listam os itens recuados', async () => {
  const { readFileSync } = await import('node:fs');
  const h = readFileSync(arq('../public/producao.html'), 'utf8');
  assert.match(h, /cartao\(p, novos\.includes\(p\), cls !== 'c1', cls === 'c1' && n > 0\)/, 'RECEBIDO sem receita; recuado a partir do segundo');
  assert.match(h, /a receita aparece quando tocar em ▶ Começar a preparar/);
  assert.match(h, /so-itens/); assert.match(h, /\.ped\.so-itens \.item\{[^}]*padding:0 0 0 14px/);
});
