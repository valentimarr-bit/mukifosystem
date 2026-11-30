// Conta do cliente só por e-mail: cadastro, login, "esqueci a senha" pelo e-mail e migração das contas antigas (só celular).
// O envio de e-mail é simulado: o fetch do Brevo é trocado por um registro de chamadas (nada sai para a internet).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const env = {
  DB: criarD1(migracoes),
  ASSETS: { fetch: () => new Response('estatico') },
  ADMIN_TOKEN: 'segredo-teste',
  EMAIL_REMETENTE: 'Mukifo <nao-responda@mukifo.test>',
  BREVO_API_KEY: 'chave-brevo-teste',
};
const SEM_EMAIL = { ...env, EMAIL_REMETENTE: undefined, BREVO_API_KEY: undefined, RESEND_API_KEY: undefined };
const MSG_NEUTRA = 'Se esse e-mail estiver cadastrado, enviamos um código. Se não chegar em 5 minutos, peça no balcão do bar.';

const chamar = async (caminho, corpo, cab = {}, e = env, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.77', ...cab },
  }), e);
  return { status: r.status, corpo: await r.json() };
};
const sessao = (token) => ({ 'X-Sessao-Cliente': token });

let envios, fetchOriginal;
beforeEach(async () => {
  await env.DB.prepare('DELETE FROM tentativa').run();   // contadores por hora começam zerados em cada teste
  envios = [];
  fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (url, op) => {
    let corpo = op?.body; try { corpo = JSON.parse(corpo); } catch { /* corpo de outro tipo */ }
    envios.push({ url: String(url), corpo });
    return new Response(JSON.stringify({ messageId: 'x' }), { status: 201, headers: { 'content-type': 'application/json' } });
  };
});
afterEach(() => { globalThis.fetch = fetchOriginal; });

const codigoDoUltimoEnvio = () => envios.at(-1).corpo.textContent.match(/é: (\d{6})/)[1];
let seq = 0;   // banco de teste é compartilhado: cada cadastro sem e-mail explícito ganha um e-mail próprio
const cadastrar = (extra = {}) => chamar('/api/conta/cadastro', { nome: 'Ana Paula', email: `pessoa${++seq}@email.com`, senha: 'segredo1', aceite: true, ...extra }, {}, env);

test('cadastro: e-mail é obrigatório; celular é opcional; e-mail repetido (sem diferenciar maiúscula) dá 409', async () => {
  const semMail = await chamar('/api/conta/cadastro', { nome: 'Ana Paula', celular: '51999991111', senha: 'segredo1', aceite: true }, {}, env);
  assert.equal(semMail.status, 400);
  assert.match(semMail.corpo.erro, /e-mail/);
  assert.equal((await chamar('/api/conta/cadastro', { nome: 'Ana Paula', email: 'nao-e-email', senha: 'segredo1', aceite: true }, {}, env)).status, 400);
  const sem = await cadastrar({ email: 'ana@email.com', celular: '' });   // celular em branco: conta criada sem contato
  assert.equal(sem.status, 201); assert.equal(sem.corpo.cliente.email, 'ana@email.com'); assert.equal(sem.corpo.faltaEmail, false);
  assert.equal((await cadastrar({ email: 'ANA@Email.com' })).status, 409);
  assert.equal((await cadastrar({ nome: 'Bia', email: 'bia@email.com', celular: '5199' })).status, 400);   // celular inválido
  const com = await cadastrar({ nome: 'Bia', email: 'bia@email.com', celular: '(51) 99999-2222' });
  assert.equal(com.status, 201); assert.equal((await chamar('/api/conta/cadastro', { nome: 'Caio', email: 'caio@email.com', celular: '(51) 99999-2222', senha: 'segredo1', aceite: true }, {}, env)).status, 409);   // celular repetido
});

test('login: entra só pelo e-mail; conta com e-mail não entra pelo celular', async () => {
  const cad = await cadastrar({ email: 'ana.login@email.com', celular: '(51) 97777-1111' });
  assert.equal((await chamar('/api/conta/entrar', { login: 'ANA.login@email.com', senha: 'segredo1' }, {}, env)).status, 200);
  const porCelular = await chamar('/api/conta/entrar', { login: '51977771111', senha: 'segredo1' }, {}, env);
  assert.equal(porCelular.status, 401);
  assert.equal(porCelular.corpo.erro, 'E-mail ou senha não conferem.');
  assert.equal((await chamar('/api/conta/eu', null, sessao(cad.corpo.token), env)).status, 200);
});

