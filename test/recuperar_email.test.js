// Esqueci a senha pelo e-mail (código de 6 dígitos) e e-mail de cada login.
// O envio é simulado: o fetch dos provedores (Brevo e Resend) é trocado por um registro de chamadas.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { remetente, provedorEmail, limparAcessoGmail } from '../src/email.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const env = {
  DB: criarD1([arq('../migrations/0001_inicial.sql'), arq('../migrations/0002_lista_compras.sql'), arq('../migrations/0003_usuarios.sql'), arq('../migrations/0004_fotos.sql'), arq('../migrations/0005_alerta_estoque.sql'), arq('../migrations/0006_venda.sql'), arq('../migrations/0007_cliente.sql'), arq('../migrations/0008_combos.sql'), arq('../migrations/0009_trava_estoque.sql'), arq('../migrations/0010_estoque_recomendado.sql'), arq('../migrations/0011_indices.sql'), arq('../migrations/0012_financeiro.sql'), arq('../migrations/0013_clientes_e_dias.sql'), arq('../migrations/0014_indices_estoque.sql'), arq('../migrations/0015_recuperar_senha.sql'), arq('../migrations/0016_auditoria.sql'), arq('../migrations/0017_tempo_preparo.sql'), arq('../migrations/0018_pronta_entrega.sql'), arq('../migrations/0019_entrega_parcial.sql'), arq('../migrations/0020_carteira.sql'), arq('../migrations/0021_item_pronto.sql'), arq('../migrations/0022_campeonato.sql'), arq('../migrations/0023_gateway.sql'), arq('../migrations/0024_sinuca.sql'), arq('../migrations/0025_nota_fiscal.sql'), arq('../migrations/0026_fiscal.sql'), arq('../migrations/0027_pix_monitor.sql'), arq('../migrations/0028_canais.sql'), arq('../migrations/0029_whatsapp.sql'), arq('../migrations/0030_consentimento_whats.sql'), arq('../migrations/0031_campeonato_nivel.sql'), arq('../migrations/0032_jogador_titulo.sql'), arq('../migrations/0033_sinuca_resultado.sql'), arq('../migrations/0035_seguranca.sql'), arq('../migrations/0037_promocao.sql'), arq('../migrations/0038_converter_promos.sql'), arq('../migrations/0039_foto_original.sql'), arq('../migrations/0040_promo_kit_guri.sql'), arq('../migrations/0041_email_usuario.sql'), arq('../migrations/0042_whats_confirmar.sql'), arq('../migrations/0043_email_confirmacao.sql'), arq('../migrations/0044_infinitetap.sql'), arq('../migrations/0045_whats_aviso_pedido.sql'), arq('../migrations/0046_fornecedor_confianca.sql'), arq('../migrations/0047_atividades.sql'), arq('../migrations/0048_cardapio_fichas.sql'), arq('../migrations/0049_pedidos_telas.sql'), arq('../migrations/0050_tarefa_foto_opcional.sql'), arq('../migrations/0051_categoria_setor.sql'), arq('../migrations/0052_previsao_ajuste.sql'), arq('../migrations/0053_embalagem_canal.sql'), arq('../migrations/0054_salao_mesas.sql'), arq('../migrations/0055_salao_garcom.sql'), arq('../migrations/0056_campeonato_chamada.sql'), arq('../migrations/0057_salao_mapa.sql'), arq('../migrations/0058_feriados_jogos.sql'), arq('../migrations/0059_quem_preparou.sql'), arq('../migrations/0060_sugestao_aplicada.sql'), arq('../migrations/0061_insumo_cadastro.sql'), arq('../seed/seed.sql')]),
  ASSETS: { fetch: () => new Response('estatico') },
  CODIGO_PRIMEIRO_ACESSO: 'codigo-teste',
  EMAIL_REMETENTE: 'Mukifo <nao-responda@mukifo.test>',
  BREVO_API_KEY: 'chave-brevo-teste',
};
const MSG_NEUTRA = 'Se esse e-mail estiver cadastrado, enviamos um código.';

const chamar = async (caminho, corpo, token, metodo, e = env, ip) => {
  const headers = { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(ip ? { 'cf-connecting-ip': ip } : {}) };
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers,
  }), e);
  return { status: r.status, corpo: await r.json() };
};

