// Promoções agendadas: janela por dia e hora, madrugada (cruza a meia-noite), datas, menor preço, cardápio, venda e agenda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { dentroDaJanela, precoDaHora, validarJanela, dentroDaAgenda, diasDe } from '../src/dominio/promocao.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const env = {
  DB: criarD1(['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0034_cancelamento', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap', '0045_whats_aviso_pedido', '0046_fornecedor_confianca', '0047_atividades', '0048_cardapio_fichas', '0049_pedidos_telas', '0050_tarefa_foto_opcional', '0051_categoria_setor', '0052_previsao_ajuste', '0053_embalagem_canal', '0054_salao_mesas', '0055_salao_garcom', '0056_campeonato_chamada', '0057_salao_mapa', '0058_feriados_jogos', '0059_quem_preparou', '0060_sugestao_aplicada', '0061_insumo_cadastro'].map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql'))),
  ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') },
};
const chamar = async (caminho, metodo = 'GET', corpo, token = 'segredo-teste') => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), env);
  return { status: r.status, corpo: await r.json() };
};
// Datas de referência (Brasil, UTC-3): sexta 27/11/2026 e sábado 28/11/2026, domingo 29/11/2026.
const sex = (hora) => new Date(`2026-11-27T${hora}:00-03:00`);
const sab = (hora) => new Date(`2026-11-28T${hora}:00-03:00`);
const dom = (hora) => new Date(`2026-11-29T${hora}:00-03:00`);
const cardapio = async () => (await chamar('/api/venda/cardapio', 'GET', null, null)).corpo.categorias.flatMap((c) => c.produtos);
const achar = async (id) => (await cardapio()).find((p) => p.id === id);

test('janela por dia da semana e horário', () => {
  const j = { dias: '5', hora_inicio: '18:00', hora_fim: '23:00' };
  assert.equal(dentroDaJanela(j, sex('19:00')), true);
  assert.equal(dentroDaJanela(j, sex('17:59')), false);
  assert.equal(dentroDaJanela(j, sex('23:00')), false, 'fim não entra');
  assert.equal(dentroDaJanela(j, sab('19:00')), false, 'sábado fora de sexta');
  assert.equal(dentroDaJanela(null, dom('03:00')), true, 'sem janela vale sempre');
  assert.equal(dentroDaJanela({ dias: null, hora_inicio: null, hora_fim: null }, dom('03:00')), true, 'dias null = todos');
  assert.deepEqual(diasDe('2,3,4,3'), [2, 3, 4]);
});

test('janela que cruza a meia-noite: a madrugada pertence ao dia em que começou', () => {
  const j = { dias: '5', hora_inicio: '22:00', hora_fim: '02:00' };
  assert.equal(dentroDaJanela(j, sex('21:59')), false);
  assert.equal(dentroDaJanela(j, sex('22:00')), true);
  assert.equal(dentroDaJanela(j, sex('23:30')), true);
  assert.equal(dentroDaJanela(j, sab('01:00')), true, 'sábado 1h é a noite de sexta');
  assert.equal(dentroDaJanela(j, sab('02:00')), false, 'fim não entra');
  assert.equal(dentroDaJanela(j, sab('23:00')), false, 'sábado à noite não é sexta');
  assert.equal(dentroDaJanela(j, dom('01:00')), false, 'domingo 1h é a noite de sábado, que não está nos dias');
  const sabado = { dias: '6', hora_inicio: '22:00', hora_fim: '02:00' };
  assert.equal(dentroDaJanela(sabado, dom('01:00')), true);
});

test('datas de início e fim são inclusivas', () => {
  const j = { data_inicio: '2026-11-27', data_fim: '2026-11-28' };
  assert.equal(dentroDaJanela(j, new Date('2026-11-26T23:59:00-03:00')), false);
  assert.equal(dentroDaJanela(j, sex('00:00')), true);
  assert.equal(dentroDaJanela(j, sab('23:59')), true);
  assert.equal(dentroDaJanela(j, dom('00:00')), false);
  // com a madrugada: sábado 01h ainda é o dia 27 (dentro); domingo 01h é o dia 28 (dentro); segunda 01h é o dia 29 (fora)
  const madrugada = { hora_inicio: '22:00', hora_fim: '02:00', data_fim: '2026-11-28' };
  assert.equal(dentroDaJanela(madrugada, dom('01:00')), true);
  assert.equal(dentroDaJanela(madrugada, new Date('2026-11-30T01:00:00-03:00')), false);
});

test('preço: se vários valem, ganha o menor; inativa e fora da janela não contam', () => {
  const produto = { preco_venda: 35 };
  const promos = [
    { preco: 30, dias: '5', hora_inicio: '18:00', hora_fim: '23:00', ativo: 1 },
    { preco: 28, dias: '6', hora_inicio: '18:00', hora_fim: '23:00', ativo: 1 },   // sábado, não vale na sexta
    { preco: 25, dias: null, ativo: 0 },                                              // pausada
  ];
  assert.deepEqual(precoDaHora(produto, promos, sex('19:00')), { preco: 30, promo: true, preco_normal: 35 });
  assert.deepEqual(precoDaHora(produto, [...promos, { preco: 22, dias: null, ativo: 1 }], sex('19:00')).preco, 22, 'o menor entre os que valem');
  assert.deepEqual(precoDaHora(produto, promos, sex('10:00')), { preco: 35, promo: false, preco_normal: 35 });
});