test('conta antiga (só celular): entra uma vez pelo celular, vê faltaEmail, fica bloqueada até salvar o e-mail', async () => {
  const cad = await cadastrar({ nome: 'Lia Antiga', email: 'lia@email.com', celular: '(51) 96666-3333' });
  await env.DB.prepare("UPDATE cliente SET email = NULL WHERE email = 'lia@email.com'").run();   // simula cadastro antigo, feito só com celular
  const entrou = await chamar('/api/conta/entrar', { login: '51966663333', senha: 'segredo1' }, {}, env);
  assert.equal(entrou.status, 200); assert.equal(entrou.corpo.faltaEmail, true);
  const tok = entrou.corpo.token;
  const eu = await chamar('/api/conta/eu', null, sessao(tok), env);
  assert.equal(eu.status, 200); assert.equal(eu.corpo.faltaEmail, true);
  const pedido = await chamar('/api/cliente/pedidos', { itens: [{ produto_id: 'x', quantidade: 1 }] }, sessao(tok), env);
  assert.equal(pedido.status, 409); assert.equal(pedido.corpo.faltaEmail, true); assert.equal(pedido.corpo.erro, 'Cadastre seu e-mail para continuar.');
  assert.equal((await chamar('/api/conta/carteira', null, sessao(tok), env)).status, 409);
  assert.equal((await chamar('/api/conta/whats', { aceita: false }, sessao(tok), env, 'PUT')).status, 409);
  assert.equal((await chamar('/api/conta/eu', { email: 'lia@email.com' }, sessao(tok), env, 'PUT')).status, 200);   // salvar o e-mail
  assert.equal((await chamar('/api/conta/eu', null, sessao(tok), env)).corpo.faltaEmail, false);
  assert.equal((await chamar('/api/conta/carteira', null, sessao(tok), env)).status, 200);
  assert.equal((await chamar('/api/conta/entrar', { login: '51966663333', senha: 'segredo1' }, {}, env)).status, 401);   // agora só pelo e-mail
  assert.equal((await chamar('/api/conta/entrar', { login: 'lia@email.com', senha: 'segredo1' }, {}, env)).status, 200);
});

test('salvar e-mail: exige um e-mail válido e que não esteja em outra conta', async () => {
  await cadastrar({ email: 'outra@email.com' });
  await cadastrar({ email: 'dani@email.com', celular: '(51) 95555-4444' });
  await env.DB.prepare("UPDATE cliente SET email = NULL WHERE email = 'dani@email.com'").run();
  const tok = (await chamar('/api/conta/entrar', { login: '51955554444', senha: 'segredo1' }, {}, env)).corpo.token;
  assert.ok(tok);
  assert.equal((await chamar('/api/conta/eu', { email: 'sem-arroba' }, sessao(tok), env, 'PUT')).status, 400);
  assert.equal((await chamar('/api/conta/eu', { email: 'outra@email.com' }, sessao(tok), env, 'PUT')).status, 409);
  assert.equal((await chamar('/api/conta/eu', {}, sessao(tok), env, 'PUT')).status, 409);   // sem e-mail não deixa seguir
  assert.equal((await chamar('/api/conta/eu', { email: 'dani@email.com' }, sessao(tok), env, 'PUT')).status, 200);
});