// Registro das chamadas aos provedores de e-mail (nenhuma vai para a internet).
// modoGoogle: 'ok' ou 'invalid_grant' (conexão do Gmail quebrada).
let envios, fetchOriginal, modoGoogle;
const jwtFalso = (corpo) => `cabecalho.${Buffer.from(JSON.stringify(corpo)).toString('base64url')}.assinatura`;
const json = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
beforeEach(async () => {
  await env.DB.prepare('DELETE FROM tentativa').run();   // contador de pedidos por hora começa zerado em cada teste
  envios = [];
  modoGoogle = 'ok';
  fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (url, op) => {
    const u = String(url);
    let corpo = op?.body;
    try { corpo = typeof corpo === 'string' ? JSON.parse(corpo) : Object.fromEntries(corpo); } catch { /* corpo de outro tipo */ }
    envios.push({ url: u, corpo, cabecalhos: op?.headers });
    if (u.startsWith('https://oauth2.googleapis.com/token')) {
      if (modoGoogle === 'invalid_grant') return json({ error: 'invalid_grant' }, 400);
      if (corpo.grant_type === 'authorization_code') return json({ refresh_token: 'rt-teste', id_token: jwtFalso({ email: 'bar@gmail.com' }) });
      return json({ access_token: 'at-teste', expires_in: 3600 });
    }
    if (u.startsWith('https://gmail.googleapis.com/')) return json({ id: 'm1' });
    return new Response('{}', { status: 201 });
  };
});
afterEach(() => { globalThis.fetch = fetchOriginal; });

const codigoDoUltimoEnvio = () => {
  const ultimo = envios.at(-1);
  const texto = ultimo.corpo.textContent ?? ultimo.corpo.text;
  return texto.match(/é: (\d{6})/)[1];
};
const pedir = (email, ip = '192.0.2.1') => chamar('/api/auth/esqueci', { email }, null, null, env, ip);
const redefinir = (corpo) => chamar('/api/auth/redefinir', corpo);

let tokenAna, idBia;

test('primeiro acesso e cadastro: o Dono põe o e-mail dele e cria a Bia com e-mail', async () => {
  tokenAna = (await chamar('/api/auth/primeiro-acesso', { nome: 'Ana', senha: 'senha-da-ana', codigo: 'codigo-teste', email: 'dono@mukifo.test' })).corpo.token;
  const eu = await chamar('/api/auth/meu-email', { email: 'Ana@Mukifo.test' }, tokenAna, 'PUT');
  assert.equal(eu.status, 200);
  assert.equal(eu.corpo.email, 'ana@mukifo.test');   // guardado em minúsculas
  const bia = await chamar('/api/usuarios', { nome: 'Bia', email: 'bia@mukifo.test', senha: 'senha-da-bia', cargo: 'gerente', email: 'bia@x.com' }, tokenAna);
  assert.equal(bia.status, 200);
  const lista = (await chamar('/api/usuarios', null, tokenAna)).corpo;
  idBia = lista.find((u) => u.nome === 'Bia').id;
  assert.equal(lista.find((u) => u.nome === 'Bia').email, 'bia@x.com');
});

test('e-mail que não existe: resposta neutra e nada é enviado', async () => {
  const r = await pedir('ninguem@x.com');
  assert.equal(r.status, 200);
  assert.equal(r.corpo.mensagem, MSG_NEUTRA);
  assert.equal(envios.length, 0);
});

test('e-mail de um login: manda 1 mensagem pelo Brevo, com o código de 6 dígitos', async () => {
  const r = await pedir('bia@x.com', '192.0.2.2');
  assert.equal(r.status, 200);
  assert.equal(r.corpo.mensagem, MSG_NEUTRA);
  assert.equal(envios.length, 1);
  assert.equal(envios[0].url, 'https://api.brevo.com/v3/smtp/email');   // Brevo tem prioridade sobre Resend
  assert.equal(envios[0].cabecalhos['api-key'], 'chave-brevo-teste');
  assert.deepEqual(envios[0].corpo.to, [{ email: 'bia@x.com' }]);
  assert.equal(envios[0].corpo.sender.email, 'nao-responda@mukifo.test');
  assert.equal(envios[0].corpo.subject, 'Código para trocar sua senha do Mukifo');
  assert.match(envios[0].corpo.textContent, /10 minutos/);
  assert.match(envios[0].corpo.textContent, /se não foi você, ignore/i);
  assert.match(envios[0].corpo.htmlContent, /\d{6}/);
  assert.match(codigoDoUltimoEnvio(), /^\d{6}$/);
});