test('validação da janela: horários, datas e a combinação', () => {
  assert.ok(validarJanela({ hora_inicio: '18:00' }).erro, 'um horário sem o outro');
  assert.ok(validarJanela({ hora_inicio: '18:00', hora_fim: '18:00' }).erro, 'iguais');
  assert.ok(validarJanela({ hora_inicio: '25:00', hora_fim: '02:00' }).erro, 'hora inválida');
  assert.ok(validarJanela({ data_inicio: '2026-12-01', data_fim: '2026-11-01' }).erro, 'fim antes do início');
  assert.deepEqual(validarJanela({ dias: [5, 2, 2], hora_inicio: '22:00', hora_fim: '02:00' }).janela,
    { dias: '2,5', hora_inicio: '22:00', hora_fim: '02:00', data_inicio: null, data_fim: null });
  assert.deepEqual(validarJanela({ dias: [], hora_inicio: '', data_inicio: '' }).janela,
    { dias: null, hora_inicio: null, hora_fim: null, data_inicio: null, data_fim: null });
});

test('API: cardápio mostra o preço da promoção e o normal; pausar tira a promoção', async () => {
  const cachaca = (await chamar('/api/insumos')).corpo.find((i) => /cacha/i.test(i.nome));
  const id = (await chamar('/api/produtos', 'POST', { nome: 'Teste promo cardápio', preco_venda: 35, ficha: [{ insumo_id: cachaca.id, quantidade: 40 }] })).corpo.produto.id;
  assert.equal((await achar(id)).preco, 35);
  const criou = await chamar(`/api/produtos/${id}/promocoes`, 'POST', { preco: 30, data_inicio: '2020-01-01' });
  assert.equal(criou.status, 201);
  const promo = criou.corpo.promocoes[0];
  let linha = await achar(id);
  assert.equal(linha.preco, 30);
  assert.equal(linha.preco_normal, 35);
  await chamar(`/api/promocoes/${promo.id}`, 'PUT', { ativo: false });
  linha = await achar(id);
  assert.equal(linha.preco, 35);
  assert.equal(linha.preco_normal, undefined, 'sem promoção não manda o preço normal');
  await chamar(`/api/promocoes/${promo.id}`, 'PUT', { ativo: true });
  assert.equal((await achar(id)).preco, 30);
  const lista = await chamar('/api/produtos');
  assert.equal(lista.corpo.find((p) => p.id === id).promo_agora, true, 'badge 🏷️ Promoção agora');
  assert.equal((await chamar(`/api/promocoes/${promo.id}`, 'DELETE')).status, 200);
  assert.equal((await achar(id)).preco, 35);
});

test('API: promoção vencida não aparece no cardápio', async () => {
  const id = (await chamar('/api/produtos', 'POST', { nome: 'Teste promo vencida', preco_venda: 20 })).corpo.produto.id;
  await chamar(`/api/produtos/${id}/promocoes`, 'POST', { preco: 15, data_fim: '2020-12-31' });
  assert.equal((await achar(id)).preco, 20);
});

test('venda no balcão grava o preço da promoção no item', async () => {
  const id = (await chamar('/api/produtos', 'POST', { nome: 'Teste promo venda', preco_venda: 35 })).corpo.produto.id;
  await chamar(`/api/produtos/${id}/promocoes`, 'POST', { preco: 30, data_inicio: '2020-01-01' });
  const c = (await chamar('/api/venda/comandas', 'POST', { mesa: '9' })).corpo.comanda;
  const r = await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: id, delta: 2 });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.comanda.total, 60, '2 × R$ 30');
  const item = r.corpo.comanda.itens.find((i) => i.produto_id === id);
  assert.equal(item.preco, 30);
});

test('agenda: produto que é promoção some do cardápio e a venda recusa fora da janela', async () => {
  const id = (await chamar('/api/produtos', 'POST', { nome: 'PROMO teste agenda', preco_venda: 35 })).corpo.produto.id;
  assert.ok(await achar(id), 'sem agenda aparece');
  // janela que já acabou
  assert.equal((await chamar(`/api/produtos/${id}/agenda`, 'PUT', { data_fim: '2020-12-31' })).status, 200);
  assert.equal(await achar(id), undefined, 'fora da janela some do cardápio');
  const c = (await chamar('/api/venda/comandas', 'POST', {})).corpo.comanda;
  const r = await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: id, delta: 1 });
  assert.equal(r.status, 409);
  assert.equal(r.corpo.erro, 'Fora do horário da promoção.');
  // janela que começa no futuro distante continua fora; janela que já começou entra
  await chamar(`/api/produtos/${id}/agenda`, 'PUT', { data_inicio: '2020-01-01' });
  assert.ok(await achar(id), 'dentro da janela aparece');
  assert.equal((await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: id, delta: 1 })).status, 200);
  // Sempre = sem agenda
  await chamar(`/api/produtos/${id}/agenda`, 'PUT', {});
  const detalhe = (await chamar(`/api/produtos/${id}`)).corpo;
  assert.equal(detalhe.agenda, null);
  assert.ok(dentroDaAgenda(null, sex('03:00')));
});

test('agenda e promoções exigem login e o produto precisa existir', async () => {
  assert.equal((await chamar('/api/produtos/1/promocoes', 'GET', null, null)).status, 401);
  assert.equal((await chamar('/api/promocoes/1', 'DELETE', null, null)).status, 401);
  assert.equal((await chamar('/api/produtos/999999/promocoes', 'POST', { preco: 10 })).status, 404);
  assert.equal((await chamar('/api/promocoes/999999', 'PUT', { ativo: false })).status, 404);
});
