// Login do Mukifo: primeiro acesso cria o superadmin; ele pode trocar a senha e passar o cargo.
import { json } from './api.js';
import { modulosDe, MODULOS, IDS, PADRAO_GERENTE, PADRAO_ATENDENTE, papelDe, NOME_CARGO, CHAVE_DESLIGADOS, lerDesligados } from './dominio/modulos.js';
import { enviarEmail, provedorEmail } from './email.js';
import { enviarConfirmacao, reenviarConfirmacao, confirmarPeloGoogle } from './confirmar_email.js';
import { verificarGoogle, certificadosGoogle, clienteGoogle } from './google.js';

const erro = (msg, status = 400) => json({ erro: msg }, status);
const DIAS_SESSAO = 14;
// Cookie das páginas da equipe (gestão, compras...). A API não aceita o cookie: só o Bearer.
export const COOKIE = 'mk_equipe';
export function lerCookie(request, nome) {
  for (const parte of (request.headers.get('cookie') ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0 && parte.slice(0, i).trim() === nome) return parte.slice(i + 1).trim();
  }
  return null;
}
export function comCookie(resp, token, dias) {
  resp.headers.append('set-cookie', `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${dias * 86400}`);
  return resp;
}
const CARGOS = ['gerente', 'atendente'];   // cargo de quem não é o Dono (o Dono é o superadmin)
// Senhas fracas demais: não são aceitas na troca (comparadas em minúsculas).
export const FRACAS = ['123456', '1234567', '12345678', '123456789', '000000', '111111', '654321', 'mukifo', 'senha', 'senha123', 'abcdef'];
const MSG_FRACA = 'Escolha uma senha mais difícil (não use 123456).';
// Com a senha pendente, só estas rotas funcionam.
const ROTAS_COM_SENHA_PENDENTE = ['/api/auth/eu', '/api/auth/trocar-senha', '/api/auth/sair'];
// Sem e-mail cadastrado a API recusa tudo, menos estas rotas (para a pessoa cadastrar o e-mail e sair).
export const ROTAS_SEM_EMAIL = ['/api/auth/eu', '/api/auth/meu-email', '/api/auth/sair', '/api/auth/trocar-senha', '/api/auth/cookie', '/api/venda/tap/retorno'];
// Login de demonstração: um botão que entra sem senha, só para ver as telas, e só de leitura.
// Vem desligado; para ligar, crie LOGIN_DEMO = sim na Cloudflare.
export const NOME_DEMO = 'Demonstração';
const MODULOS_DEMO = ['venda', 'producao', 'estoque', 'recomendado', 'produtos', 'combos', 'niveis', 'fotos', 'desempenho', 'campeonato'];
const demoLigado = (env) => String(env.LOGIN_DEMO ?? '').toLowerCase() === 'sim';
const enc = new TextEncoder();

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const aleatorio = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

export async function hashSenha(senha, sal) {
  const chave = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(sal), iterations: 100000 }, chave, 256);
  return hex(bits);
}
export const hashToken = async (t) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));

export function igual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// Limite de tentativas: senha errada demais bloqueia a chave por 15 minutos (tabela tentativa).
const MSG_BLOQUEADO = 'Muitas tentativas. Espere 15 minutos e tente de novo.';
export async function bloqueado(db, chave) {
  return !!(await db.prepare(`SELECT 1 AS x FROM tentativa WHERE chave = ? AND bloqueado_ate > datetime('now')`).bind(chave).first());
}
export async function falhou(db, chave, max) {
  // as duas gravações vão num lote (uma ida ao banco, na mesma ordem e na mesma transação)
  await db.batch([
    db.prepare(`INSERT INTO tentativa (chave, falhas) VALUES (?, 1) ON CONFLICT(chave) DO UPDATE SET falhas = falhas + 1`).bind(chave),
    db.prepare(`UPDATE tentativa SET bloqueado_ate = datetime('now', '+15 minutes'), falhas = 0 WHERE chave = ? AND falhas >= ?`).bind(chave, max)]);
}
export async function limpar(db, chave) {
  await db.prepare('DELETE FROM tentativa WHERE chave = ?').bind(chave).run();
}

/** Token novo e o comando que grava a sessão (sem executar: quem chama pode juntar a outros comandos num lote). */
async function preparoSessao(db, usuarioId, dias = DIAS_SESSAO) {
  const token = aleatorio(32);
  const stmt = db.prepare(`INSERT INTO sessao (token_hash, usuario_id, expira_em) VALUES (?, ?, datetime('now', ?))`)
    .bind(await hashToken(token), usuarioId, `+${dias} days`);
  return { token, stmt };
}
async function novaSessao(db, usuarioId, dias = DIAS_SESSAO) {
  const { token, stmt } = await preparoSessao(db, usuarioId, dias);
  await stmt.run();
  return token;
}