test('código errado conta tentativa; na quinta errada o código morre (mesmo o certo é recusado)', async () => {
  await pedir('bia@x.com', '192.0.2.4');
  const certo = codigoDoUltimoEnvio();
  const errado = certo === '000000' ? '111111' : '000000';
  const fraca = await redefinir({ email: 'bia@x.com', codigo: certo, senha: '123456' });
  assert.equal(fraca.status, 400);
  assert.match(fraca.corpo.erro, /não use 123456|mais difícil/);
  for (let i = 0; i < 4; i++) assert.equal((await redefinir({ email: 'bia@x.com', codigo: errado, senha: 'senha-nova-bia' })).status, 400);
  const quinta = await redefinir({ email: 'bia@x.com', codigo: errado, senha: 'senha-nova-bia' });
  assert.equal(quinta.status, 400);
  assert.match(quinta.corpo.erro, /muitas vezes/);
  const depois = await redefinir({ email: 'bia@x.com', codigo: certo, senha: 'senha-nova-bia' });
  assert.equal(depois.status, 400);
});

test('código vencido é recusado', async () => {
  const env2 = { ...env, BREVO_API_KEY: 'k' };
  await chamar('/api/auth/esqueci', { email: 'bia@x.com' }, null, null, env2, '192.0.2.5');
  const codigo = codigoDoUltimoEnvio();
  await env.DB.prepare(`UPDATE codigo_senha SET expira_em = datetime('now', '-1 minute') WHERE usado = 0`).run();
  const r = await redefinir({ email: 'bia@x.com', codigo, senha: 'senha-nova-bia' });
  assert.equal(r.status, 400);
});

test('código certo troca a senha, tira o "trocar senha", entra e não aceita o mesmo código de novo', async () => {
  const env2 = { ...env, BREVO_API_KEY: 'k' };
  await chamar('/api/auth/esqueci', { email: 'bia@x.com' }, null, null, env2, '192.0.2.6');
  const codigo = codigoDoUltimoEnvio();
  const r = await redefinir({ email: 'BIA@x.com', codigo, senha: 'senha-nova-bia' });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.usuario.nome, 'Bia');
  assert.equal(r.corpo.trocarSenha, false);
  assert.ok(r.corpo.token);
  const eu = await chamar('/api/auth/eu', null, r.corpo.token);
  assert.equal(eu.status, 200);
  assert.equal(eu.corpo.trocarSenha, false);
  const entrou = await chamar('/api/auth/entrar', { nome: 'Bia', senha: 'senha-nova-bia' });
  assert.equal(entrou.status, 200);
  assert.equal(entrou.corpo.trocarSenha, false);
  const de_novo = await redefinir({ email: 'bia@x.com', codigo, senha: 'outra-senha-bia' });
  assert.equal(de_novo.status, 400);
});

test('limite: 3 envios por e-mail por hora (o 4º responde igual, mas não envia)', async () => {
  await chamar('/api/usuarios', { nome: 'Caio', email: 'caio@mukifo.test', senha: 'senha-do-caio', cargo: 'atendente', email: 'caio@x.com' }, tokenAna);
  envios.length = 0;   // o link de confirmação de quem foi criado não conta aqui
  const env2 = { ...env, BREVO_API_KEY: 'k' };
  for (let i = 0; i < 3; i++) await chamar('/api/auth/esqueci', { email: 'caio@x.com' }, null, null, env2, `198.51.100.${i + 1}`);
  assert.equal(envios.length, 3);
  const quarto = await chamar('/api/auth/esqueci', { email: 'caio@x.com' }, null, null, env2, '198.51.100.9');
  assert.equal(quarto.status, 200);
  assert.equal(quarto.corpo.mensagem, MSG_NEUTRA);
  assert.equal(envios.length, 3);
});

test('limite: 10 pedidos por IP por hora', async () => {
  const env2 = { ...env, BREVO_API_KEY: 'k' };
  for (let i = 0; i < 10; i++) assert.equal((await chamar('/api/auth/esqueci', { email: `nao${i}@x.com` }, null, null, env2, '203.0.113.7')).status, 200);
  const r = await chamar('/api/auth/esqueci', { email: 'mais@x.com' }, null, null, env2, '203.0.113.7');
  assert.equal(r.status, 429);
});

test('sem provedor de e-mail configurado: 503 com o aviso', async () => {
  const semMail = { ...env, EMAIL_REMETENTE: undefined, BREVO_API_KEY: undefined, RESEND_API_KEY: undefined };
  const r = await chamar('/api/auth/esqueci', { email: 'bia@x.com' }, null, null, semMail, '192.0.2.8');
  assert.equal(r.status, 503);
  assert.equal(r.corpo.erro, 'O envio de e-mail ainda não foi configurado. Peça ao dono.');
  assert.equal(envios.length, 0);
});

