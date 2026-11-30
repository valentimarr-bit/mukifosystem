// Asaas (Pix): cobrança criada pela API, cliente único reaproveitado, webhook com token e confirmação só pela consulta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { GATEWAYS } from '../src/pagamentos/gateways.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const MIGRACOES = ['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario'];
const env = { DB: criarD1(MIGRACOES.map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql'))), ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') } };
const chamar = async (caminho, metodo = 'GET', corpo, cab = {}, token = 'segredo-teste') => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '9.9.9.9', ...(token ? { authorization: `Bearer ${token}` } : {}), ...cab } }), env);
  return { status: r.status, corpo: await r.json() };
};
const original = globalThis.fetch;
const saldoDe = async (id) => (await env.DB.prepare('SELECT saldo FROM cliente WHERE id = ?').bind(id).first()).saldo;
const CNPJ = '11222333000181';

// Simula a API v3 do Asaas (rotas usadas pelo adaptador). Guarda o que foi enviado para conferir nos testes.
function asaasFalso() {
  const st = { chamadas: [], clientes: [], pendentes: [], status: 'PENDING', valor: 0, ref: '', clientesCriados: 0 };
  globalThis.fetch = async (url, op = {}) => {
    const u = new URL(String(url)), m = op.method ?? 'GET', corpo = op.body ? JSON.parse(op.body) : null, p = u.pathname;
    st.chamadas.push({ host: u.host, caminho: p, m, corpo, cab: op.headers ?? {} });
    let r;
    if (p === '/v3/customers' && m === 'GET') r = { corpo: { data: st.clientes } };
    else if (p === '/v3/customers' && m === 'POST') { st.clientesCriados++; r = { corpo: { id: 'cus_000001' } }; }
    else if (p === '/v3/payments' && m === 'GET') r = { corpo: { data: st.pendentes } };
    else if (p === '/v3/payments' && m === 'POST') { st.ref = corpo.externalReference; st.valor = corpo.value; r = { corpo: { id: 'pay_000001', status: 'PENDING' } }; }
    else if (/^\/v3\/payments\/[^/]+\/pixQrCode$/.test(p)) r = { corpo: { payload: '00020126ASAAS-COPIA-E-COLA' } };
    else if (/^\/v3\/payments\/[^/]+$/.test(p) && m === 'GET') r = { corpo: { id: 'pay_000001', status: st.status, value: st.valor, externalReference: st.ref } };
    else r = { status: 404, corpo: {} };
    return new Response(JSON.stringify(r.corpo ?? {}), { status: r.status ?? 200 });
  };
  return st;
}
const ambiente = (extra = {}) => ({ DB: env.DB, ASAAS_API_KEY: '$aact_teste', ASAAS_WEBHOOK_TOKEN: 'token-asaas-teste', ...extra });

test('Asaas: criarPix envia access_token, billingType PIX, data de hoje e devolve o copia e cola', async () => {
  const st = asaasFalso();
  try {
    await env.DB.prepare("DELETE FROM configuracao WHERE chave = 'asaas_cliente_id'").run();
    const r = await GATEWAYS.asaas.criarPix(ambiente({ ASAAS_CPF_CNPJ: CNPJ }), { ref: 'cob-t1', valor: 30, descricao: 'Pedido Mukifo', db: env.DB });
    assert.deepEqual(r, { externo: 'pay_000001', copiaECola: '00020126ASAAS-COPIA-E-COLA' });
    const cobranca = st.chamadas.find((c) => c.m === 'POST' && c.caminho === '/v3/payments');
    assert.equal(cobranca.host, 'api.asaas.com');                                  // produção por padrão
    assert.equal(cobranca.cab.access_token, '$aact_teste');
    assert.equal(cobranca.cab['user-agent'], 'Mukifo');
    assert.equal(cobranca.corpo.billingType, 'PIX'); assert.equal(cobranca.corpo.value, 30); assert.equal(cobranca.corpo.externalReference, 'cob-t1');
    assert.equal(cobranca.corpo.customer, 'cus_000001');
    assert.match(cobranca.corpo.dueDate, /^\d{4}-\d{2}-\d{2}$/);
  } finally { globalThis.fetch = original; }
});