/** Quem está logado? Aceita o token de sessão ou, como chave de emergência, o ADMIN_TOKEN. */
async function buscarUsuario(request, env) {
  const h = request.headers.get('authorization') ?? '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token) return null;
  return usuarioDoToken(token, env, request.method, new URL(request.url).pathname);
}

// Cada requisição consulta o login só uma vez (cada consulta ao banco leva ~120 ms).
const memoUsuario = new WeakMap();
export function usuarioLogado(request, env) {
  if (!memoUsuario.has(request)) memoUsuario.set(request, buscarUsuario(request, env));
  return memoUsuario.get(request);
}

/** Quem é o dono de um token de sessão (ou da chave de emergência)? Usado pela API (Bearer) e pelo cookie das páginas. */
export async function usuarioDoToken(token, env, metodo = 'GET', caminhoAtual = '') {
  if (env.ADMIN_TOKEN && igual(token, env.ADMIN_TOKEN)) {
    const desligados = await desligadosDo(env.DB);
    return { id: null, nome: 'chave-de-emergência', papel: 'superadmin', modulos: modulosDe({ papel: 'superadmin' }, desligados), desligados };
  }
  if (!env.DB) return null;
  // Os módulos desligados pelo Dono vêm na mesma consulta do login (uma ida ao banco só).
  const u = await env.DB.prepare(
    `SELECT u.id, u.nome, u.papel, u.cargo, u.trocar_senha, u.modulos, u.email, u.email_confirmado_em,
            (SELECT valor FROM configuracao WHERE chave = '${CHAVE_DESLIGADOS}') AS desligados
     FROM sessao s JOIN usuario u ON u.id = s.usuario_id
     WHERE s.token_hash = ? AND s.expira_em > datetime('now') AND u.ativo = 1`).bind(await hashToken(token)).first();
  if (!u) return null;
  // Quem ainda tem a senha de fábrica (ou a senha dada pelo Dono) só pode ver quem é, trocar a senha e sair.
  if (u.trocar_senha === 1 && !ROTAS_COM_SENHA_PENDENTE.includes(caminhoAtual)) return null;
  // Se o login de demonstração for desligado, as sessões dele param de valer na hora.
  if (u.nome === NOME_DEMO) {
    if (!demoLigado(env)) return null;
    // A demonstração só olha: qualquer pedido que escreve (exceto sair) é recusado.
    if (metodo !== 'GET' && metodo !== 'HEAD' && caminhoAtual !== '/api/auth/sair') return null;
    const desligados = lerDesligados(u.desligados);
    return { id: u.id, nome: u.nome, papel: u.papel, modulos: MODULOS_DEMO.filter((m) => !desligados.includes(m)), desligados, demo: true };
  }
  const papel = papelDe(u);
  const desligados = lerDesligados(u.desligados);
  return { id: u.id, nome: u.nome, papel, cargo: NOME_CARGO[papel], modulos: modulosDe(u, desligados), desligados, trocarSenha: !!u.trocar_senha, email: u.email ?? null, faltaEmail: !u.email, emailConfirmado: !!u.email_confirmado_em };
}

/** Lê os módulos desligados pelo Dono (uma consulta). Sem banco ou sem valor: nada desligado. */
export async function desligadosDo(db) {
  if (!db) return [];
  const r = await db.prepare('SELECT valor FROM configuracao WHERE chave = ?').bind(CHAVE_DESLIGADOS).first();
  return lerDesligados(r?.valor);
}

// ---- e-mail da equipe e "Esqueci a senha" pelo código de 6 dígitos ----
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const MSG_EMAIL_USO = 'Esse e-mail já está em uso por outro login.';
const MSG_ESQUECI = 'Se esse e-mail estiver cadastrado, enviamos um código.';
const CODIGO_MIN = 10, CODIGO_TENTATIVAS = 5, ENVIOS_POR_EMAIL = 3, ENVIOS_POR_IP = 10;

