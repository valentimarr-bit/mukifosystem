// Confirmação de e-mail: link no cadastro e na troca de e-mail, confirmação pelo token, reenvio com limite, Google verificado, equipe.
// O envio é simulado (fetch do Brevo trocado por um registro) e o Google é simulado com chave RSA local.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto as wc } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(new URL('../migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort();
const CLIENTE_OAUTH = 'cliente-oauth-teste.apps.googleusercontent.com';
const ASSUNTO = 'Confirme seu e-mail no Mukifo';

const par = await wc.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwks = { keys: [{ ...(await wc.subtle.exportKey('jwk', par.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }] };
const b64u = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
async function tokenGoogle(claims = {}) {
  const agora = Math.floor(Date.now() / 1000);
  const dados = { iss: 'https://accounts.google.com', aud: CLIENTE_OAUTH, sub: 'sub-' + Math.random().toString(36).slice(2), email_verified: true, name: 'Gugu', iat: agora, exp: agora + 600, ...claims };
  const c = `${b64u({ alg: 'RS256', kid: 'k1' })}.${b64u(dados)}`;
  const assinatura = Buffer.from(await wc.subtle.sign('RSASSA-PKCS1-v1_5', par.privateKey, new TextEncoder().encode(c))).toString('base64url');
  return `${c}.${assinatura}`;
}

const env = {
  DB: criarD1(migracoes.map((m) => arq(`../migrations/${m}`)).concat([arq('../seed/seed.sql')])),
  ASSETS: { fetch: () => new Response('estatico') },
  CODIGO_PRIMEIRO_ACESSO: 'codigo-teste',
  EMAIL_REMETENTE: 'Mukifo <nao-responda@mukifo.test>',
  BREVO_API_KEY: 'chave-brevo-teste',
  GOOGLE_CLIENT_ID: CLIENTE_OAUTH,
};
const SEM_EMAIL = { ...env, EMAIL_REMETENTE: undefined, BREVO_API_KEY: undefined, RESEND_API_KEY: undefined };

// Registro dos envios (nenhum sai para a internet).
let envios, fetchOriginal;
let reiniciar = true;   // a parte da equipe (testes em sequência) mantém o registro de envios entre os testes
const json = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
beforeEach(() => {
  if (reiniciar) envios = [];
  fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (url, op) => {
    const u = String(url);
    if (u === 'https://www.googleapis.com/oauth2/v3/certs') return json(jwks);
    if (u.startsWith('https://api.brevo.com/')) { envios.push(JSON.parse(op.body)); return json({ messageId: 'm' }, 201); }
    throw new Error('rede não esperada no teste: ' + u);
  };
});
afterEach(() => { globalThis.fetch = fetchOriginal; });

const chamar = async (caminho, metodo, corpo, opts = {}) => {
  const headers = { 'content-type': 'application/json', 'CF-Connecting-IP': opts.ip ?? '7.7.7.7' };
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.sessao) headers['X-Sessao-Cliente'] = opts.sessao;
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers,
  }), opts.env ?? env);
  return { status: r.status, corpo: await r.json() };
};

const ultimoEnvio = () => envios.at(-1);
const linkDoUltimoEnvio = () => ultimoEnvio().textContent.match(/https:\/\/mukifo\.test\/confirmar-email\.html\?t=([0-9a-f]{64})/)[0];
const tokenDoUltimoEnvio = () => linkDoUltimoEnvio().split('t=')[1];
const confirmar = (t) => chamar('/api/email/confirmar', 'POST', { t });
const cadastrar = (email, nome = 'Dani') => chamar('/api/conta/cadastro', 'POST', { nome, email, senha: 'senha-' + nome.toLowerCase(), aceite: true });

