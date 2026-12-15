// InfiniteTap: cobrança no celular (app InfinitePay) — deeplink, retorno com token de uso único, conferência.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const MIGRACOES = ['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0034_cancelamento', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap', '0045_whats_aviso_pedido', '0046_fornecedor_confianca', '0047_atividades', '0048_cardapio_fichas', '0049_pedidos_telas', '0050_tarefa_foto_opcional', '0051_categoria_setor', '0052_previsao_ajuste', '0053_embalagem_canal', '0054_salao_mesas', '0055_salao_garcom', '0056_campeonato_chamada', '0057_salao_mapa', '0058_feriados_jogos', '0059_quem_preparou', '0060_sugestao_aplicada', '0061_insumo_cadastro'];
const env = {
  DB: criarD1(MIGRACOES.map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql'))),
  ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') }, URL_PUBLICA: 'https://mukifo.test',
};
const chamar = async (caminho, metodo = 'GET', corpo, { token = 'segredo-teste', cab = {} } = {}) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '5.5.5.5', ...(token ? { authorization: `Bearer ${token}` } : {}), ...cab } }), env);
  return { status: r.status, corpo: await r.json() };
};
const um = (sql, ...a) => env.DB.prepare(sql).bind(...a).first();
const MSG_OFF = 'Maquininha no celular desligada';
const retorno = (k, params) => chamar('/api/venda/tap/retorno', 'POST', { k, params }, { token: null });
const tokenDe = (deeplink) => new URL(new URL(deeplink.replace('infinitepaydash://', 'https://x/')).searchParams.get('result_url')).searchParams.get('k');

/** Comanda com um produto e a cobrança no celular já criada (pendente). */
async function cobrancaNoCelular(forma = 'debito') {
  const cardapio = (await chamar('/api/venda/cardapio', 'GET', null, { token: null })).corpo;
  const p = cardapio.categorias.flatMap((c) => c.produtos)[0];
  const c = (await chamar('/api/venda/comandas', 'POST', { mesa: '9' })).corpo.comanda;
  await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: p.id, delta: 1 });
  const r = await chamar(`/api/venda/comandas/${c.id}/cobrar`, 'POST', { forma, celular: true });
  return { comanda: c, cid: r.corpo.cobranca_id, status: r.status, corpo: r.corpo };
}

test('config: desligada por padrão; ligar exige InfiniteTag e CNPJ de 14 números; só o Dono', async () => {
  assert.equal((await chamar('/api/pagamentos/infinitetap')).corpo.ativo, false);
  assert.equal((await chamar('/api/pagamentos/infinitetap', 'PUT', { ativo: true, handle: 'mukifo', doc: '123' })).status, 400);
  assert.equal((await chamar('/api/pagamentos/infinitetap', 'PUT', { ativo: true, handle: '', doc: '12.345.678/0001-90' })).status, 400);
  const ok = await chamar('/api/pagamentos/infinitetap', 'PUT', { ativo: true, handle: '$mukifo', doc: '12.345.678/0001-90' });
  assert.equal(ok.status, 200);
  assert.equal(ok.corpo.handle, 'mukifo');
  assert.equal(ok.corpo.doc, '12345678000190');
  const sem = await chamar('/api/pagamentos/infinitetap', 'GET', null, { token: null });
  assert.equal(sem.status, 401);
});

test('iniciar exige login e o módulo venda; com a maquininha desligada a cobrança no celular recusa', async () => {
  assert.equal((await chamar('/api/venda/cobrancas/x/tap/iniciar', 'POST', {}, { token: null })).status, 401);
  await chamar('/api/pagamentos/infinitetap', 'PUT', { ativo: false });
  const off = await cobrancaNoCelular();
  assert.equal(off.status, 409);
  assert.equal(off.corpo.erro, MSG_OFF);
  await chamar('/api/pagamentos/infinitetap', 'PUT', { ativo: true, handle: 'mukifo', doc: '12.345.678/0001-90' });
});

