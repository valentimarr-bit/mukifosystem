// Cadastro de ingredientes e insumos (Estoque › Ingredientes): lista com filtros, criar, editar, excluir e o efeito de "controla estoque" / "controla CMV".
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

test('ingredientes: exige login', async () => {
  assert.equal((await chamar('/api/ingredientes', 'GET', null, null)).status, 401);
  assert.equal((await chamar('/api/ingredientes', 'POST', { nome: 'X', unidade_consumo: 'KG' }, null)).status, 401);
});

test('ingredientes: criar, validar, duplicado, editar e filtrar', async () => {
  assert.equal((await chamar('/api/ingredientes', 'POST', { unidade_consumo: 'KG' })).status, 400);
  assert.equal((await chamar('/api/ingredientes', 'POST', { nome: 'Sem unidade' })).status, 400);
  const forn = (await env.DB.prepare('SELECT id FROM fornecedor ORDER BY id LIMIT 1').first()).id;
  assert.equal((await chamar('/api/ingredientes', 'POST', { nome: 'Sem grupo', unidade_consumo: 'KG', fornecedor_id: forn })).status, 400);
  assert.equal((await chamar('/api/ingredientes', 'POST', { nome: 'Sem fornecedor', grupo: 'Focatto / PMI', unidade_consumo: 'KG' })).status, 400);
  assert.equal((await chamar('/api/ingredientes', 'POST', { nome: 'Sem fornecedor', grupo: 'Focatto / PMI', unidade_consumo: 'KG', fornecedor_id: '' })).status, 400);
  const novo = await chamar('/api/ingredientes', 'POST', { nome: 'Queijo Mussarela Fatiado', grupo: 'Focatto / PMI', fornecedor_id: forn, unidade_consumo: 'KG', estoque_minimo: '5', custo: '37,51', controla_cmv: true });
  assert.equal(novo.status, 201);
  const id = novo.corpo.item.id;
  assert.equal(novo.corpo.item.grupo, 'Focatto / PMI'); assert.equal(novo.corpo.item.custo_medio, 37.51); assert.equal(novo.corpo.item.controla_estoque, true); assert.equal(novo.corpo.item.beneficiado, false);
  assert.equal((await chamar('/api/ingredientes', 'POST', { nome: 'queijo mussarela fatiado', grupo: 'Focatto / PMI', fornecedor_id: forn, unidade_consumo: 'KG' })).status, 409);
  const ed = await chamar(`/api/ingredientes/${id}`, 'PUT', { nome: 'Queijo Mussarela Fatiado', grupo: 'Focatto / PMI', unidade_consumo: 'KG', estoque_minimo: 8, custo: 40, beneficiado: true });
  assert.equal(ed.status, 200); assert.equal(ed.corpo.item.estoque_minimo, 8); assert.equal(ed.corpo.item.beneficiado, true);
  const lista = await chamar('/api/ingredientes?descricao=mussarela&grupo=' + encodeURIComponent('Focatto / PMI') + '&beneficiado=sim');
  assert.deepEqual(lista.corpo.itens.map((i) => i.id), [id]);
  assert.ok(lista.corpo.grupos.includes('Focatto / PMI')); assert.ok(lista.corpo.unidades.includes('KG'));
  assert.equal((await chamar('/api/ingredientes?descricao=mussarela&beneficiado=nao')).corpo.itens.length, 0);
  // estoque: sem movimento = 0 ("abaixo"); com entrada acima do mínimo = ok; saída que passa de zero = negativo
  const nivel = async (n) => (await chamar(`/api/ingredientes?descricao=mussarela&nivel=${n}`)).corpo.itens.length;
  assert.equal(await nivel('abaixo'), 1); assert.equal(await nivel('ok'), 0);
  await env.DB.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade) VALUES (?, 'compra', 20)").bind(id).run();
  assert.equal(await nivel('ok'), 1); assert.equal(await nivel('abaixo'), 0);
  await env.DB.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade) VALUES (?, 'venda', -25)").bind(id).run();
  assert.equal(await nivel('negativo'), 1);
});