test('Asaas: o cliente "Consumidor Mukifo" é criado uma vez com o CNPJ e reaproveitado', async () => {
  const st = asaasFalso();
  try {
    await env.DB.prepare("DELETE FROM configuracao WHERE chave = 'asaas_cliente_id'").run();
    await GATEWAYS.asaas.criarPix(ambiente({ ASAAS_CPF_CNPJ: CNPJ }), { ref: 'cob-t2a', valor: 10, descricao: 'x', db: env.DB });
    await GATEWAYS.asaas.criarPix(ambiente({ ASAAS_CPF_CNPJ: CNPJ }), { ref: 'cob-t2b', valor: 12, descricao: 'y', db: env.DB });
    assert.equal(st.clientesCriados, 1);
    const criacao = st.chamadas.find((c) => c.m === 'POST' && c.caminho === '/v3/customers');
    assert.equal(criacao.corpo.cpfCnpj, CNPJ); assert.equal(criacao.corpo.externalReference, 'mukifo-consumidor');
    assert.equal(st.chamadas.filter((c) => c.caminho === '/v3/customers' && c.m === 'GET').length, 1);   // a segunda cobrança usa o cache
    assert.equal((await env.DB.prepare("SELECT valor FROM configuracao WHERE chave = 'asaas_cliente_id'").first()).valor, 'cus_000001');
    assert.equal(st.chamadas.filter((c) => c.caminho === '/v3/payments' && c.m === 'POST').at(-1).corpo.customer, 'cus_000001');
  } finally { globalThis.fetch = original; }
});

test('Asaas: sem CNPJ e sem ASAAS_CLIENTE_ID, o erro diz o que configurar', async () => {
  const st = asaasFalso();
  try {
    await env.DB.prepare("DELETE FROM configuracao WHERE chave = 'asaas_cliente_id'").run();
    await assert.rejects(GATEWAYS.asaas.criarPix(ambiente(), { ref: 'cob-t3', valor: 5, descricao: 'x', db: env.DB }), /Configure ASAAS_CPF_CNPJ \(CNPJ do bar\) ou ASAAS_CLIENTE_ID\./);
    assert.equal(st.clientesCriados, 0);
  } finally { globalThis.fetch = original; }
});

test('Asaas: ASAAS_CLIENTE_ID dispensa a busca do cliente; ASAAS_AMBIENTE=sandbox usa o endereço de testes', async () => {
  const st = asaasFalso();
  try {
    await GATEWAYS.asaas.criarPix(ambiente({ ASAAS_CLIENTE_ID: 'cus_fixo', ASAAS_AMBIENTE: 'sandbox' }), { ref: 'cob-t4', valor: 8, descricao: 'x', db: env.DB });
    assert.ok(st.chamadas.every((c) => c.host === 'api-sandbox.asaas.com'));
    assert.equal(st.chamadas.some((c) => c.caminho === '/v3/customers'), false);
    assert.equal(st.chamadas.find((c) => c.m === 'POST' && c.caminho === '/v3/payments').corpo.customer, 'cus_fixo');
  } finally { globalThis.fetch = original; }
});

test('Asaas: cobrança pendente com a mesma referência é reaproveitada (sem criar outra)', async () => {
  const st = asaasFalso();
  st.pendentes = [{ id: 'pay_antiga', status: 'PENDING', value: 30 }];
  try {
    const r = await GATEWAYS.asaas.criarPix(ambiente({ ASAAS_CLIENTE_ID: 'cus_fixo' }), { ref: 'cob-t5', valor: 30, descricao: 'x', db: env.DB });
    assert.equal(r.externo, 'pay_antiga');
    assert.equal(st.chamadas.some((c) => c.m === 'POST' && c.caminho === '/v3/payments'), false);
    assert.ok(st.chamadas.some((c) => c.caminho === '/v3/payments/pay_antiga/pixQrCode'));
  } finally { globalThis.fetch = original; }
});