let feita;
test('cobrar no celular: cria a cobrança pendente, sem maquininha, marcada como celular', async () => {
  feita = await cobrancaNoCelular('credito');
  assert.equal(feita.status, 201);
  assert.equal(feita.corpo.celular, true);
  const row = await um('SELECT forma, status, maquininha_id, via_celular FROM cobranca WHERE id = ?', feita.cid);
  assert.deepEqual({ ...row }, { forma: 'credito', status: 'pendente', maquininha_id: null, via_celular: 1 });
  const pix = await chamar(`/api/venda/comandas/${feita.comanda.id}/cobrar`, 'POST', { forma: 'pix', celular: true });
  assert.equal(pix.status, 400);
});

let deep, cid, valorCobrado;
test('iniciar devolve o deeplink com centavos, order_id, handle, CNPJ e result_url codificada', async () => {
  cid = feita.cid;
  const r = await chamar(`/api/venda/cobrancas/${cid}/tap/iniciar`, 'POST', {});
  assert.equal(r.status, 200);
  deep = r.corpo.deeplink;
  assert.ok(deep.startsWith('infinitepaydash://infinitetap-app?'));
  const q = new URL(deep.replace('infinitepaydash://', 'https://x/')).searchParams;
  valorCobrado = (await um('SELECT valor FROM cobranca WHERE id = ?', cid)).valor;
  assert.equal(q.get('amount'), String(Math.round(valorCobrado * 100)));
  assert.equal(q.get('order_id'), cid);
  assert.equal(q.get('handle'), 'mukifo');
  assert.equal(q.get('doc_number'), '12345678000190');
  assert.equal(q.get('payment_method'), 'credit');
  assert.ok(deep.includes('result_url=https%3A%2F%2Fmukifo.test%2Ftap.html%3Fk%3D'));
  assert.ok(tokenDe(deep).length >= 40);
  const guardado = await um('SELECT token_hash FROM tap_token WHERE cobranca_id = ?', cid);
  assert.ok(guardado && !guardado.token_hash.includes(tokenDe(deep)), 'o banco guarda só o hash');
});

test('retorno com order_id de outra venda recusa e não gasta o token', async () => {
  const k = tokenDe(deep);
  const r = await retorno(k, { order_id: 'cob-outra', nsu: 'X1', aut: 'A1', amount: '100' });
  assert.equal(r.status, 400);
  assert.equal((await um('SELECT usado_em FROM tap_token WHERE cobranca_id = ?', cid)).usado_em, null);
});

test('retorno aprovado confirma a cobrança com operador InfiniteTap e guarda NSU e aut', async () => {
  const k = tokenDe(deep);
  const cents = String(Math.round(valorCobrado * 100));
  const r = await retorno(k, { k, order_id: cid, nsu: 'NSU-0001', aut: 'AUT01', amount: cents, status: 'approved', brand: 'visa' });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.situacao, 'confirmado');
  const cob = await um('SELECT status, operador FROM cobranca WHERE id = ?', cid);
  assert.deepEqual({ ...cob }, { status: 'paga', operador: 'InfiniteTap' });
  const pag = await um('SELECT nsu, aut, situacao, dados FROM tap_pagamento WHERE nsu = ?', 'NSU-0001');
  assert.equal(pag.aut, 'AUT01');
  assert.equal(pag.situacao, 'confirmado');
  assert.ok(!pag.dados.includes(k), 'o token não vai para os dados guardados');
  assert.ok(!(await um("SELECT resumo FROM auditoria WHERE rota = '/api/venda/tap/retorno' ORDER BY id DESC LIMIT 1")).resumo.includes(k), 'o token não vai para a auditoria');
});

test('o mesmo link não serve duas vezes (410)', async () => {
  const r = await retorno(tokenDe(deep), { order_id: cid, nsu: 'NSU-0002', aut: 'A2', amount: '1' });
  assert.equal(r.status, 410);
});

test('link vencido (15 min) recusa com 410', async () => {
  const c = await cobrancaNoCelular();
  const deepV = (await chamar(`/api/venda/cobrancas/${c.cid}/tap/iniciar`, 'POST', {})).corpo.deeplink;
  await env.DB.prepare("UPDATE tap_token SET expira_em = datetime('now', '-1 minute') WHERE cobranca_id = ?").bind(c.cid).run();
  const r = await retorno(tokenDe(deepV), { order_id: c.cid, nsu: 'NSU-V1', aut: 'AV', amount: '100' });
  assert.equal(r.status, 410);
  assert.match(r.corpo.erro, /venceu/);
});

