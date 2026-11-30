// Confirmar celular pelo WhatsApp: código de 6 dígitos que o cliente manda ao bar; o webhook da Meta confirma.
// Nada sai para a internet: a assinatura é feita aqui com a mesma chave que o teste configura.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { mesmoCelular, variantesCelular, extrairCodigo } from '../src/whats_confirmar.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const SEGREDO = 'segredo-app-teste', VERIFICAR = 'token-verificar-teste';
const base = () => ({
  DB: criarD1(migracoes),
  ASSETS: { fetch: () => new Response('estatico') },
  ADMIN_TOKEN: 'segredo-teste',
  WHATSAPP_NUMERO: '5551999990000',
  WHATSAPP_VERIFY_TOKEN: VERIFICAR,
  WHATSAPP_APP_SECRET: SEGREDO,
});

const chamar = async (env, caminho, corpo, cab = {}, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.20', ...cab },
  }), env);
  const texto = await r.text();
  let corpoResp = texto; try { corpoResp = JSON.parse(texto); } catch { /* texto puro */ }
  return { status: r.status, corpo: corpoResp };
};
const assinar = async (texto, segredo = SEGREDO) => {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(texto)));
  return 'sha256=' + [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
};
const mensagem = (texto, de = '5551999998888') => JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { messages: [{ from: de, type: 'text', text: { body: texto } }] } }] }] });
const webhook = async (env, corpo, assinatura) => {
  const r = await worker.fetch(new Request('https://mukifo.test/api/whatsapp/webhook', { method: 'POST', body: corpo, headers: { 'content-type': 'application/json', 'X-Hub-Signature-256': assinatura ?? await assinar(corpo) } }), env);
  const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch { /* texto */ }
  return { status: r.status, corpo: j };
};
async function conta(env, email = 'ana@mukifo.test', celular) {
  const r = await chamar(env, '/api/conta/cadastro', { nome: 'Ana', email, celular, senha: 'senha123', aceite: true });
  assert.equal(r.status, 201, JSON.stringify(r.corpo));
  return { token: r.corpo.token, id: r.corpo.cliente.id, cab: { 'X-Sessao-Cliente': r.corpo.token } };
}
async function pedirCodigo(env, cab) {
  const r = await chamar(env, '/api/conta/whats/codigo', {}, cab);
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  return r.corpo;
}
const status = async (env, cab) => (await chamar(env, '/api/conta/whats/status', undefined, cab)).corpo;
const celularDo = async (env, id) => (await env.DB.prepare('SELECT celular, celular_verificado_em FROM cliente WHERE id = ?').bind(id).first());

test('GET do webhook: token certo devolve o desafio em texto; token errado ou modo errado → 403', async () => {
  const env = base();
  const ok = await worker.fetch(new Request(`https://mukifo.test/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${VERIFICAR}&hub.challenge=12345`), env);
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), '12345');
  assert.match(ok.headers.get('content-type'), /text\/plain/);
  const errado = await worker.fetch(new Request('https://mukifo.test/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=outro&hub.challenge=1'), env);
  assert.equal(errado.status, 403);
  const modo = await worker.fetch(new Request(`https://mukifo.test/api/whatsapp/webhook?hub.mode=ping&hub.verify_token=${VERIFICAR}&hub.challenge=1`), env);
  assert.equal(modo.status, 403);
});

test('POST com assinatura errada ou ausente → 401, e nada é confirmado', async () => {
  const env = base();
  const cli = await conta(env);
  const { codigo } = await pedirCodigo(env, cli.cab);
  const corpo = mensagem(`MUKIFO ${codigo}`);
  assert.equal((await webhook(env, corpo, 'sha256=00')).status, 401);
  assert.equal((await webhook(env, corpo, await assinar(corpo, 'outra-chave'))).status, 401);
  const r = await worker.fetch(new Request('https://mukifo.test/api/whatsapp/webhook', { method: 'POST', body: corpo }), env);
  assert.equal(r.status, 401);
  assert.equal((await celularDo(env, cli.id)).celular, null);
});

test('mensagem com o código certo confirma o celular (sem o 55) e marca a hora', async () => {
  const env = base();
  const cli = await conta(env);
  const { codigo, link } = await pedirCodigo(env, cli.cab);
  assert.equal(link, `https://wa.me/5551999990000?text=${encodeURIComponent('MUKIFO ' + codigo)}`);
  const corpo = mensagem(`mukifo ${codigo}`, '5551999998888');
  const r = await webhook(env, corpo);
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo, { ok: true });   // não responde mensagem ao cliente
  const d = await celularDo(env, cli.id);
  assert.equal(d.celular, '51999998888');
  assert.ok(d.celular_verificado_em);
  assert.deepEqual(await status(env, cli.cab), { verificado: true, celular: '51999998888', em_uso: false });
});

test('código errado, vencido ou já usado não muda nada', async () => {
  const env = base();
  const cli = await conta(env);
  const { codigo } = await pedirCodigo(env, cli.cab);
  await webhook(env, mensagem('MUKIFO 000000'));
  assert.equal((await celularDo(env, cli.id)).celular, null);
  await env.DB.prepare("UPDATE whats_codigo SET expira_em = '2000-01-01 00:00:00' WHERE codigo = ?").bind(codigo).run();
  await webhook(env, mensagem(`MUKIFO ${codigo}`));
  assert.equal((await celularDo(env, cli.id)).celular, null);
  // usado: confirma uma vez, a segunda mensagem com o mesmo código não troca o celular
  const outra = await conta(env, 'outra@mukifo.test');
  const novo = await pedirCodigo(env, outra.cab);
  await webhook(env, mensagem(`MUKIFO ${novo.codigo}`, '5551988887777'));
  await webhook(env, mensagem(`MUKIFO ${novo.codigo}`, '5551900001111'));
  assert.equal((await celularDo(env, outra.id)).celular, '51988887777');
});