/** Confere o e-mail digitado. Vazio = sem e-mail (valor null). */
export function emailValido(v) {
  const s = String(v ?? '').trim();
  if (!s) return { valor: null };
  if (s.length > 190 || !EMAIL_RE.test(s)) return { erro: 'E-mail inválido. Confira se digitou certo (ex.: nome@gmail.com).' };
  return { valor: s.toLowerCase() };
}
async function emailEmUso(db, email, idIgnorado) {
  return !!(await db.prepare('SELECT 1 AS x FROM usuario WHERE lower(email) = ? AND id <> ?').bind(email, idIgnorado).first());
}
// Contador por hora na tabela tentativa (chave com a hora): conta cada pedido, exista a conta ou não.
async function contarPedido(db, chave) {
  await db.prepare('INSERT INTO tentativa (chave, falhas) VALUES (?, 1) ON CONFLICT(chave) DO UPDATE SET falhas = falhas + 1').bind(chave).run();
  return (await db.prepare('SELECT falhas FROM tentativa WHERE chave = ?').bind(chave).first())?.falhas ?? 0;
}
const codigoSeis = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
const hashCodigoEmail = (codigo, id) => hashToken(`recuperar-email|${id}|${codigo}`);
const htmlCodigo = (codigo) => `<div style="font-family:system-ui,sans-serif;font-size:18px;color:#222">
  <p>Olá! Seu código para trocar a senha do Mukifo é:</p>
  <p style="font-size:40px;font-weight:700;letter-spacing:.2em">${codigo}</p>
  <p>Ele vale por ${CODIGO_MIN} minutos. Digite na tela “Esqueci a senha”.</p>
  <p>Se não foi você, ignore este e-mail. Ninguém troca sua senha sem esse código.</p></div>`;