test('cadastro de cliente manda 1 e-mail com o link; o link confirma a conta', async () => {
  const r = await cadastrar('dani@email.com');
  assert.equal(r.status, 201);
  assert.equal(r.corpo.cliente.emailConfirmado, false);
  assert.equal(envios.length, 1);
  assert.deepEqual(envios[0].to, [{ email: 'dani@email.com' }]);
  assert.equal(envios[0].subject, ASSUNTO);
  assert.match(envios[0].textContent, /Bem-vindo\(a\) ao Mukifo!/);
  assert.match(envios[0].htmlContent, /Confirmar meu e-mail/);
  const t = tokenDoUltimoEnvio();
  // só o hash do token fica guardado
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM email_confirmacao WHERE token_hash = ?').bind(t).first()).n, 0);
  const ok = await confirmar(t);
  assert.equal(ok.status, 200); assert.deepEqual(ok.corpo, { ok: true, tipo: 'cliente' });
  const eu = await chamar('/api/conta/eu', 'GET', null, { sessao: r.corpo.token });
  assert.equal(eu.corpo.cliente.emailConfirmado, true);
});

test('link usado de novo dá 400; token inventado também', async () => {
  await cadastrar('usado@email.com', 'Usado');
  const t = tokenDoUltimoEnvio();
  assert.equal((await confirmar(t)).status, 200);
  const de_novo = await confirmar(t);
  assert.equal(de_novo.status, 400); assert.equal(de_novo.corpo.erro, 'Link inválido ou já usado.');
  const inventado = await confirmar('a'.repeat(64));
  assert.equal(inventado.status, 400); assert.equal(inventado.corpo.erro, 'Link inválido ou já usado.');
  assert.equal((await chamar('/api/email/confirmar', 'POST', {})).status, 400);
});

test('link vencido (48 horas) dá 410 e pede outro', async () => {
  await cadastrar('vence@email.com', 'Vence');
  const t = tokenDoUltimoEnvio();
  await env.DB.prepare("UPDATE email_confirmacao SET expira_em = datetime('now', '-1 minute') WHERE email = 'vence@email.com'").run();
  const r = await confirmar(t);
  assert.equal(r.status, 410); assert.equal(r.corpo.erro, 'Esse link venceu. Peça outro.');
});

test('e-mail trocado depois do envio: o link antigo dá 400; o link novo confirma o e-mail novo', async () => {
  const r = await cadastrar('antigo@email.com', 'Troca');
  const tAntigo = tokenDoUltimoEnvio();
  const troca = await chamar('/api/conta/eu', 'PUT', { email: 'novo@email.com' }, { sessao: r.corpo.token });
  assert.equal(troca.status, 200);
  assert.equal(envios.length, 2, 'a troca manda um link para o e-mail novo');
  assert.deepEqual(envios[1].to, [{ email: 'novo@email.com' }]);
  const velho = await confirmar(tAntigo);
  assert.equal(velho.status, 400);
  const novo = await confirmar(tokenDoUltimoEnvio());
  assert.equal(novo.status, 200);
  const eu = await chamar('/api/conta/eu', 'GET', null, { sessao: r.corpo.token });
  assert.equal(eu.corpo.cliente.emailConfirmado, true);
});

test('trocar o e-mail zera a confirmação; trocar só o nome não zera', async () => {
  const r = await cadastrar('zera@email.com', 'Zera');
  await confirmar(tokenDoUltimoEnvio());
  await chamar('/api/conta/eu', 'PUT', { nome: 'Zera Nova' }, { sessao: r.corpo.token });
  assert.equal((await chamar('/api/conta/eu', 'GET', null, { sessao: r.corpo.token })).corpo.cliente.emailConfirmado, true);
  assert.equal(envios.length, 1, 'trocar só o nome não manda link');
  await chamar('/api/conta/eu', 'PUT', { email: 'zera2@email.com' }, { sessao: r.corpo.token });
  assert.equal((await chamar('/api/conta/eu', 'GET', null, { sessao: r.corpo.token })).corpo.cliente.emailConfirmado, false);
});