test('esqueci a senha: resposta neutra, manda 1 e-mail com código de 6 dígitos (10 min), o código troca a senha e vale uma vez', async () => {
  await cadastrar({ email: 'recupera@email.com' });
  envios.length = 0;   // o e-mail de boas-vindas (confirmação) não conta aqui
  const r = await chamar('/api/conta/esqueci', { email: 'recupera@email.com' }, {}, env);
  assert.equal(r.status, 200); assert.equal(r.corpo.mensagem, MSG_NEUTRA);
  assert.equal(envios.length, 1);
  assert.equal(envios[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.deepEqual(envios[0].corpo.to, [{ email: 'recupera@email.com' }]);
  assert.equal(envios[0].corpo.subject, 'Código para trocar sua senha do Mukifo');
  assert.match(envios[0].corpo.textContent, /10 minutos/);
  assert.equal(envios[0].corpo.sender.email, 'nao-responda@mukifo.test');
  const codigo = codigoDoUltimoEnvio();
  assert.match(codigo, /^\d{6}$/);
  const guardado = await env.DB.prepare("SELECT reset_hash FROM cliente WHERE email = 'recupera@email.com'").first();
  assert.ok(guardado.reset_hash && !guardado.reset_hash.includes(codigo), 'só o hash do código fica guardado');
  const ok = await chamar('/api/conta/redefinir', { login: 'recupera@email.com', codigo, senha: 'senha-nova-9' }, {}, env);
  assert.equal(ok.status, 200); assert.ok(ok.corpo.token);
  assert.equal((await chamar('/api/conta/redefinir', { login: 'recupera@email.com', codigo, senha: 'outra-senha-9' }, {}, env)).status, 400);   // uso único
  assert.equal((await chamar('/api/conta/entrar', { login: 'recupera@email.com', senha: 'senha-nova-9' }, {}, env)).status, 200);
});

test('esqueci a senha: conta que não existe recebe a mesma resposta e nada é enviado', async () => {
  const a = await chamar('/api/conta/esqueci', { email: 'ninguem@email.com' }, {}, env);
  const b = await chamar('/api/conta/esqueci', { email: 'nao-e-email' }, {}, env);
  assert.deepEqual(a.corpo, b.corpo); assert.equal(a.status, 200);
  assert.equal(envios.length, 0);
});

test('código vencido (10 minutos) é recusado', async () => {
  await cadastrar({ email: 'vence@email.com' });
  await chamar('/api/conta/esqueci', { email: 'vence@email.com' }, {}, env);
  const codigo = codigoDoUltimoEnvio();
  await env.DB.prepare("UPDATE cliente SET reset_ate = datetime('now', '-1 minute') WHERE email = 'vence@email.com'").run();
  assert.equal((await chamar('/api/conta/redefinir', { login: 'vence@email.com', codigo, senha: 'senha-nova-9' }, {}, env)).status, 400);
});

test('código errado 5 vezes: o certo deixa de valer', async () => {
  await cadastrar({ email: 'tenta@email.com' });
  await chamar('/api/conta/esqueci', { email: 'tenta@email.com' }, {}, env);
  const certo = codigoDoUltimoEnvio(), errado = certo === '000000' ? '111111' : '000000';
  for (let i = 0; i < 4; i++) assert.equal((await chamar('/api/conta/redefinir', { login: 'tenta@email.com', codigo: errado, senha: 'senha-nova-9' }, {}, env)).status, 400);
  assert.equal((await chamar('/api/conta/redefinir', { login: 'tenta@email.com', codigo: errado, senha: 'senha-nova-9' }, {}, env)).status, 400);
  assert.equal((await chamar('/api/conta/redefinir', { login: 'tenta@email.com', codigo: certo, senha: 'senha-nova-9' }, {}, env)).status, 400);
});

test('limite: 3 e-mails por e-mail por hora; o 4º responde igual mas não envia', async () => {
  await cadastrar({ email: 'limite@email.com' });
  envios.length = 0;   // o e-mail de boas-vindas (confirmação) não conta aqui
  for (let i = 0; i < 3; i++) await chamar('/api/conta/esqueci', { email: 'limite@email.com' }, { 'cf-connecting-ip': `203.0.113.${i + 1}` }, env);
  assert.equal(envios.length, 3);
  const quarto = await chamar('/api/conta/esqueci', { email: 'limite@email.com' }, { 'cf-connecting-ip': '203.0.113.9' }, env);
  assert.equal(quarto.status, 200); assert.equal(quarto.corpo.mensagem, MSG_NEUTRA);
  assert.equal(envios.length, 3);
});

test('limite: 10 pedidos por IP por hora', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await chamar('/api/conta/esqueci', { email: `outro${i}@email.com` }, { 'cf-connecting-ip': '203.0.113.50' }, env)).status, 200);
  assert.equal((await chamar('/api/conta/esqueci', { email: 'mais@email.com' }, { 'cf-connecting-ip': '203.0.113.50' }, env)).status, 429);
});

test('sem provedor de e-mail: 503 com o aviso do balcão, e nada é enviado', async () => {
  await cadastrar({ email: 'semmail@email.com' });
  envios.length = 0;   // o e-mail de boas-vindas (confirmação) não conta aqui
  const r = await chamar('/api/conta/esqueci', { email: 'semmail@email.com' }, {}, SEM_EMAIL);
  assert.equal(r.status, 503);
  assert.equal(r.corpo.erro, 'O envio de e-mail ainda não foi configurado. Peça no balcão.');
  assert.equal(envios.length, 0);
});

test('WhatsApp não manda código de recuperação para cliente', async () => {
  await cadastrar({ email: 'zap@email.com', celular: '(51) 94444-5555' });
  await chamar('/api/conta/esqueci', { email: 'zap@email.com' }, {}, env);
  assert.ok(envios.every((e) => e.url.startsWith('https://api.brevo.com/')), 'só o e-mail sai');
});