async function esqueciEmail(request, env, corpo) {
  const db = env.DB;
  if (!(await provedorEmail(env, db))) return erro('O envio de e-mail ainda não foi configurado. Peça ao dono.', 503);
  const hora = new Date().toISOString().slice(0, 13);
  const ip = request.headers.get('cf-connecting-ip') ?? 'sem-ip';
  if ((await contarPedido(db, `esqueci-ip|${ip}|${hora}`)) > ENVIOS_POR_IP) return erro('Muitos pedidos seguidos. Espere 1 hora e tente de novo.', 429);
  const neutra = json({ ok: true, mensagem: MSG_ESQUECI });   // mesma resposta exista a conta ou não
  const email = String(corpo.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return neutra;
  if ((await contarPedido(db, `esqueci-mail|${email}|${hora}`)) > ENVIOS_POR_EMAIL) return neutra;
  const u = await db.prepare('SELECT id, nome, email FROM usuario WHERE lower(email) = ? AND ativo = 1 AND nome <> ?').bind(email, NOME_DEMO).first();
  if (!u) return neutra;
  await db.prepare('UPDATE codigo_senha SET usado = 1 WHERE usuario_id = ? AND usado = 0').bind(u.id).run();   // o código anterior deixa de valer
  const codigo = codigoSeis();
  await db.prepare(`INSERT INTO codigo_senha (usuario_id, codigo_hash, expira_em) VALUES (?, ?, datetime('now', '+${CODIGO_MIN} minutes'))`)
    .bind(u.id, await hashCodigoEmail(codigo, u.id)).run();
  const texto = `Seu código para trocar a senha do Mukifo é: ${codigo}\n\nEle vale por ${CODIGO_MIN} minutos.\n\nSe não foi você, ignore este e-mail.`;
  await enviarEmail(env, { db, para: u.email, assunto: 'Código para trocar sua senha do Mukifo', texto, html: htmlCodigo(codigo) });
  return neutra;
}

async function redefinirEmail(request, env, corpo) {
  const db = env.DB;
  const email = String(corpo.email ?? '').trim().toLowerCase();
  const senha = corpo.senha;
  const e = validarNovaSenha(senha); if (e) return erro(e);
  if (FRACAS.includes(String(senha).toLowerCase())) return erro(MSG_FRACA);
  const falha = erro('Código inválido ou vencido. Peça um novo código.', 400);
  const u = await db.prepare('SELECT id, nome, papel, cargo FROM usuario WHERE lower(email) = ? AND ativo = 1 AND nome <> ?').bind(email, NOME_DEMO).first();
  if (!u) return falha;
  const c = await db.prepare(`SELECT rowid AS rid, codigo_hash, tentativas FROM codigo_senha
     WHERE usuario_id = ? AND usado = 0 AND expira_em > datetime('now') ORDER BY rowid DESC LIMIT 1`).bind(u.id).first();
  if (!c || c.tentativas >= CODIGO_TENTATIVAS) return falha;
  if (!igual(await hashCodigoEmail(String(corpo.codigo ?? '').replace(/\D/g, ''), u.id), c.codigo_hash)) {
    await db.prepare('UPDATE codigo_senha SET tentativas = tentativas + 1 WHERE rowid = ?').bind(c.rid).run();
    return c.tentativas + 1 >= CODIGO_TENTATIVAS ? erro('Código errado muitas vezes. Peça um novo código.', 400) : falha;
  }
  const sal = aleatorio(16);
  await db.batch([
    db.prepare('UPDATE usuario SET senha_hash = ?, senha_sal = ?, trocar_senha = 0 WHERE id = ?').bind(await hashSenha(senha, sal), sal, u.id),
    db.prepare('UPDATE codigo_senha SET usado = 1 WHERE usuario_id = ?').bind(u.id),
    db.prepare('DELETE FROM sessao WHERE usuario_id = ?').bind(u.id),   // quem estava logado com a senha antiga cai
  ]);
  const token = await novaSessao(db, u.id);
  return comCookie(json({ ok: true, token, usuario: { id: u.id, nome: u.nome, papel: papelDe(u) }, trocarSenha: false }), token, DIAS_SESSAO);
}

const validarNovaSenha = (s) => (typeof s === 'string' && s.length >= 6 ? null : 'A senha precisa ter pelo menos 6 caracteres.');

const MSG_GOOGLE_NAO_CADASTRADO = 'Esse e-mail Google não está cadastrado na equipe. Peça ao dono para cadastrar.';

/** Entrar com Google (equipe). O e-mail confirmado pelo Google tem de ser o de um login da equipe. Nunca cria login. */
async function entrarComGoogle(request, env, corpo) {
  const db = env.DB;
  const cid = clienteGoogle(env); if (!cid) return erro('O login com Google ainda não foi ligado.', 503);
  const cIp = 'google:' + (request.headers.get('cf-connecting-ip') ?? 'sem-ip');
  if (await bloqueado(db, cIp)) return erro(MSG_BLOQUEADO, 429);
  const g = await verificarGoogle(corpo.credential, cid, await certificadosGoogle());
  if (!g?.email) { await falhou(db, cIp, 20); return erro('Não consegui confirmar sua conta Google. Tente de novo ou entre com nome e senha.', 401); }
  const u = await db.prepare('SELECT * FROM usuario WHERE lower(email) = ? AND nome <> ?').bind(g.email, NOME_DEMO).first();
  if (!u) { await falhou(db, cIp, 20); return erro(MSG_GOOGLE_NAO_CADASTRADO, 401); }
  if (!u.ativo) return erro('Este login está desativado. Peça ao dono para ativar.', 401);
  // O Google já confirmou quem é: a senha provisória deixa de ser exigida (a pessoa troca a senha quando quiser, em Conta).
  await db.prepare('UPDATE usuario SET trocar_senha = 0 WHERE id = ?').bind(u.id).run();
  // o Google confirmou este e-mail (email_verified): fica confirmado na hora
  await db.prepare("UPDATE usuario SET email_confirmado_em = COALESCE(email_confirmado_em, datetime('now')) WHERE id = ?").bind(u.id).run();
  await db.prepare(`DELETE FROM sessao WHERE usuario_id = ? AND expira_em <= datetime('now')`).bind(u.id).run();
  const token = await novaSessao(db, u.id);
  return comCookie(json({ ok: true, token, usuario: { id: u.id, nome: u.nome, papel: papelDe(u) }, trocarSenha: false }), token, DIAS_SESSAO);
}

export async function rotearAuth(request, env, url) {
  const db = env.DB;
  const m = request.method;
  const p = url.pathname;
  let corpo = {};
  if (m === 'POST' || m === 'PUT') { try { corpo = await request.json(); } catch { corpo = {}; } }

  if (m === 'GET' && p === '/api/auth/estado') {
    const r = await db.prepare('SELECT COUNT(*) AS n FROM usuario').first();
    return json({ primeiroAcesso: r.n === 0, pedeCodigo: r.n === 0, faltaCodigo: r.n === 0 && !env.CODIGO_PRIMEIRO_ACESSO, demo: r.n > 0 && demoLigado(env), googleClientId: clienteGoogle(env) });
  }

  // Entrar como demonstração: sem senha, sessão de 7 dias.
  if (m === 'POST' && p === '/api/auth/demo') {
    if (!demoLigado(env)) return erro('A demonstração está desligada.', 403);
    if (!(await db.prepare('SELECT 1 AS x FROM usuario WHERE papel = ? LIMIT 1').bind('superadmin').first())) return erro('Faça o primeiro acesso antes.', 409);
    await db.prepare(`INSERT OR IGNORE INTO usuario (nome, senha_hash, senha_sal, papel) VALUES (?, ?, ?, 'gerente')`)
      .bind(NOME_DEMO, aleatorio(32), aleatorio(16)).run(); // senha aleatória que ninguém conhece: só entra por este botão
    await db.prepare('UPDATE usuario SET ativo = 1 WHERE nome = ?').bind(NOME_DEMO).run(); // a coluna ativo existe em 0003_usuarios.sql
    const u = await db.prepare('SELECT id FROM usuario WHERE nome = ? AND papel = ?').bind(NOME_DEMO, 'gerente').first();
    if (!u) return erro('Não foi possível criar a demonstração.', 500);
    await db.prepare(`DELETE FROM sessao WHERE usuario_id = ? AND expira_em <= datetime('now')`).bind(u.id).run();
    const token = await novaSessao(db, u.id, 7);
    return comCookie(json({ ok: true, token, usuario: { id: u.id, nome: NOME_DEMO, papel: 'gerente', demo: true } }), token, 7);
  }

  if (m === 'POST' && p === '/api/auth/primeiro-acesso') {
    const nome = String(corpo.nome ?? '').trim();
    if (nome.length < 2) return erro('Digite seu nome.');
    const e = validarNovaSenha(corpo.senha); if (e) return erro(e);
    const em = emailValido(corpo.email); if (em.erro) return erro(em.erro);
    if (!em.valor) return erro('O e-mail é obrigatório.');
    // Sem o código, qualquer um que achasse o site primeiro viraria superadmin.
    if (!env.CODIGO_PRIMEIRO_ACESSO) return erro('Falta criar o código de primeiro acesso na Cloudflare (Settings → Variables and Secrets → CODIGO_PRIMEIRO_ACESSO).', 503);
    const ipCodigo = 'codigo:' + (request.headers.get('cf-connecting-ip') ?? 'sem-ip');
    if (await bloqueado(db, ipCodigo)) return erro(MSG_BLOQUEADO, 429);
    if (!igual(String(corpo.codigo ?? ''), env.CODIGO_PRIMEIRO_ACESSO)) { await falhou(db, ipCodigo, 5); return erro('Código de primeiro acesso inválido.', 403); }
    const sal = aleatorio(16);
    // Atômico: só insere se ainda não existe ninguém. Quem chegar primeiro vira superadmin.
    const r = await db.prepare(
      `INSERT INTO usuario (nome, senha_hash, senha_sal, papel, email)
       SELECT ?, ?, ?, 'superadmin', ? WHERE NOT EXISTS (SELECT 1 FROM usuario) RETURNING id`)
      .bind(nome, await hashSenha(corpo.senha, sal), sal, em.valor).first();
    if (!r) return erro('O sistema já tem um superadmin. Entre com seu nome e senha.', 409);
    await enviarConfirmacao(env, db, { tipo: 'usuario', ref_id: r.id, email: em.valor, nome, origem: url.origin });
    const token = await novaSessao(db, r.id);
    return comCookie(json({ ok: true, token, usuario: { id: r.id, nome, papel: 'superadmin' } }), token, DIAS_SESSAO);
  }

  if (m === 'POST' && p === '/api/auth/entrar') {
    const nomeLogin = String(corpo.nome ?? '').trim();
    const cNome = 'nome:' + nomeLogin.toLowerCase();
    const cIp = 'ip:' + (request.headers.get('cf-connecting-ip') ?? 'sem-ip');
    // bloqueios e busca do usuário são leituras independentes: uma ida ao banco. O bloqueio ainda vem antes de qualquer resposta.
    const [bNome, bIp, u] = await Promise.all([bloqueado(db, cNome), bloqueado(db, cIp),
      db.prepare('SELECT * FROM usuario WHERE nome = ? AND ativo = 1').bind(nomeLogin).first()]);
    if (bNome || bIp) return erro(MSG_BLOQUEADO, 429);
    const hash = await hashSenha(String(corpo.senha ?? ''), u?.senha_sal ?? 'x'); // gasta o mesmo tempo mesmo se o nome não existir
    if (!u || !igual(hash, u.senha_hash)) {
      await Promise.all([falhou(db, cNome, 5), falhou(db, cIp, 20)]);   // chaves diferentes: em paralelo
      return erro('Nome ou senha incorretos.', 401);
    }
    // limpa as tentativas, apaga as sessões vencidas e grava a sessão nova: um lote só
    const { token, stmt } = await preparoSessao(db, u.id);
    await db.batch([
      db.prepare('DELETE FROM tentativa WHERE chave = ?').bind(cNome),   // = limpar(db, cNome)
      db.prepare(`DELETE FROM sessao WHERE usuario_id = ? AND expira_em <= datetime('now')`).bind(u.id),   // apaga as sessões vencidas
      stmt]);
    return comCookie(json({ ok: true, token, usuario: { id: u.id, nome: u.nome, papel: papelDe(u) }, trocarSenha: !!u.trocar_senha }), token, DIAS_SESSAO);
  }

  if (m === 'POST' && p === '/api/auth/google') return entrarComGoogle(request, env, corpo);
  if (m === 'POST' && p === '/api/auth/esqueci') return esqueciEmail(request, env, corpo);
  if (m === 'POST' && p === '/api/auth/redefinir') return redefinirEmail(request, env, corpo);

  // Daqui para baixo precisa estar logado.
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha.', 401);
  const token = (request.headers.get('authorization') ?? '').slice(7).trim();

  if (m === 'GET' && p === '/api/auth/eu') return json({ usuario: eu, trocarSenha: !!eu.trocarSenha });

  if (m === 'POST' && p === '/api/auth/sair') {
    await db.prepare('DELETE FROM sessao WHERE token_hash = ?').bind(await hashToken(token)).run();
    const r = json({ ok: true });
    r.headers.append('set-cookie', `${COOKIE}=; Path=/; Max-Age=0`);   // apaga o cookie da página
    return r;
  }

  // Quem entrou pelo login (Bearer) pede o cookie para abrir as páginas da equipe.
  if (m === 'POST' && p === '/api/auth/cookie') return comCookie(json({ ok: true }), token, DIAS_SESSAO);

  if (m === 'POST' && p === '/api/auth/trocar-senha') {
    if (!eu.id || eu.demo) return erro('Este login não tem senha para trocar.');
    const e = validarNovaSenha(corpo.senhaNova); if (e) return erro(e);
    if (FRACAS.includes(String(corpo.senhaNova).toLowerCase())) return erro(MSG_FRACA);
    const u = await db.prepare('SELECT * FROM usuario WHERE id = ?').bind(eu.id).first();
    if (!igual(await hashSenha(String(corpo.senhaAtual ?? ''), u.senha_sal), u.senha_hash)) return erro('Senha atual incorreta.', 403);
    if (igual(await hashSenha(corpo.senhaNova, u.senha_sal), u.senha_hash)) return erro(MSG_FRACA);   // senha nova igual à atual
    const sal = aleatorio(16);
    await db.batch([
      db.prepare('UPDATE usuario SET senha_hash = ?, senha_sal = ?, trocar_senha = 0 WHERE id = ?').bind(await hashSenha(corpo.senhaNova, sal), sal, eu.id),
      db.prepare('DELETE FROM sessao WHERE usuario_id = ? AND token_hash <> ?').bind(eu.id, await hashToken(token)), // derruba os outros aparelhos
    ]);
    return json({ ok: true });
  }

  // Qualquer pessoa logada põe o próprio e-mail. Não dá para deixar sem e-mail.
  if (m === 'PUT' && p === '/api/auth/meu-email') {
    if (!eu.id || eu.demo) return erro('Este login não tem e-mail para mudar.');
    const r = emailValido(corpo.email); if (r.erro) return erro(r.erro);
    if (!r.valor) return erro('O e-mail é obrigatório.');
    if (await emailEmUso(db, r.valor, eu.id)) return erro(MSG_EMAIL_USO, 409);
    const mudou = r.valor !== (eu.email ?? '');   // e-mail novo: a confirmação começa de novo
    await db.prepare(mudou ? 'UPDATE usuario SET email = ?, email_confirmado_em = NULL WHERE id = ?' : 'UPDATE usuario SET email = ? WHERE id = ?').bind(r.valor, eu.id).run();
    if (mudou) await enviarConfirmacao(env, db, { tipo: 'usuario', ref_id: eu.id, email: r.valor, nome: eu.nome, origem: url.origin });
    return json({ ok: true, email: r.valor });
  }

  // Reenviar o link de confirmação do próprio e-mail (até 3 por hora).
  if (m === 'POST' && p === '/api/auth/email/reenviar') {
    if (!eu.id || eu.demo) return erro('Este login não tem e-mail para confirmar.');
    return reenviarConfirmacao(env, db, { tipo: 'usuario', id: eu.id, nome: eu.nome, email: eu.email, confirmado: eu.emailConfirmado, origem: url.origin });
  }

  // ---- painel de permissões (só o superadmin) ----
  let km;
  // Lista de módulos e quais estão desligados: qualquer pessoa logada lê (as telas precisam saber o que sumiu).
  if (p === '/api/modulos' && m === 'GET') {
    return json({ modulos: MODULOS, desligados: eu.desligados ?? [], padrao_gerente: PADRAO_GERENTE, padrao_atendente: PADRAO_ATENDENTE });
  }
  // Ligar ou desligar módulos para todo mundo: só o Dono. Desligado some e a API recusa; nada é apagado.
  if (p === '/api/modulos' && m === 'PUT') {
    if (eu.papel !== 'superadmin') return erro('Só o Dono pode ligar ou desligar módulos.', 403);
    if (!Array.isArray(corpo.desligados) || corpo.desligados.some((x) => !IDS.includes(x))) return erro('Lista de módulos inválida.');
    const lista = [...new Set(corpo.desligados.map(String))];
    await db.prepare(`INSERT INTO configuracao (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor`)
      .bind(CHAVE_DESLIGADOS, JSON.stringify(lista)).run();
    return json({ ok: true, desligados: lista });
  }
  if (m === 'PUT' && (km = p.match(/^\/api\/usuarios\/(\d+)\/modulos$/))) {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin pode fazer isso.', 403);
    const alvo = await db.prepare('SELECT id, papel, cargo FROM usuario WHERE id = ? AND nome <> ?').bind(Number(km[1]), NOME_DEMO).first();
    if (!alvo) return erro('Pessoa não encontrada.', 404);
    if (alvo.papel === 'superadmin') return erro('O superadmin sempre enxerga tudo.', 409);
    const off = eu.desligados ?? [];
    if (corpo.padrao === true) { await db.prepare('UPDATE usuario SET modulos = NULL WHERE id = ?').bind(alvo.id).run(); return json({ ok: true, modulos: modulosDe({ papel: alvo.papel, cargo: alvo.cargo, modulos: null }, off) }); }
    const lista = Array.isArray(corpo.modulos) ? [...new Set(corpo.modulos.map(String))] : null;
    if (!lista || lista.some((x) => !IDS.includes(x))) return erro('Lista de módulos inválida.');
    await db.prepare('UPDATE usuario SET modulos = ? WHERE id = ?').bind(JSON.stringify(lista), alvo.id).run();
    return json({ ok: true, modulos: lista });
  }

  // ---- só o superadmin ----
  // Reenviar o link de confirmação de uma pessoa (até 3 por hora por conta).
  if (m === 'POST' && (km = p.match(/^\/api\/usuarios\/(\d+)\/reenviar-confirmacao$/))) {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin pode fazer isso.', 403);
    const alvo = await db.prepare('SELECT id, nome, email, email_confirmado_em FROM usuario WHERE id = ? AND nome <> ?').bind(Number(km[1]), NOME_DEMO).first();
    if (!alvo) return erro('Pessoa não encontrada.', 404);
    return reenviarConfirmacao(env, db, { tipo: 'usuario', id: alvo.id, nome: alvo.nome, email: alvo.email, confirmado: !!alvo.email_confirmado_em, origem: url.origin });
  }
  // Editar um login (ativar/desativar, cargo, senha nova). Gerente que tenta: 403.
  if (m === 'PUT' && (km = p.match(/^\/api\/usuarios\/(\d+)$/))) {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin pode fazer isso.', 403);
    const alvo = await db.prepare('SELECT id, nome, papel, email FROM usuario WHERE id = ?').bind(Number(km[1])).first();
    if (!alvo) return erro('Pessoa não encontrada.', 404);
    if (alvo.papel === 'superadmin' || alvo.nome === NOME_DEMO) return erro('Este login não pode ser alterado aqui.', 409);
    if (corpo.cargo !== undefined && !CARGOS.includes(corpo.cargo)) return erro('Cargo inválido.');
    if (corpo.senha !== undefined) { const e = validarNovaSenha(corpo.senha); if (e) return erro(e); }
    const campos = [], valores = [];
    let novoEmail = null;
    if (corpo.email !== undefined) {
      const r = emailValido(corpo.email); if (r.erro) return erro(r.erro);
      if (!r.valor) return erro('O e-mail é obrigatório.');
      if (await emailEmUso(db, r.valor, alvo.id)) return erro(MSG_EMAIL_USO, 409);
      campos.push('email = ?'); valores.push(r.valor);
      if (r.valor !== (alvo.email ?? '')) { campos.push('email_confirmado_em = NULL'); novoEmail = r.valor; }   // e-mail novo: confirmar de novo
    }
    if (typeof corpo.ativo === 'boolean') { campos.push('ativo = ?'); valores.push(corpo.ativo ? 1 : 0); }
    if (corpo.cargo !== undefined) { campos.push('cargo = ?'); valores.push(corpo.cargo === 'atendente' ? 'atendente' : null); }
    let sal = null;
    if (corpo.senha !== undefined) { sal = aleatorio(16); campos.push('senha_hash = ?', 'senha_sal = ?', 'trocar_senha = 1'); valores.push(await hashSenha(corpo.senha, sal), sal); }
    if (!campos.length) return erro('Nada para mudar.');
    const stmts = [db.prepare(`UPDATE usuario SET ${campos.join(', ')} WHERE id = ?`).bind(...valores, alvo.id)];
    // Desativou ou trocou a senha: derruba as sessões dele na hora.
    if (corpo.ativo === false || sal) stmts.push(db.prepare('DELETE FROM sessao WHERE usuario_id = ?').bind(alvo.id));
    await db.batch(stmts);
    if (novoEmail) await enviarConfirmacao(env, db, { tipo: 'usuario', ref_id: alvo.id, email: novoEmail, nome: alvo.nome, origem: url.origin });
    return json({ ok: true });
  }

  if (p === '/api/usuarios' || p === '/api/auth/passar-cargo') {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin pode fazer isso.', 403);

    if (m === 'GET' && p === '/api/usuarios') {
      const { results } = await db.prepare('SELECT id, nome, papel, cargo, ativo, criado_em, modulos, email, email_confirmado_em FROM usuario WHERE nome <> ? ORDER BY id').bind(NOME_DEMO).all();
      // Sem os desligados de propósito: o painel mostra o que foi salvo para a pessoa, senão salvar a tela apagaria a escolha.
      return json(results.map((u) => ({ id: u.id, nome: u.nome, papel: papelDe(u), ativo: u.ativo, criado_em: u.criado_em, modulos: modulosDe(u), personalizado: u.modulos != null, email: u.email ?? null, emailConfirmado: !!u.email_confirmado_em })));
    }
    if (m === 'POST' && p === '/api/usuarios') {
      const nome = String(corpo.nome ?? '').trim();
      if (nome.length < 2) return erro('Digite o nome.');
      if (nome.toLowerCase() === NOME_DEMO.toLowerCase()) return erro('Esse nome é reservado para o login de demonstração.');
      const e = validarNovaSenha(corpo.senha); if (e) return erro(e);
      const cargo = corpo.cargo === undefined ? 'gerente' : corpo.cargo;
      if (!CARGOS.includes(cargo)) return erro('Cargo inválido.');
      const em = emailValido(corpo.email); if (em.erro) return erro(em.erro);
      if (!em.valor) return erro('O e-mail é obrigatório.');
      if (await emailEmUso(db, em.valor, -1)) return erro(MSG_EMAIL_USO, 409);
      const sal = aleatorio(16);
      let novo;
      try {
        novo = await db.prepare(`INSERT INTO usuario (nome, senha_hash, senha_sal, papel, cargo, trocar_senha, email) VALUES (?, ?, ?, 'gerente', ?, 1, ?) RETURNING id`)
          .bind(nome, await hashSenha(corpo.senha, sal), sal, cargo === 'atendente' ? 'atendente' : null, em.valor).first();
      } catch { return erro('Já existe alguém com esse nome.', 409); }
      await enviarConfirmacao(env, db, { tipo: 'usuario', ref_id: novo.id, email: em.valor, nome, origem: url.origin });   // o e-mail da pessoa recebe o link
      return json({ ok: true });
    }
    // Passa o cargo de superadmin para outro usuário; quem passa vira gerente.
    if (m === 'POST' && p === '/api/auth/passar-cargo') {
      if (!eu.id) return erro('Entre com seu nome e senha para passar o cargo.');
      const alvo = await db.prepare('SELECT id, nome FROM usuario WHERE id = ? AND ativo = 1 AND nome <> ?').bind(Number(corpo.usuarioId), NOME_DEMO).first();
      if (!alvo || alvo.id === eu.id) return erro('Escolha outra pessoa.');
      const u = await db.prepare('SELECT * FROM usuario WHERE id = ?').bind(eu.id).first();
      if (!igual(await hashSenha(String(corpo.senha ?? ''), u.senha_sal), u.senha_hash)) return erro('Senha incorreta.', 403);
      await db.batch([
        db.prepare("UPDATE usuario SET papel = 'gerente' WHERE id = ?").bind(eu.id),
        db.prepare("UPDATE usuario SET papel = 'superadmin' WHERE id = ?").bind(alvo.id),
      ]);
      return json({ ok: true, novoSuperadmin: alvo.nome });
    }
  }
  return null;
}
