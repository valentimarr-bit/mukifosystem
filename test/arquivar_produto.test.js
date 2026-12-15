// Excluir produto: apaga de verdade se nunca foi vendido; se já foi vendido, só arquiva (some do cardápio, fica no histórico) e pode voltar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const env = {
  DB: criarD1(['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap', '0045_whats_aviso_pedido', '0046_fornecedor_confianca', '0047_atividades', '0048_cardapio_fichas', '0049_pedidos_telas', '0050_tarefa_foto_opcional', '0051_categoria_setor', '0052_previsao_ajuste', '0053_embalagem_canal', '0054_salao_mesas', '0055_salao_garcom', '0056_campeonato_chamada', '0057_salao_mapa', '0058_feriados_jogos', '0059_quem_preparou', '0060_sugestao_aplicada', '0061_insumo_cadastro'].map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql'))),
  ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') },
};
const chamar = async (caminho, metodo = 'GET', corpo, token = 'segredo-teste') => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), env);
  return { status: r.status, corpo: await r.json() };
};
const noCardapio = async (id) => (await chamar('/api/venda/cardapio', 'GET', null, null)).corpo.categorias.flatMap((c) => c.produtos).some((p) => p.id === id);

test('excluir exige login', async () => {
  assert.equal((await chamar('/api/produtos/1', 'DELETE', null, null)).status, 401);
  assert.equal((await chamar('/api/produtos/1/restaurar', 'POST', {}, null)).status, 401);
  assert.equal((await chamar('/api/produtos/arquivados', 'GET', null, null)).status, 401);
});

test('produto que nunca foi vendido é apagado de verdade (com ficha)', async () => {
  const cachaca = (await chamar('/api/insumos')).corpo.find((i) => /cacha/i.test(i.nome));
  const novo = await chamar('/api/produtos', 'POST', { nome: 'Teste para apagar', preco_venda: 9, ficha: [{ insumo_id: cachaca.id, quantidade: 40 }] });
  const id = novo.corpo.produto.id;
  const r = await chamar(`/api/produtos/${id}`, 'DELETE');
  assert.deepEqual(r.corpo, { apagado: true });
  assert.equal((await chamar(`/api/produtos/${id}`)).status, 404);
  assert.equal((await chamar('/api/produtos/arquivados')).corpo.some((p) => p.id === id), false);
  const sobrou = await env.DB.prepare('SELECT COUNT(*) AS n FROM ficha_tecnica WHERE produto_id = ?').bind(id).first();
  assert.equal(sobrou.n, 0);
});

test('produto já vendido é arquivado: some do cardápio e da lista, mas volta com Restaurar', async () => {
  const novo = await chamar('/api/produtos', 'POST', { nome: 'Dose já vendida', preco_venda: 12 });
  const id = novo.corpo.produto.id;
  assert.ok(await noCardapio(id), 'ativo aparece no cardápio');
  await env.DB.prepare("INSERT INTO pedido (id, numero, dia, origem, status, total) VALUES ('pt-1', 'T1', '2026-11-20', 'pos', 'entregue', 12)").run();
  await env.DB.prepare('INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES (?, ?, ?, 1, 12)').bind('pt-1', id, 'Dose já vendida').run();

  assert.deepEqual((await chamar(`/api/produtos/${id}`, 'DELETE')).corpo, { arquivado: true });
  assert.equal(await noCardapio(id), false, 'arquivado não aparece no cardápio');
  assert.equal((await chamar('/api/produtos')).corpo.some((p) => p.id === id), false, 'nem na lista de produtos');
  assert.ok((await chamar('/api/produtos/arquivados')).corpo.some((p) => p.id === id), 'aparece em Arquivados');
  const vendido = await env.DB.prepare('SELECT COUNT(*) AS n FROM item_pedido WHERE produto_id = ?').bind(id).first();
  assert.equal(vendido.n, 1, 'o histórico de vendas continua');

  const volta = await chamar(`/api/produtos/${id}/restaurar`, 'POST', {});
  assert.equal(volta.status, 200);
  assert.equal(volta.corpo.produto.ativo, true);
  assert.ok(await noCardapio(id), 'restaurado volta ao cardápio');
  assert.equal((await chamar('/api/produtos/arquivados')).corpo.some((p) => p.id === id), false);
  assert.equal((await chamar('/api/produtos/999999/restaurar', 'POST', {})).status, 404);
  assert.equal((await chamar('/api/produtos/999999', 'DELETE')).status, 404);
});

test('produto usado em combo também só é arquivado', async () => {
  const comp = (await chamar('/api/produtos', 'POST', { nome: 'Componente de combo', preco_venda: 8 })).corpo.produto.id;
  const combo = (await chamar('/api/produtos', 'POST', { nome: 'Combo de teste', preco_venda: 15 })).corpo.produto.id;
  await env.DB.prepare('INSERT INTO combo_item (combo_id, produto_id, quantidade) VALUES (?, ?, 1)').bind(combo, comp).run();
  assert.deepEqual((await chamar(`/api/produtos/${comp}`, 'DELETE')).corpo, { arquivado: true });
  assert.equal((await chamar(`/api/produtos/${combo}`, 'DELETE')).corpo.apagado, true, 'o combo em si nunca foi vendido');
});