test('Resend continua funcionando quando é o único provedor', async () => {
  const soResend = { ...env, BREVO_API_KEY: undefined, RESEND_API_KEY: 'chave-resend-teste' };
  await chamar('/api/auth/esqueci', { email: 'bia@x.com' }, null, null, soResend, '192.0.2.9');
  assert.equal(envios.length, 1);
  assert.equal(envios[0].url, 'https://api.resend.com/emails');
  assert.equal(envios[0].corpo.from, 'Mukifo <nao-responda@mukifo.test>');
  assert.deepEqual(envios[0].corpo.to, ['bia@x.com']);
});

test('o Dono cadastra e-mail com validação e sem repetir', async () => {
  const ruim = await chamar('/api/usuarios/' + idBia, { email: 'sem-arroba' }, tokenAna, 'PUT');
  assert.equal(ruim.status, 400);
  const repetido = await chamar('/api/usuarios/' + idBia, { email: 'ANA@mukifo.test' }, tokenAna, 'PUT');
  assert.equal(repetido.status, 409);
  const ok = await chamar('/api/usuarios/' + idBia, { email: 'bia.nova@x.com' }, tokenAna, 'PUT');
  assert.equal(ok.status, 200);
  const criar = await chamar('/api/usuarios', { nome: 'Dani', email: 'dani@mukifo.test', senha: 'senha-da-dani', cargo: 'atendente', email: 'bia.nova@x.com' }, tokenAna);
  assert.equal(criar.status, 409);
  const semMail = await chamar('/api/usuarios', { nome: 'Edu', email: 'edu@mukifo.test', senha: 'senha-do-edu', cargo: 'atendente' }, tokenAna);
  assert.equal(semMail.status, 200);
});

test('gerente não mexe no e-mail de ninguém', async () => {
  const bia = await chamar('/api/auth/entrar', { nome: 'Bia', senha: 'senha-nova-bia' });
  const r = await chamar('/api/usuarios/' + idBia, { email: 'x@y.com' }, bia.corpo.token, 'PUT');
  assert.equal(r.status, 403);
});

test('remetente aceita "Nome <email>" e só "email"', async () => {
  assert.deepEqual(remetente('Mukifo <a@b.com>'), { nome: 'Mukifo', email: 'a@b.com' });
  assert.deepEqual(remetente('a@b.com'), { nome: 'Mukifo', email: 'a@b.com' });
  assert.equal(await provedorEmail({ EMAIL_REMETENTE: 'a@b.com', BREVO_API_KEY: 'x', RESEND_API_KEY: 'y' }, null), 'brevo');
  assert.equal(await provedorEmail({ EMAIL_REMETENTE: 'a@b.com', RESEND_API_KEY: 'y' }, null), 'resend');
  assert.equal(await provedorEmail({ BREVO_API_KEY: 'x' }, null), null);
});

// ---- Gmail do bar (Google OAuth) ----
const gEnv = { ...env, GMAIL_CLIENT_ID: 'cid-teste', GMAIL_CLIENT_SECRET: 'segredo-teste' };
const bruto = (caminho, token, metodo = 'GET') => worker.fetch(new Request('https://mukifo.test' + caminho, {
  method: metodo, headers: token ? { authorization: `Bearer ${token}` } : {},
}), gEnv);
const decodificarRaw = (raw) => {
  const msg = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  const cabeca = (nome) => msg.match(new RegExp(`^${nome}: (.*)$`, 'm'))?.[1];
  const assunto = cabeca('Subject').match(/=\?UTF-8\?B\?(.*?)\?=/);
  const partes = [...msg.matchAll(/Content-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n(?=--|$)/g)]
    .map((x) => Buffer.from(x[1].replace(/\r\n/g, ''), 'base64').toString('utf8'));
  return { de: cabeca('From'), para: cabeca('To'), assunto: Buffer.from(assunto[1], 'base64').toString('utf8'), partes, msg };
};