test('reenvio do cliente: até 3 por hora; o 4º dá 429; cada novo link invalida o anterior', async () => {
  const r = await cadastrar('reenvia@email.com', 'Reenvia');
  const primeiro = tokenDoUltimoEnvio();
  for (let i = 0; i < 3; i++) {
    const x = await chamar('/api/conta/email/reenviar', 'POST', {}, { sessao: r.corpo.token });
    assert.equal(x.status, 200);
  }
  assert.equal(envios.length, 4, 'cadastro + 3 reenvios');
  const quarto = await chamar('/api/conta/email/reenviar', 'POST', {}, { sessao: r.corpo.token });
  assert.equal(quarto.status, 429);
  assert.equal(envios.length, 4);
  assert.equal((await confirmar(primeiro)).status, 400, 'o link do cadastro já não vale');
  assert.equal((await confirmar(tokenDoUltimoEnvio())).status, 200);
});

test('já confirmado: reenviar dá 409', async () => {
  const r = await cadastrar('ja@email.com', 'Ja');
  await confirmar(tokenDoUltimoEnvio());
  const x = await chamar('/api/conta/email/reenviar', 'POST', {}, { sessao: r.corpo.token });
  assert.equal(x.status, 409); assert.equal(x.corpo.erro, 'Esse e-mail já está confirmado.');
});

test('Google com e-mail verificado: entra já confirmado e não manda nada', async () => {
  const credential = await tokenGoogle({ email: 'gugu@gmail.com', sub: 'gsub-1' });
  const r = await chamar('/api/conta/google', 'POST', { credential, aceite: true });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.cliente.emailConfirmado, true);
  assert.equal(envios.length, 0);
});

test('sem provedor de e-mail: o cadastro segue (200) e nada é enviado', async () => {
  const r = await chamar('/api/conta/cadastro', 'POST', { nome: 'Sem Mail', email: 'semmail@email.com', senha: 'senha-sem', aceite: true }, { env: SEM_EMAIL });
  assert.equal(r.status, 201);
  assert.equal(r.corpo.cliente.emailConfirmado, false);
  assert.equal(envios.length, 0);
  const x = await chamar('/api/conta/email/reenviar', 'POST', {}, { sessao: r.corpo.token, env: SEM_EMAIL });
  assert.equal(x.status, 503);
});

let tokenDono, idBeto, tokenBeto;
test('equipe: o primeiro acesso do dono manda o link (tom da equipe)', async () => {
  reiniciar = false;
  const d = await chamar('/api/auth/primeiro-acesso', 'POST', { nome: 'Ana', senha: 'senha-da-ana', codigo: 'codigo-teste', email: 'dono@mukifo.test' });
  assert.equal(d.status, 200); tokenDono = d.corpo.token;
  assert.equal(envios.length, 1);
  assert.deepEqual(envios[0].to, [{ email: 'dono@mukifo.test' }]);
  assert.match(envios[0].textContent, /Seu acesso ao sistema do Mukifo/);
  const eu = await chamar('/api/auth/eu', 'GET', null, { token: tokenDono });
  assert.equal(eu.corpo.usuario.emailConfirmado, false);
  assert.equal((await confirmar(tokenDoUltimoEnvio())).corpo.tipo, 'usuario');
  assert.equal((await chamar('/api/auth/eu', 'GET', null, { token: tokenDono })).corpo.usuario.emailConfirmado, true);
});

test('o dono cria um login: manda o link; o dono reenvia; quem não é dono não reenvia', async () => {
  const c = await chamar('/api/usuarios', 'POST', { nome: 'Beto', email: 'beto@mukifo.test', senha: 'senha-do-beto', cargo: 'gerente' }, { token: tokenDono });
  assert.equal(c.status, 200);
  assert.equal(envios.length, 2);
  assert.deepEqual(envios[1].to, [{ email: 'beto@mukifo.test' }]);
  const lista = (await chamar('/api/usuarios', 'GET', null, { token: tokenDono })).corpo;
  const beto = lista.find((u) => u.nome === 'Beto');
  idBeto = beto.id;
  assert.equal(beto.emailConfirmado, false);
  // Beto entra e troca a senha provisória para usar o sistema
  const login = await chamar('/api/auth/entrar', 'POST', { nome: 'Beto', senha: 'senha-do-beto' });
  await chamar('/api/auth/trocar-senha', 'POST', { senhaAtual: 'senha-do-beto', senhaNova: 'senha-nova-beto' }, { token: login.corpo.token });
  const de_novo = await chamar('/api/auth/entrar', 'POST', { nome: 'Beto', senha: 'senha-nova-beto' });
  tokenBeto = de_novo.corpo.token;
  assert.equal((await chamar(`/api/usuarios/${idBeto}/reenviar-confirmacao`, 'POST', {}, { token: tokenBeto })).status, 403);
  const reenvio = await chamar(`/api/usuarios/${idBeto}/reenviar-confirmacao`, 'POST', {}, { token: tokenDono });
  assert.equal(reenvio.status, 200);
  assert.equal(envios.length, 3);
  assert.equal((await chamar(`/api/usuarios/${idBeto}/reenviar-confirmacao`, 'POST', {}, { token: tokenDono })).status, 200);
  assert.equal(envios.length, 4);
});

