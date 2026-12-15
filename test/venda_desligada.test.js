// Venda desligada pelo Dono: o app do cliente para de pedir (cardápio avisa; pedido novo e recarga recusados; pedido já pago segue).
// Combo com item arquivado: some do cardápio e não pode ser vendido (balcão nem app).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const env = {
  DB: criarD1(['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0034_cancelamento', '0035_seguranca', '0037_promocao', '0044_infinitetap', '0045_whats_aviso_pedido', '0046_fornecedor_confianca', '0047_atividades', '0048_cardapio_fichas', '0049_pedidos_telas', '0050_tarefa_foto_opcional', '0051_categoria_setor', '0052_previsao_ajuste', '0053_embalagem_canal', '0054_salao_mesas', '0055_salao_garcom', '0056_campeonato_chamada', '0057_salao_mapa', '0058_feriados_jogos', '0059_quem_preparou', '0060_sugestao_aplicada', '0061_insumo_cadastro'].map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql'))),
  ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') },
};
const chamar = async (caminho, metodo = 'GET', corpo, cab = {}, token = 'segredo-teste') => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '9.9.9.9', ...(token ? { authorization: `Bearer ${token}` } : {}), ...cab } }), env);
  return { status: r.status, corpo: await r.json() };
};
const um = (sql, ...a) => env.DB.prepare(sql).bind(...a).first();
const AVISO = 'Os pedidos pelo celular estão desligados agora. Peça no balcão.';
const desligar = (lista) => chamar('/api/modulos', 'PUT', { desligados: lista });
const cardapio = async () => (await chamar('/api/venda/cardapio', 'GET', null, {}, null)).corpo;
const naCarta = async (id) => (await cardapio()).categorias.flatMap((c) => c.produtos).some((p) => p.id === id);
const pedidosDoApp = async () => (await um("SELECT COUNT(*) AS n FROM pedido WHERE origem = 'celular'")).n;
const ip = (n) => ({ 'CF-Connecting-IP': `8.8.8.${n}` });

let conta, a, b, feito;
test('prepara: Pix, trava de estoque desligada, uma conta de cliente e dois produtos', async () => {
  assert.equal((await chamar('/api/venda/pix', 'PUT', { chave: 'bar@mukifo.com' })).status, 200);
  assert.equal((await chamar('/api/venda/trava', 'PUT', { ativa: false })).status, 200);
  const cad = await chamar('/api/conta/cadastro', 'POST', { nome: 'Bia Lima', celular: '(51) 98888-2222', email: 'bia@email.com', senha: 'segredo1', aceite: true }, {}, null);
  assert.equal(cad.status, 201);
  conta = { 'X-Sessao-Cliente': cad.corpo.token };
  const [p1, p2] = (await env.DB.prepare('SELECT id FROM produto WHERE ativo = 1 AND preco_venda IS NOT NULL ORDER BY id LIMIT 2').all()).results;
  a = p1; b = p2;
});

test('venda ligada: cardápio sem aviso e pedido do app entra normalmente (pedido que fica para depois)', async () => {
  const c = await cardapio();
  assert.equal(c.fechado, false);
  assert.equal(c.aviso, null);
  const ped = await chamar('/api/cliente/pedidos', 'POST', { itens: [{ produto_id: a.id, quantidade: 1 }] }, { ...conta, ...ip(1) }, null);
  assert.equal(ped.status, 201, ped.corpo.erro);
  feito = ped.corpo;
});

test('venda desligada: cardápio continua visível, mas com fechado e o aviso', async () => {
  assert.equal((await desligar(['venda'])).status, 200);
  const c = await cardapio();
  assert.equal(c.fechado, true);
  assert.equal(c.aviso, AVISO);
  assert.ok(c.categorias.flatMap((x) => x.produtos).length > 0, 'o cardápio continua sendo devolvido');
});