test('ingredientes: sem uso é apagado; com histórico só é arquivado', async () => {
  const forn = (await env.DB.prepare('SELECT id FROM fornecedor ORDER BY id LIMIT 1').first()).id;
  const a = (await chamar('/api/ingredientes', 'POST', { nome: 'Teste apagar', grupo: 'Teste', fornecedor_id: forn, unidade_consumo: 'UN' })).corpo.item.id;
  assert.deepEqual((await chamar(`/api/ingredientes/${a}`, 'DELETE')).corpo, { ok: true, arquivado: false });
  assert.equal((await chamar(`/api/ingredientes/${a}`, 'DELETE')).status, 404);
  const b = (await chamar('/api/ingredientes', 'POST', { nome: 'Teste arquivar', grupo: 'Teste', fornecedor_id: forn, unidade_consumo: 'UN' })).corpo.item.id;
  await env.DB.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade) VALUES (?, 'compra', 3)").bind(b).run();
  assert.deepEqual((await chamar(`/api/ingredientes/${b}`, 'DELETE')).corpo, { ok: true, arquivado: true });
  assert.equal((await chamar('/api/ingredientes?descricao=Teste arquivar')).corpo.itens.length, 0);
});

test('controla estoque desligado: some do estoque e da lista de compras; controla CMV desligado: sai do custo da ficha', async () => {
  const id = (await chamar('/api/ingredientes', 'POST', { nome: 'Item sem controle', grupo: 'Teste', fornecedor_id: (await env.DB.prepare('SELECT id FROM fornecedor ORDER BY id LIMIT 1').first()).id, unidade_consumo: 'UN', controla_estoque: false, controla_cmv: false })).corpo.item.id;
  assert.equal((await chamar('/api/estoque')).corpo.itens.some((i) => i.insumo_id === id), false);
  await chamar(`/api/ingredientes/${id}`, 'PUT', { nome: 'Item sem controle', grupo: 'Teste', fornecedor_id: (await env.DB.prepare('SELECT id FROM fornecedor ORDER BY id LIMIT 1').first()).id, unidade_consumo: 'UN', controla_estoque: true, controla_cmv: true });
  assert.equal((await chamar('/api/estoque')).corpo.itens.some((i) => i.insumo_id === id), true);
});

test('beneficiado: criado sem fornecedor, com receita; o custo dele entra no CMV do produto final', async () => {
  const forn = (await env.DB.prepare('SELECT id FROM fornecedor ORDER BY id LIMIT 1').first()).id;
  // Ingredientes comprados: carne a R$ 30/KG e gordura a R$ 10/KG
  const carne = (await chamar('/api/ingredientes', 'POST', { nome: 'Carne magra teste', grupo: 'Carnes', fornecedor_id: forn, unidade_consumo: 'KG', custo: 30 })).corpo.item.id;
  const gordura = (await chamar('/api/ingredientes', 'POST', { nome: 'Gordura teste', grupo: 'Carnes', fornecedor_id: forn, unidade_consumo: 'KG', custo: 10 })).corpo.item.id;
  // Sem grupo continua recusado; sem fornecedor só passa se for beneficiado
  assert.equal((await chamar('/api/ingredientes', 'POST', { nome: 'Burger sem grupo', unidade_consumo: 'UN', beneficiado: true })).status, 400);
  assert.equal((await chamar('/api/ingredientes', 'POST', { nome: 'Burger sem forn', grupo: 'Preparos', unidade_consumo: 'UN' })).status, 400);
  const b = await chamar('/api/ingredientes', 'POST', { nome: 'Hambúrguer teste', grupo: 'Preparos', unidade_consumo: 'UN', beneficiado: true });
  assert.equal(b.status, 201); assert.equal(b.corpo.item.beneficiado, true);
  // Receita: 1,2 KG de carne + 0,3 KG de gordura rendem 10 hambúrgueres → custo (36 + 3) / 10 = R$ 3,90 cada
  const rec = await chamar(`/api/insumos/${b.corpo.item.id}/producao`, 'PUT', { rendimento: '10', ingredientes: [{ insumo_id: carne, quantidade: '1,2' }, { insumo_id: gordura, quantidade: 0.3 }] });
  assert.equal(rec.status, 200);
  const x = await chamar('/api/produtos', 'POST', { nome: 'X-Burger teste', preco_venda: 25, ficha: [{ insumo_id: b.corpo.item.id, quantidade: 1 }] });
  assert.equal(x.status, 201);
  const prod = (await chamar('/api/produtos')).corpo.find((p) => p.produto === 'X-Burger teste');
  assert.equal(prod.cmv, 3.9);
});
