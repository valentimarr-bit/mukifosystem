// Entrar com Google: equipe (só e-mail já cadastrado e ativo) e clientes; chave do cliente com reserva (GMAIL_CLIENT_ID).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto as wc } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const MIGRACOES = ['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap'];
const CLIENTE_OAUTH = 'cliente-oauth-teste.apps.googleusercontent.com';
const CLIENTE_GMAIL = 'gmail-oauth-teste.apps.googleusercontent.com';

// Chave RSA local e certificados falsos: o Worker confere a assinatura de verdade.
const par = await wc.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const outraChave = await wc.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwks = { keys: [{ ...(await wc.subtle.exportKey('jwk', par.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }] };

// Simula o Google: só o endereço dos certificados é respondido aqui; o resto segue para a rede real (não usado).
let certificadosBuscados = 0;
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, opcoes) => {
  if (String(url) === 'https://www.googleapis.com/oauth2/v3/certs') { certificadosBuscados++; return new Response(JSON.stringify(jwks), { headers: { 'content-type': 'application/json' } }); }
  return fetchReal(url, opcoes);
};

const b64u = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
async function tokenGoogle(claims = {}, chave = par.privateKey) {
  const agora = Math.floor(Date.now() / 1000);
  const dados = { iss: 'https://accounts.google.com', aud: CLIENTE_OAUTH, sub: '1100223344', email: 'beto@mukifo.test', email_verified: true, name: 'Beto', iat: agora, exp: agora + 600, ...claims };
  const c = `${b64u({ alg: 'RS256', kid: 'k1' })}.${b64u(dados)}`;
  const assinatura = Buffer.from(await wc.subtle.sign('RSASSA-PKCS1-v1_5', chave, new TextEncoder().encode(c))).toString('base64url');
  return `${c}.${assinatura}`;
}

const banco = criarD1([...MIGRACOES.map((m) => arq(`../migrations/${m}.sql`)), arq('../seed/seed.sql')]);   // um só banco para todos os ambientes
const base = (extra = {}) => ({ DB: banco, ASSETS: { fetch: () => new Response('x') }, CODIGO_PRIMEIRO_ACESSO: 'codigo-teste', ADMIN_TOKEN: 'segredo-teste', GOOGLE_CLIENT_ID: CLIENTE_OAUTH, ...extra });
const env = base();
const chamar = async (caminho, metodo = 'GET', corpo, token = null, ambiente = env) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '7.7.7.7', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), ambiente);
  return { status: r.status, corpo: await r.json() };
};

let tokenDono;
test('prepara a equipe: dono, Beto (provisório) e Caio (desativado)', async () => {
  const d = await chamar('/api/auth/primeiro-acesso', 'POST', { nome: 'Ana', senha: 'senha-da-ana', codigo: 'codigo-teste', email: 'dono@mukifo.test' });
  assert.equal(d.status, 200); tokenDono = d.corpo.token;
  assert.equal((await chamar('/api/usuarios', 'POST', { nome: 'Beto', email: 'beto@mukifo.test', senha: 'senha-do-beto' }, tokenDono)).status, 200);
  assert.equal((await chamar('/api/usuarios', 'POST', { nome: 'Caio', email: 'caio@mukifo.test', senha: 'senha-do-caio' }, tokenDono)).status, 200);
  const lista = (await chamar('/api/usuarios', 'GET', null, tokenDono)).corpo;
  const caio = lista.find((u) => u.nome === 'Caio');
  assert.equal((await chamar(`/api/usuarios/${caio.id}`, 'PUT', { ativo: false }, tokenDono)).status, 200);
});

test('estado informa o id do Google quando configurado', async () => {
  assert.equal((await chamar('/api/auth/estado')).corpo.googleClientId, CLIENTE_OAUTH);
  const semGoogle = base({ GOOGLE_CLIENT_ID: undefined });
  assert.equal((await chamar('/api/auth/estado', 'GET', null, null, semGoogle)).corpo.googleClientId, null);
});

test('membro da equipe com e-mail confirmado entra e não precisa trocar a senha provisória', async () => {
  const r = await chamar('/api/auth/google', 'POST', { credential: await tokenGoogle() });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.usuario.nome, 'Beto');
  assert.equal(r.corpo.trocarSenha, false);
  const eu = await chamar('/api/auth/eu', 'GET', null, r.corpo.token);
  assert.equal(eu.status, 200);
  assert.equal(eu.corpo.usuario.nome, 'Beto');
  assert.equal(eu.corpo.trocarSenha, false);
  assert.equal(certificadosBuscados, 1);   // as chaves do Google ficam guardadas por 1 hora
});

test('recusas: e-mail fora da equipe, não verificado, app errado, vencido, assinatura falsa e login desativado', async () => {
  const desconhecido = await chamar('/api/auth/google', 'POST', { credential: await tokenGoogle({ email: 'estranho@gmail.com' }) });
  assert.equal(desconhecido.status, 401);
  assert.equal(desconhecido.corpo.erro, 'Esse e-mail Google não está cadastrado na equipe. Peça ao dono para cadastrar.');
  assert.equal((await chamar('/api/usuarios', 'GET', null, tokenDono)).corpo.some((u) => u.email === 'estranho@gmail.com'), false);   // não cria login
  assert.equal((await chamar('/api/auth/google', 'POST', { credential: await tokenGoogle({ email_verified: false }) })).status, 401);
  assert.equal((await chamar('/api/auth/google', 'POST', { credential: await tokenGoogle({ aud: 'outro-app.apps.googleusercontent.com' }) })).status, 401);
  assert.equal((await chamar('/api/auth/google', 'POST', { credential: await tokenGoogle({ exp: 1 }) })).status, 401);
  assert.equal((await chamar('/api/auth/google', 'POST', { credential: await tokenGoogle({}, outraChave.privateKey) })).status, 401);
  const desativado = await chamar('/api/auth/google', 'POST', { credential: await tokenGoogle({ email: 'caio@mukifo.test' }) });
  assert.equal(desativado.status, 401);
  assert.match(desativado.corpo.erro, /desativado/);
  assert.equal((await chamar('/api/auth/google', 'POST', { credential: 'nao-e-token' })).status, 401);
});