test('venda desligada: pedido novo, pagar com saldo e recarga são recusados, sem criar nada', async () => {
  const antes = await pedidosDoApp();
  const novo = await chamar('/api/cliente/pedidos', 'POST', { itens: [{ produto_id: a.id, quantidade: 1 }] }, { ...conta, ...ip(2) }, null);
  assert.equal(novo.status, 409);
  assert.equal(novo.corpo.erro, AVISO);
  const comSaldo = await chamar('/api/cliente/pedidos', 'POST', { itens: [{ produto_id: a.id, quantidade: 1 }], pagar_com_saldo: true }, { ...conta, ...ip(3) }, null);
  assert.equal(comSaldo.status, 409);
  assert.equal(comSaldo.corpo.erro, AVISO);
  const recarga = await chamar('/api/conta/carteira/recarga', 'POST', { valor: 20 }, conta, null);
  assert.equal(recarga.status, 409);
  assert.equal(recarga.corpo.erro, AVISO);
  assert.equal(await pedidosDoApp(), antes, 'nenhum pedido novo foi criado');
});

test('venda desligada: pedido que já foi feito continua com status e QR (quem pagou recebe)', async () => {
  const r = await chamar(`/api/cliente/pedidos/${feito.id}`, 'GET', null, { 'X-Chave-Pedido': feito.chave_qr }, null);
  assert.equal(r.status, 200, r.corpo.erro);
  assert.equal(r.corpo.id, feito.id);
});

test('venda ligada de novo: pedido volta a ser aceito', async () => {
  assert.equal((await desligar([])).status, 200);
  assert.equal((await cardapio()).fechado, false);
  const ped = await chamar('/api/cliente/pedidos', 'POST', { itens: [{ produto_id: a.id, quantidade: 1 }] }, { ...conta, ...ip(4) }, null);
  assert.equal(ped.status, 201, ped.corpo.erro);
});

test('combo com item arquivado: some do cardápio, não é vendido no balcão nem no app; tirar do pedido continua', async () => {
  const criado = await chamar('/api/combos', 'POST', { nome: 'Combo da casa teste', preco_venda: 25, itens: [{ produto_id: a.id, quantidade: 1 }, { produto_id: b.id, quantidade: 1 }] });
  assert.equal(criado.status, 201, criado.corpo.erro);
  const combo = criado.corpo.combo.id;
  assert.ok(await naCarta(combo), 'enquanto os itens estão no cardápio, o combo aparece');

  const comanda = (await chamar('/api/venda/comandas', 'POST', {})).corpo.comanda.id;
  assert.equal((await chamar(`/api/venda/comandas/${comanda}/itens`, 'POST', { produto_id: combo, delta: 1 })).status, 200);

  await env.DB.prepare('UPDATE produto SET ativo = 0 WHERE id = ?').bind(b.id).run();   // arquiva um dos itens
  assert.equal(await naCarta(combo), false, 'o combo some do cardápio');
  assert.ok(await naCarta(a.id), 'o outro produto continua no cardápio');

  const outra = (await chamar('/api/venda/comandas', 'POST', {})).corpo.comanda.id;
  const balcao = await chamar(`/api/venda/comandas/${outra}/itens`, 'POST', { produto_id: combo, delta: 1 });
  assert.equal(balcao.status, 409);
  assert.equal(balcao.corpo.erro, 'Este combo tem um item que saiu do cardápio.');

  const app = await chamar('/api/cliente/pedidos', 'POST', { itens: [{ produto_id: combo, quantidade: 1 }] }, { ...conta, ...ip(5) }, null);
  assert.equal(app.status, 409);
  assert.equal(app.corpo.erro, 'Este combo tem um item que saiu do cardápio.');

  const tirar = await chamar(`/api/venda/comandas/${comanda}/itens`, 'POST', { produto_id: combo, delta: -1 });
  assert.equal(tirar.status, 200, 'quem já tinha o combo na comanda pode tirar');
});