test('gerar um código novo invalida o anterior', async () => {
  const env = base();
  const cli = await conta(env);
  const primeiro = await pedirCodigo(env, cli.cab);
  const segundo = await pedirCodigo(env, cli.cab);
  assert.notEqual(primeiro.codigo, segundo.codigo);
  await webhook(env, mensagem(`MUKIFO ${primeiro.codigo}`));
  assert.equal((await celularDo(env, cli.id)).celular, null);
  await webhook(env, mensagem(`MUKIFO ${segundo.codigo}`));
  assert.equal((await celularDo(env, cli.id)).celular, '51999998888');
});

test('celular já usado por outra conta: não sobrescreve, marca em_uso e a tela avisa', async () => {
  const env = base();
  const dona = await conta(env, 'dona@mukifo.test', '51977776666');
  const cli = await conta(env, 'nova@mukifo.test');
  const { codigo } = await pedirCodigo(env, cli.cab);
  await webhook(env, mensagem(`MUKIFO ${codigo}`, '5551977776666'));
  assert.equal((await celularDo(env, dona.id)).celular_verificado_em, null);
  assert.equal((await celularDo(env, cli.id)).celular, null);
  assert.deepEqual(await status(env, cli.cab), { verificado: false, celular: null, em_uso: true });
  // com o 9 a mais (a outra conta tem 10 dígitos e o celular chega com 11)
  const antiga = await conta(env, 'antiga@mukifo.test', '5188885555');
  const c3 = await conta(env, 'terceira@mukifo.test');
  const cod3 = await pedirCodigo(env, c3.cab);
  await webhook(env, mensagem(`MUKIFO ${cod3.codigo}`, '5551988885555'));
  assert.equal((await celularDo(env, antiga.id)).celular, '5188885555');
  assert.equal((await status(env, c3.cab)).em_uso, true);
});

test('9º dígito: o mesmo número com ou sem o 9 é tratado como igual e não troca o que estava salvo', async () => {
  const env = base();
  const cli = await conta(env, 'nove@mukifo.test', '51999998888');
  const { codigo } = await pedirCodigo(env, cli.cab);
  await webhook(env, mensagem(`MUKIFO ${codigo}`, '555199998888'));   // chega sem o 9
  const d = await celularDo(env, cli.id);
  assert.equal(d.celular, '51999998888');
  assert.ok(d.celular_verificado_em);
});

test('helpers do celular: com e sem o 9, e o código dentro do texto', () => {
  assert.equal(mesmoCelular('51999998888', '5199998888'), true);
  assert.equal(mesmoCelular('(51) 99999-8888', '5199998888'), true);
  assert.equal(mesmoCelular('51999998888', '51999998888'), true);
  assert.equal(mesmoCelular('51999998888', '5188888888'), false);
  assert.equal(mesmoCelular('51999998888', '5299998888'), false);
  assert.equal(mesmoCelular('11', '5199998888'), false);
  assert.deepEqual(variantesCelular('5199998888'), ['5199998888', '51999998888']);
  assert.deepEqual(variantesCelular('51999998888'), ['51999998888', '5199998888']);
  assert.equal(extrairCodigo('Oi, MUKIFO 123456!'), '123456');
  assert.equal(extrairCodigo('mukifo12345'), null);
  assert.equal(extrairCodigo('sem código'), null);
});

test('sem WHATSAPP_NUMERO: pedir o código dá 503 com aviso', async () => {
  const env = { ...base(), WHATSAPP_NUMERO: undefined };
  const cli = await conta(env);
  const r = await chamar(env, '/api/conta/whats/codigo', {}, cli.cab);
  assert.equal(r.status, 503);
  assert.equal(r.corpo.erro, 'A confirmação por WhatsApp ainda não foi ligada.');
});

test('limite de 5 códigos por hora por cliente', async () => {
  const env = base();
  const cli = await conta(env);
  for (let i = 0; i < 5; i++) await pedirCodigo(env, cli.cab);
  const r = await chamar(env, '/api/conta/whats/codigo', {}, cli.cab);
  assert.equal(r.status, 429);
});

test('pedir o código exige login de cliente', async () => {
  const env = base();
  assert.equal((await chamar(env, '/api/conta/whats/codigo', {})).status, 401);
  assert.equal((await chamar(env, '/api/conta/whats/status')).status, 401);
});

test('a equipe vê o selo de WhatsApp na lista de clientes', async () => {
  const env = base();
  const cli = await conta(env, 'selo@mukifo.test');
  const { codigo } = await pedirCodigo(env, cli.cab);
  await webhook(env, mensagem(`MUKIFO ${codigo}`));
  const lista = (await chamar(env, '/api/clientes', undefined, { authorization: 'Bearer segredo-teste' })).corpo;
  assert.equal(lista.clientes.find((c) => c.id === cli.id).celular_verificado, true);
});