test('a pessoa confirma pelo link; depois a própria tela pode reenviar (409 quando já confirmado)', async () => {
  const t = tokenDoUltimoEnvio();
  const ok = await confirmar(t);
  assert.equal(ok.status, 200); assert.equal(ok.corpo.tipo, 'usuario');
  assert.equal((await chamar('/api/auth/eu', 'GET', null, { token: tokenBeto })).corpo.usuario.emailConfirmado, true);
  const x = await chamar('/api/auth/email/reenviar', 'POST', {}, { token: tokenBeto });
  assert.equal(x.status, 409);
  const lista = (await chamar('/api/usuarios', 'GET', null, { token: tokenDono })).corpo;
  assert.equal(lista.find((u) => u.nome === 'Beto').emailConfirmado, true);
});

test('o dono troca o e-mail de alguém: a confirmação recomeça com um link para o novo e-mail', async () => {
  const antes = envios.length;
  const r = await chamar(`/api/usuarios/${idBeto}`, 'PUT', { email: 'beto.novo@mukifo.test' }, { token: tokenDono });
  assert.equal(r.status, 200);
  assert.equal(envios.length, antes + 1);
  assert.deepEqual(envios.at(-1).to, [{ email: 'beto.novo@mukifo.test' }]);
  const lista = (await chamar('/api/usuarios', 'GET', null, { token: tokenDono })).corpo;
  assert.equal(lista.find((u) => u.nome === 'Beto').emailConfirmado, false);
});

test('a própria pessoa troca o e-mail em "Meu e-mail": manda o link; nome igual não manda', async () => {
  const antes = envios.length;
  const igual = await chamar('/api/auth/meu-email', 'PUT', { email: 'beto.novo@mukifo.test' }, { token: tokenBeto });
  assert.equal(igual.status, 200); assert.equal(envios.length, antes);
  const troca = await chamar('/api/auth/meu-email', 'PUT', { email: 'beto.final@mukifo.test' }, { token: tokenBeto });
  assert.equal(troca.status, 200);
  assert.equal(envios.length, antes + 1);
  assert.deepEqual(envios.at(-1).to, [{ email: 'beto.final@mukifo.test' }]);
});

test('equipe com Google: e-mail que o Google confirmou fica confirmado na hora', async () => {
  await chamar('/api/usuarios', 'POST', { nome: 'Dora', email: 'dora@gmail.com', senha: 'senha-da-dora', cargo: 'atendente' }, { token: tokenDono });
  const antes = envios.length;
  const credential = await tokenGoogle({ email: 'dora@gmail.com', sub: 'gsub-dora' });
  const r = await chamar('/api/auth/google', 'POST', { credential });
  assert.equal(r.status, 200);
  assert.equal(envios.length, antes);
  const lista = (await chamar('/api/usuarios', 'GET', null, { token: tokenDono })).corpo;
  assert.equal(lista.find((u) => u.nome === 'Dora').emailConfirmado, true);
});

test('link de confirmação não aparece no registro de auditoria', async () => {
  const registros = await env.DB.prepare("SELECT resumo FROM auditoria WHERE rota = '/api/email/confirmar'").all();
  assert.ok(registros.results.length > 0, 'a confirmação fica registrada na auditoria');
  for (const r of registros.results) assert.ok(!/[0-9a-f]{64}/.test(r.resumo ?? ''), 'o token não pode ir para o registro');
});