test('Gmail: o Dono liga a conta; a conexão aparece no estado', async () => {
  const ana = tokenAna;
  const r = await bruto('/api/email/google/conectar', ana);
  assert.equal(r.status, 302);
  const destino = new URL(r.headers.get('location'));
  assert.equal(destino.origin + destino.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(destino.searchParams.get('access_type'), 'offline');
  assert.equal(destino.searchParams.get('prompt'), 'consent');
  assert.equal(destino.searchParams.get('scope'), 'https://www.googleapis.com/auth/gmail.send openid email');
  assert.equal(destino.searchParams.get('redirect_uri'), 'https://mukifo.test/api/email/google/retorno');
  const state = destino.searchParams.get('state');
  const volta = await bruto(`/api/email/google/retorno?code=codigo-google&state=${state}`, null);
  assert.equal(volta.status, 302);
  assert.match(volta.headers.get('location'), /gmail=ok#conta$/);
  const estado = await worker.fetch(new Request('https://mukifo.test/api/email/estado', { headers: { authorization: `Bearer ${ana}` } }), gEnv);
  const j = await estado.json();
  assert.equal(j.provedor, 'gmail');
  assert.equal(j.gmail_email, 'bar@gmail.com');
  assert.equal(j.gmail_conectado, true);
});

test('Gmail é o primeiro: o e-mail sai pela conta do bar, com To, Assunto em UTF-8 e o código', async () => {
  const r = await worker.fetch(new Request('https://mukifo.test/api/auth/esqueci', {
    method: 'POST', body: JSON.stringify({ email: 'bia.nova@x.com' }),
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.41' },
  }), gEnv);
  assert.equal(r.status, 200);
  const token = envios.find((e) => e.url.startsWith('https://oauth2.googleapis.com/token'));
  assert.equal(token.corpo.grant_type, 'refresh_token');
  const envio = envios.find((e) => e.url === 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
  assert.equal(envio.cabecalhos.authorization, 'Bearer at-teste');
  const m = decodificarRaw(envio.corpo.raw);
  assert.equal(m.de, 'Mukifo <bar@gmail.com>');
  assert.equal(m.para, 'bia.nova@x.com');
  assert.equal(m.assunto, 'Código para trocar sua senha do Mukifo');
  assert.match(m.partes.join('\n'), /é: \d{6}/);
});

test('Gmail com a conexão quebrada (invalid_grant): usa o Brevo e marca para reconectar', async () => {
  limparAcessoGmail();
  modoGoogle = 'invalid_grant';
  await worker.fetch(new Request('https://mukifo.test/api/auth/esqueci', {
    method: 'POST', body: JSON.stringify({ email: 'bia.nova@x.com' }),
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '192.0.2.42' },
  }), gEnv);
  assert.ok(envios.some((e) => e.url === 'https://api.brevo.com/v3/smtp/email'));
  assert.ok(!envios.some((e) => e.url.startsWith('https://gmail.googleapis.com/')));
  const j = await (await worker.fetch(new Request('https://mukifo.test/api/email/estado', { headers: { authorization: `Bearer ${tokenAna}` } }), gEnv)).json();
  assert.equal(j.gmail_quebrado, true);
  assert.equal(j.provedor, 'brevo');
  modoGoogle = 'ok';
});

test('Gmail: só o Dono liga a conta (gerente recebe 403)', async () => {
  const bia = (await chamar('/api/auth/entrar', { nome: 'Bia', senha: 'senha-nova-bia' })).corpo.token;
  const r = await bruto('/api/email/google/conectar', bia);
  assert.equal(r.status, 403);
});

test('Gmail: state que não confere é recusado e nada é trocado', async () => {
  const r = await bruto('/api/email/google/conectar', tokenAna);
  const state = new URL(r.headers.get('location')).searchParams.get('state');
  envios = [];
  const volta = await bruto('/api/email/google/retorno?code=x&state=' + state + 'errado', null);
  assert.match(volta.headers.get('location'), /gmail=estado/);
  assert.equal(envios.length, 0);
});

test('Gmail: e-mail de teste vai para o próprio Dono', async () => {
  // a conexão foi quebrada no teste anterior: o Dono liga de novo
  const state = new URL((await bruto('/api/email/google/conectar', tokenAna)).headers.get('location')).searchParams.get('state');
  await bruto(`/api/email/google/retorno?code=codigo-google&state=${state}`, null);
  const r = await worker.fetch(new Request('https://mukifo.test/api/email/teste', { method: 'POST', headers: { authorization: `Bearer ${tokenAna}` } }), gEnv);
  assert.equal(r.status, 200);
  const envio = envios.find((e) => e.url === 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
  assert.equal(decodificarRaw(envio.corpo.raw).para, 'ana@mukifo.test');
});
