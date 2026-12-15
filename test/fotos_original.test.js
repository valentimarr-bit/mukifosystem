// Foto original (antes do enquadramento): envio e leitura exigem login; sem original, devolve a foto atual; o enquadramento volta igual.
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
const req = (caminho, opcoes = {}) => worker.fetch(new Request('https://mukifo.test' + caminho, opcoes), env);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
const ORIG = new Uint8Array([0xff, 0xd8, 0xff, 0xd9, 1, 2, 3]);
const auth = { authorization: 'Bearer segredo-teste' };
const enq = JSON.stringify({ x: -40, y: 12.5, zoom: 2.25, giro: 90 });

test('original exige login (ler e enviar)', async () => {
  await req('/api/fotos/produtos/1', { method: 'PUT', body: JPG, headers: { 'content-type': 'image/jpeg', ...auth } });
  assert.equal((await req('/api/fotos/produtos/1/original')).status, 401);
  assert.equal((await req('/api/fotos/produtos/1/original', { headers: { authorization: 'Bearer falso' } })).status, 401);
  const sem = await req('/api/fotos/produtos/1/original', { method: 'PUT', body: ORIG, headers: { 'content-type': 'image/jpeg' } });
  assert.equal(sem.status, 401);
});

test('sem original, GET devolve a foto atual (fotos antigas)', async () => {
  const r = await req('/api/fotos/produtos/1/original', { headers: auth });
  assert.equal(r.status, 200);
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), JPG);
  assert.equal(r.headers.get('x-enquadramento'), '');
});

test('o original e o enquadramento voltam iguais; a foto enquadrada não muda', async () => {
  const versaoAntes = (await (await req('/api/fotos')).json()).produtos['1'];
  const put = await req('/api/fotos/produtos/1/original', { method: 'PUT', body: ORIG, headers: { 'content-type': 'image/jpeg', 'x-enquadramento': enq, ...auth } });
  assert.equal(put.status, 200);
  const r = await req('/api/fotos/produtos/1/original', { headers: auth });
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), ORIG);
  assert.deepEqual(JSON.parse(r.headers.get('x-enquadramento')), { x: -40, y: 12.5, zoom: 2.25, giro: 90 });
  assert.equal((await (await req('/api/fotos')).json()).produtos['1'], versaoAntes);
  assert.deepEqual(new Uint8Array(await (await req('/api/fotos/produtos/1')).arrayBuffer()), JPG);
});

test('enquadramento inválido é recusado; original sem foto cadastrada dá 404', async () => {
  const ruim = await req('/api/fotos/produtos/1/original', { method: 'PUT', body: ORIG, headers: { 'content-type': 'image/jpeg', 'x-enquadramento': '{nao-json', ...auth } });
  assert.equal(ruim.status, 400);
  const semFoto = await req('/api/fotos/produtos/2/original', { method: 'PUT', body: ORIG, headers: { 'content-type': 'image/jpeg', ...auth } });
  assert.equal(semFoto.status, 404);
});

test('trocar a foto enquadrada apaga o original antigo (ele já não combina)', async () => {
  await req('/api/fotos/produtos/1', { method: 'PUT', body: JPG, headers: { 'content-type': 'image/jpeg', ...auth } });
  const r = await req('/api/fotos/produtos/1/original', { headers: auth });
  assert.deepEqual(new Uint8Array(await r.arrayBuffer()), JPG);
  assert.equal(r.headers.get('x-enquadramento'), '');
});