test('valor diferente do cobrado: não confirma, marca para conferir', async () => {
  const c = await cobrancaNoCelular();
  const d = (await chamar(`/api/venda/cobrancas/${c.cid}/tap/iniciar`, 'POST', {})).corpo.deeplink;
  const r = await retorno(tokenDe(d), { order_id: c.cid, nsu: 'NSU-D1', aut: 'AD', amount: '1' });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.situacao, 'revisar');
  assert.match(r.corpo.mensagem, /Valor diferente, confira no app InfinitePay/);
  assert.equal((await um('SELECT status FROM cobranca WHERE id = ?', c.cid)).status, 'pendente');
  assert.equal((await um('SELECT situacao FROM tap_pagamento WHERE nsu = ?', 'NSU-D1')).situacao, 'revisar');
});

test('o mesmo NSU duas vezes é idempotente (não cobra duas vezes)', async () => {
  const c = await cobrancaNoCelular();
  const d1 = (await chamar(`/api/venda/cobrancas/${c.cid}/tap/iniciar`, 'POST', {})).corpo.deeplink;
  const d2 = (await chamar(`/api/venda/cobrancas/${c.cid}/tap/iniciar`, 'POST', {})).corpo.deeplink;
  const cents = String(Math.round((await um('SELECT valor FROM cobranca WHERE id = ?', c.cid)).valor * 100));
  const a = await retorno(tokenDe(d1), { order_id: c.cid, nsu: 'NSU-I1', aut: 'AI', amount: cents });
  assert.equal(a.corpo.situacao, 'confirmado');
  const b = await retorno(tokenDe(d2), { order_id: c.cid, nsu: 'NSU-I1', aut: 'AI', amount: cents });
  assert.equal(b.status, 200);
  assert.equal(b.corpo.situacao, 'ja_registrado');
  assert.equal((await um('SELECT COUNT(*) AS n FROM tap_pagamento WHERE nsu = ?', 'NSU-I1')).n, 1);
});

test('pagamento não concluído deixa a cobrança pendente', async () => {
  const c = await cobrancaNoCelular();
  const d = (await chamar(`/api/venda/cobrancas/${c.cid}/tap/iniciar`, 'POST', {})).corpo.deeplink;
  const r = await retorno(tokenDe(d), { order_id: c.cid, error: 'cancelado pelo cliente' });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.situacao, 'nao_concluido');
  assert.equal((await um('SELECT status FROM cobranca WHERE id = ?', c.cid)).status, 'pendente');
  assert.equal(await um('SELECT nsu FROM tap_pagamento WHERE cobranca_id = ?', c.cid), null);
});

test('conferência: só o Dono, lista os pagamentos do dia com NSU, aut e operador', async () => {
  assert.equal((await chamar('/api/pagamentos/infinitetap/conferencia')).status, 200);
  const r = (await chamar('/api/pagamentos/infinitetap/conferencia')).corpo;
  const nsus = r.pagamentos.map((p) => p.nsu);
  assert.ok(nsus.includes('NSU-0001'));
  const linha = r.pagamentos.find((p) => p.nsu === 'NSU-0001');
  assert.equal(linha.aut, 'AUT01');
  assert.equal(linha.operador, (await um('SELECT operador FROM tap_token WHERE cobranca_id = ?', cid)).operador);
  assert.ok(r.total > 0);
});

test('módulo venda desligado: iniciar recusa (403), mas o retorno do app continua aceito (não é checado pelo módulo)', async () => {
  const c = await cobrancaNoCelular();
  const d = (await chamar(`/api/venda/cobrancas/${c.cid}/tap/iniciar`, 'POST', {})).corpo.deeplink;
  await chamar('/api/modulos', 'PUT', { desligados: ['venda'] });
  try {
    assert.equal((await chamar(`/api/venda/cobrancas/${c.cid}/tap/iniciar`, 'POST', {})).status, 403);
    const r = await retorno(tokenDe(d), { order_id: c.cid, error: 'x' });
    assert.equal(r.status, 200);
  } finally {
    await chamar('/api/modulos', 'PUT', { desligados: [] });
  }
});