test('Asaas: consultar só dá como pago RECEIVED e CONFIRMED', async () => {
  const st = asaasFalso();
  st.ref = 'cob-t6'; st.valor = 30;
  try {
    const consulta = async (status) => { st.status = status; return GATEWAYS.asaas.consultar(ambiente({ ASAAS_CLIENTE_ID: 'x' }), { externo: 'pay_000001' }); };
    assert.deepEqual(await consulta('RECEIVED'), { ref: 'cob-t6', valor: 30, pago: true });
    assert.equal((await consulta('CONFIRMED')).pago, true);
    assert.equal((await consulta('PENDING')).pago, false);
    assert.equal((await consulta('RECEIVED_IN_CASH')).pago, false);   // baixa em dinheiro não é Pix
    assert.equal((await consulta('OVERDUE')).pago, false);
  } finally { globalThis.fetch = original; }
});

test('Asaas: webhook exige o token, ignora eventos que não são pagamento e só credita o que a consulta confirma', async () => {
  assert.equal((await chamar('/api/pagamentos/aviso/asaas', 'POST', {}, {}, null)).status, 503);   // ainda não é o gateway ativo
  Object.assign(env, { ASAAS_API_KEY: '$aact_teste', ASAAS_WEBHOOK_TOKEN: 'token-asaas-teste', ASAAS_CLIENTE_ID: 'cus_000001' });
  const st = asaasFalso();
  try {
    assert.equal((await chamar('/api/pagamentos/gateway', 'PUT', { gateway: 'asaas' })).corpo.ativo, 'asaas');
    const cad = await chamar('/api/conta/cadastro', 'POST', { nome: 'Caio Asaas', email: 'caio.asaas@email.com', celular: '(51) 99999-7003', senha: 'segredo1', aceite: true }, {}, null);
    const sessao = { 'X-Sessao-Cliente': cad.corpo.token }, cid = cad.corpo.cliente.id;
    await chamar('/api/venda/pix', 'PUT', { chave: 'bar@mukifo.com' });
    const rec = await chamar('/api/conta/carteira/recarga', 'POST', { valor: 30 }, sessao, null);
    assert.equal(rec.status, 201); assert.equal(rec.corpo.pendente.pix, '00020126ASAAS-COPIA-E-COLA');   // Pix criado no Asaas
    const ref = rec.corpo.pendente.id;
    assert.equal(st.ref, ref); assert.equal(st.valor, 30);

    const aviso = (corpo, token) => chamar('/api/pagamentos/aviso/asaas', 'POST', corpo, token === undefined ? {} : { 'asaas-access-token': token }, null);
    const recebido = { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_000001', externalReference: ref, value: 30 } };
    assert.equal((await aviso(recebido)).status, 401);                          // sem token
    assert.equal((await aviso(recebido, 'token-errado')).status, 401);          // token diferente
    assert.equal((await aviso({ event: 'PAYMENT_CREATED', payment: { id: 'pay_000001' } }, 'token-asaas-teste')).corpo.ignorado, 'evento sem pagamento');

    st.status = 'PENDING';                                                       // aviso antecipado: a consulta diz que não está pago
    assert.equal((await aviso(recebido, 'token-asaas-teste')).corpo.pendente, true);
    assert.equal(await saldoDe(cid), 0);

    st.status = 'RECEIVED';
    assert.equal((await aviso(recebido, 'token-asaas-teste')).status, 200); assert.equal(await saldoDe(cid), 30);
    assert.equal((await aviso(recebido, 'token-asaas-teste')).status, 200); assert.equal(await saldoDe(cid), 30);   // repetido não credita de novo
  } finally {
    globalThis.fetch = original;
    delete env.ASAAS_API_KEY; delete env.ASAAS_WEBHOOK_TOKEN; delete env.ASAAS_CLIENTE_ID;
    await chamar('/api/pagamentos/gateway', 'PUT', { gateway: 'manual' });
  }
});