test('sem cliente OAuth configurado, o login com Google fica desligado', async () => {
  const sem = base({ GOOGLE_CLIENT_ID: undefined });
  assert.equal((await chamar('/api/auth/google', 'POST', { credential: 'x' }, null, sem)).status, 503);
});

test('a reserva GMAIL_CLIENT_ID serve de cliente para a equipe e para o cliente', async () => {
  const soGmail = base({ GOOGLE_CLIENT_ID: undefined, GMAIL_CLIENT_ID: CLIENTE_GMAIL, GMAIL_CLIENT_SECRET: 'segredo' });
  assert.equal((await chamar('/api/auth/estado', 'GET', null, null, soGmail)).corpo.googleClientId, CLIENTE_GMAIL);
  assert.equal((await chamar('/api/auth/google', 'POST', { credential: await tokenGoogle({ aud: CLIENTE_OAUTH }) }, null, soGmail)).status, 401);   // app antigo não entra
  const pelaReserva = await chamar('/api/auth/google', 'POST', { credential: await tokenGoogle({ aud: CLIENTE_GMAIL }) }, null, soGmail);
  assert.equal(pelaReserva.status, 200);
  assert.equal(pelaReserva.corpo.usuario.nome, 'Beto');
});

test('cliente: /api/conta/google funciona com a reserva GMAIL_CLIENT_ID e a página recebe o id', async () => {
  const soGmail = base({ GOOGLE_CLIENT_ID: undefined, GMAIL_CLIENT_ID: CLIENTE_GMAIL });
  assert.equal((await chamar('/api/conta/niveis', 'GET', null, null, soGmail)).corpo.google_client_id, CLIENTE_GMAIL);
  const token = await tokenGoogle({ aud: CLIENTE_GMAIL, sub: '5550001', email: 'cliente.nova@gmail.com', name: 'Cliente Nova' });
  const r = await chamar('/api/conta/google', 'POST', { credential: token, aceite: true }, null, soGmail);
  assert.equal(r.status, 200);
  assert.equal(r.corpo.cliente.email, 'cliente.nova@gmail.com');
  assert.equal((await chamar('/api/conta/google', 'POST', { credential: token, aceite: true }, null, base({ GOOGLE_CLIENT_ID: undefined, GMAIL_CLIENT_ID: undefined }))).status, 503);
});

test('o login da equipe com Google fica registrado na auditoria', async () => {
  const linha = await env.DB.prepare("SELECT acao, status FROM auditoria WHERE acao = 'Entrou com Google' ORDER BY id DESC LIMIT 1").first();
  assert.ok(linha, 'faltou o registro');
  assert.equal(linha.status, 200);
});

test('cliente: criar conta com Google exige a caixa dos termos (LGPD) e respeita o WhatsApp opcional', async () => {
  const token = await tokenGoogle({ sub: '7770001', email: 'lgpd.nova@gmail.com', name: 'Lia' });
  const sem = await chamar('/api/conta/google', 'POST', { credential: token });
  assert.equal(sem.status, 400); assert.equal(sem.corpo.precisaAceite, true);
  assert.equal(await banco.prepare("SELECT COUNT(*) AS n FROM cliente WHERE email = 'lgpd.nova@gmail.com'").first().then((r) => r.n), 0, 'sem aceite não cria conta');
  assert.equal((await chamar('/api/conta/google', 'POST', { credential: token, aceite: true, celular: '123' })).status, 400, 'celular inválido');
  const ok = await chamar('/api/conta/google', 'POST', { credential: token, aceite: true, whats: true, celular: '(51) 99876-5432' });
  assert.equal(ok.status, 200);
  const cli = await banco.prepare("SELECT aceite_em, celular, whats_aceite_em FROM cliente WHERE email = 'lgpd.nova@gmail.com'").first();
  assert.ok(cli.aceite_em); assert.ok(cli.celular); assert.ok(cli.whats_aceite_em, 'marcou WhatsApp: consentimento registrado');
  // conta que já existe entra sem precisar do aceite de novo
  assert.equal((await chamar('/api/conta/google', 'POST', { credential: token })).status, 200);
  // sem marcar WhatsApp, não registra consentimento
  const t2 = await tokenGoogle({ sub: '7770002', email: 'lgpd.sem.zap@gmail.com', name: 'Rui' });
  assert.equal((await chamar('/api/conta/google', 'POST', { credential: t2, aceite: true, whats: false, celular: '51991112222' })).status, 200);
  assert.equal((await banco.prepare("SELECT whats_aceite_em FROM cliente WHERE email = 'lgpd.sem.zap@gmail.com'").first()).whats_aceite_em, null);
});
