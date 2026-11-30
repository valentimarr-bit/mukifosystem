// Contas de cliente: cadastro, login (e-mail + senha, ou Google), pontos e níveis; e a área de clientes da gestão.
// Decisão do dono (2026-11-30): clientes entram só por e-mail. Celular é contato opcional.
import { registrarConsentimento } from './whatsapp.js';
import { json } from './api.js';
import { hashSenha, hashToken, aleatorio, igual, usuarioLogado } from './auth.js';
import { celularValido } from './cliente.js';
import { modoTeste } from './trava.js';
import { NIVEIS, nivelDe } from './dominio/niveis.js';
import { ajustarSaldo } from './carteira.js';
import { enviarEmail, provedorEmail } from './email.js';
import { enviarConfirmacao, reenviarConfirmacao, confirmarPeloGoogle } from './confirmar_email.js';
import { verificarGoogle, certificadosGoogle, clienteGoogle } from './google.js';
import { rotearWhatsConta } from './whats_confirmar.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const DIAS = 90, MAX_FALHAS = 5, BLOQUEIO_MIN = 10;
const emailOk = (e) => (/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e) ? e : null);

/** Conta antiga, criada só com celular, não tem e-mail. Enquanto não cadastrar um, ela só consegue ver a conta e salvar o e-mail.
 * REMOVER quando não houver mais cliente sem e-mail (e a checagem em rotearConta, cliente.js, carteira.js, campeonato.js e sinuca.js). */
export function bloqueioEmail(cli) {
  return cli && !cli.email ? json({ erro: 'Cadastre seu e-mail para continuar.', faltaEmail: true }, 409) : null;
}

/** O CLIENTE só vê o nível: nunca pontos, quanto falta, progresso ou valores (decisão do dono: ele não deve saber quanto está gastando). */
const nivelPublico = (n) => ({ nivel: n.nivel, nome: n.nome, emoji: n.emoji, frase: n.frase, proximo: n.proximo ? { nome: n.proximo.nome, emoji: n.proximo.emoji } : null });
const paraCliente = (c) => ({ id: c.id, nome: c.nome, celular: c.celular, email: c.email, nivel: nivelPublico(nivelDe(c.pontos_total)), saldo: c.saldo ?? 0, tem_senha: !!c.senha_hash, whats: !!c.whats_aceite_em && !c.whats_recusou, verificado: !!c.celular_verificado_em, emailConfirmado: !!c.email_confirmado_em });
const publico = (c) => ({ id: c.id, nome: c.nome, celular: c.celular, email: c.email, pontos: c.pontos, pontos_total: c.pontos_total, nivel: nivelDe(c.pontos_total), tem_senha: !!c.senha_hash, celular_verificado: !!c.celular_verificado_em });

async function abrirSessao(db, clienteId) {
  const token = aleatorio(32);
  await db.prepare(`INSERT INTO cliente_sessao (token_hash, cliente_id, expira_em) VALUES (?, ?, datetime('now', '+${DIAS} days'))`).bind(await hashToken(token), clienteId).run();
  return token;
}
async function buscarCliente(request, env) {
  const t = request.headers.get('X-Sessao-Cliente'); if (!t) return null;
  return env.DB.prepare(`SELECT c.* FROM cliente_sessao s JOIN cliente c ON c.id = s.cliente_id WHERE s.token_hash = ? AND s.expira_em > datetime('now') AND c.ativo = 1`).bind(await hashToken(t)).first();
}

// Cada requisição consulta a conta do cliente só uma vez.
const memoCliente = new WeakMap();
export function clienteLogado(request, env) {
  if (!memoCliente.has(request)) memoCliente.set(request, buscarCliente(request, env));
  return memoCliente.get(request);
}

/** 1 ponto por real pago, uma única vez por pedido. Só conta depois que o pedido está pago. */
export async function creditarPontos(db, pedidoId) {
  const p = await db.prepare("SELECT cliente_id, total, status FROM pedido WHERE id = ?").bind(pedidoId).first();
  if (!p?.cliente_id || !['recebido', 'preparando', 'pronto', 'entregue'].includes(p.status)) return 0;
  const pts = Math.floor(p.total); if (pts < 1) return 0;
  const r = await db.prepare("INSERT OR IGNORE INTO ponto_mov (cliente_id, pedido_id, pontos, motivo) VALUES (?, ?, ?, 'compra')").bind(p.cliente_id, pedidoId, pts).run();
  if (!r?.meta?.changes) return 0;
  await db.prepare('UPDATE cliente SET pontos = pontos + ?1, pontos_total = pontos_total + ?1 WHERE id = ?2').bind(pts, p.cliente_id).run();
  return pts;
}

async function cadastro(db, env, c, origem) {
  const nome = String(c?.nome ?? '').replace(/\s+/g, ' ').trim().slice(0, 40); if (nome.length < 2) return erro('Digite seu nome.');
  const email = emailOk(String(c?.email ?? '').trim().toLowerCase()); if (!email) return erro('Digite um e-mail válido. Ele serve para entrar e trocar a senha.');
  const digitado = String(c?.celular ?? '').trim();   // celular é opcional: só guardado como contato
  const celular = digitado ? celularValido(digitado) : null; if (digitado && !celular) return erro('Celular inválido. Digite com DDD ou deixe em branco.');
  const senha = String(c?.senha ?? ''); if (senha.length < 6 || senha.length > 100) return erro('A senha precisa ter de 6 a 100 caracteres.');
  if (c?.aceite !== true) return erro('Para criar a conta, aceite os termos e a política de privacidade.');
  if (await db.prepare('SELECT 1 AS x FROM cliente WHERE lower(email) = ? OR (? IS NOT NULL AND celular = ?)').bind(email, celular, celular).first()) return erro('Já existe uma conta com esse e-mail ou celular. Toque em “Entrar”.', 409);
  const id = 'cli-' + aleatorio(8), sal = aleatorio(16);
  await db.prepare("INSERT INTO cliente (id, nome, celular, email, senha_hash, sal, aceite_em) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))").bind(id, nome, celular, email, await hashSenha(senha, sal), sal).run();
  if (c?.whats === true && celular) await registrarConsentimento(db, { id, celular }, true, 'cadastro');   // opcional: só marca quem marcou a caixa
  await enviarConfirmacao(env, db, { tipo: 'cliente', ref_id: id, email, nome, origem });   // não bloqueia: sem e-mail configurado, só não manda
  const cli = await db.prepare('SELECT * FROM cliente WHERE id = ?').bind(id).first();
  return json({ ok: true, token: await abrirSessao(db, id), cliente: paraCliente(cli), faltaEmail: false }, 201);
}

/** Quem entra: o e-mail (com @). Só conta antiga, sem e-mail, pode entrar pelo celular. */
async function acharConta(db, login) {
  const l = String(login ?? '').trim().toLowerCase();
  if (l.includes('@')) return db.prepare('SELECT * FROM cliente WHERE ativo = 1 AND email = ?').bind(l).first();
  const cel = celularValido(l);   // REMOVER quando não houver mais cliente sem e-mail
  return cel ? db.prepare('SELECT * FROM cliente WHERE ativo = 1 AND email IS NULL AND celular = ?').bind(cel).first() : null;
}

async function entrar(db, c) {
  const cli = await acharConta(db, c?.login ?? c?.email);
  const falha = erro('E-mail ou senha não conferem.', 401);
  if (!cli || !cli.senha_hash) return falha;
  if (!(await modoTeste(db)) && cli.bloqueado_ate && cli.bloqueado_ate > new Date().toISOString().replace('T', ' ').slice(0, 19)) return erro('Muitas tentativas. Espere alguns minutos e tente de novo.', 429);
  if (!igual(await hashSenha(String(c?.senha ?? ''), cli.sal), cli.senha_hash)) {
    await db.prepare(`UPDATE cliente SET falhas = falhas + 1, bloqueado_ate = CASE WHEN falhas + 1 >= ${MAX_FALHAS} THEN datetime('now', '+${BLOQUEIO_MIN} minutes') END, falhas = CASE WHEN falhas + 1 >= ${MAX_FALHAS} THEN 0 ELSE falhas + 1 END WHERE id = ?`).bind(cli.id).run();
    return falha;
  }
  await db.prepare('UPDATE cliente SET falhas = 0, bloqueado_ate = NULL WHERE id = ?').bind(cli.id).run();
  return json({ ok: true, token: await abrirSessao(db, cli.id), cliente: paraCliente(cli), faltaEmail: !cli.email });
}

// ---- esqueci minha senha (só por e-mail) ----
const RESET_MIN = 15, CODIGO_MIN = 10, RESET_TENTATIVAS = 5;   // RESET_MIN: código que a equipe gera no balcão; CODIGO_MIN: código do e-mail
const ENVIOS_POR_EMAIL = 3, ENVIOS_POR_IP = 10;
const MSG_NEUTRA = 'Se esse e-mail estiver cadastrado, enviamos um código. Se não chegar em 5 minutos, peça no balcão do bar.';
const codigoSeis = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
const hashCodigo = (codigo, id) => hashToken(`reset|${id}|${codigo}`);
async function gravarCodigo(db, id, minutos = RESET_MIN) {
  const codigo = codigoSeis();   // só o hash fica guardado; um código novo troca o anterior
  await db.prepare(`UPDATE cliente SET reset_hash = ?, reset_ate = datetime('now', '+${minutos} minutes'), reset_falhas = 0 WHERE id = ?`).bind(await hashCodigo(codigo, id), id).run();
  return codigo;
}
// Contador por hora na tabela tentativa: conta cada pedido, exista a conta ou não.
async function contarEnvio(db, chave) {
  await db.prepare('INSERT INTO tentativa (chave, falhas) VALUES (?, 1) ON CONFLICT(chave) DO UPDATE SET falhas = falhas + 1').bind(chave).run();
  return (await db.prepare('SELECT falhas FROM tentativa WHERE chave = ?').bind(chave).first())?.falhas ?? 0;
}
/** Esqueci a senha: manda o código de 6 dígitos por e-mail (Gmail, Brevo ou Resend, o que estiver ligado). Resposta igual exista a conta ou não. */
async function esqueci(request, db, env, c) {
  if (!(await provedorEmail(env, db))) return erro('O envio de e-mail ainda não foi configurado. Peça no balcão.', 503);
  const hora = new Date().toISOString().slice(0, 13);
  const ip = request.headers.get('cf-connecting-ip') ?? 'sem-ip';
  if ((await contarEnvio(db, `cli-esqueci-ip|${ip}|${hora}`)) > ENVIOS_POR_IP) return erro('Muitos pedidos seguidos. Espere 1 hora e tente de novo.', 429);
  const neutra = json({ ok: true, mensagem: MSG_NEUTRA });
  const email = emailOk(String(c?.email ?? c?.login ?? '').trim().toLowerCase()); if (!email) return neutra;
  if ((await contarEnvio(db, `cli-esqueci-mail|${email}|${hora}`)) > ENVIOS_POR_EMAIL) return neutra;
  const cli = await db.prepare('SELECT * FROM cliente WHERE ativo = 1 AND email = ?').bind(email).first(); if (!cli) return neutra;
  const codigo = await gravarCodigo(db, cli.id, CODIGO_MIN);
  const texto = `Seu código para criar uma nova senha do Mukifo é: ${codigo}\n\nEle vale por ${CODIGO_MIN} minutos.\n\nSe não foi você, ignore este e-mail.`;
  await enviarEmail(env, { db, para: email, assunto: 'Código para trocar sua senha do Mukifo', texto });
  return neutra;
}
async function redefinir(db, c) {
  const cli = await acharConta(db, c?.login ?? c?.email); const falha = erro('Código inválido ou vencido. Peça um novo no balcão.', 400);
  const senha = String(c?.senha ?? ''); if (senha.length < 6 || senha.length > 100) return erro('A nova senha precisa ter de 6 a 100 caracteres.');
  if (!cli || !cli.reset_hash || !(cli.reset_ate > new Date().toISOString().replace('T', ' ').slice(0, 19)) || cli.reset_falhas >= RESET_TENTATIVAS) return falha;
  if (!igual(await hashCodigo(String(c?.codigo ?? '').replace(/\D/g, ''), cli.id), cli.reset_hash)) {
    await db.prepare('UPDATE cliente SET reset_falhas = reset_falhas + 1 WHERE id = ?').bind(cli.id).run();
    return falha;
  }
  const sal = aleatorio(16);
  await db.batch([
    db.prepare('UPDATE cliente SET senha_hash = ?, sal = ?, reset_hash = NULL, reset_ate = NULL, reset_falhas = 0, falhas = 0, bloqueado_ate = NULL WHERE id = ?').bind(await hashSenha(senha, sal), sal, cli.id),
    db.prepare('DELETE FROM cliente_sessao WHERE cliente_id = ?').bind(cli.id)]);   // quem estava logado com a senha antiga cai
  const novo = await db.prepare('SELECT * FROM cliente WHERE id = ?').bind(cli.id).first();
  return json({ ok: true, token: await abrirSessao(db, cli.id), cliente: paraCliente(novo) });
}

async function google(db, env, c) {
  const cid = clienteGoogle(env); if (!cid) return erro('O login com Google ainda não foi ligado.', 503);
  const g = await verificarGoogle(c?.credential, cid, await certificadosGoogle()); if (!g) return erro('Não consegui confirmar sua conta Google.', 401);
  let cli = await db.prepare('SELECT * FROM cliente WHERE google_sub = ? OR (? IS NOT NULL AND email = ?)').bind(g.sub, g.email, g.email).first();
  if (cli) { if (!cli.ativo) return erro('Conta desativada.', 403); if (!cli.google_sub) await db.prepare('UPDATE cliente SET google_sub = ? WHERE id = ?').bind(g.sub, cli.id).run(); await confirmarPeloGoogle(db, 'cliente', cli, g.email); }
  else {
    // LGPD: conta nova só com a caixa dos termos marcada pela pessoa (a tela nunca manda aceite sozinha)
    if (c?.aceite !== true) return json({ erro: 'Você ainda não tem conta. Em “Criar conta”, marque a caixa dos termos e toque em Google de novo.', precisaAceite: true }, 400);
    const digitado = String(c?.celular ?? '').trim();   // opcional, como no cadastro com senha
    let celular = digitado ? celularValido(digitado) : null; if (digitado && !celular) return erro('Celular inválido. Digite com DDD ou deixe em branco.');
    if (celular && await db.prepare('SELECT 1 AS x FROM cliente WHERE celular = ?').bind(celular).first()) return erro('Já existe uma conta com esse celular. Toque em “Entrar”.', 409);
    const id = 'cli-' + aleatorio(8);
    // e-mail que o Google confirmou já vem confirmado (não manda link)
    await db.prepare("INSERT INTO cliente (id, nome, email, celular, google_sub, aceite_em, email_confirmado_em) VALUES (?, ?, ?, ?, ?, datetime('now'), CASE WHEN ? IS NULL THEN NULL ELSE datetime('now') END)").bind(id, g.nome || 'Cliente', g.email, celular, g.sub, g.email).run();
    if (c?.whats === true && celular) await registrarConsentimento(db, { id, celular }, true, 'cadastro');   // opcional: só quem marcou a caixa
    cli = await db.prepare('SELECT * FROM cliente WHERE id = ?').bind(id).first();
  }
  return json({ ok: true, token: await abrirSessao(db, cli.id), cliente: paraCliente(cli) });
}

export async function rotearConta(request, env, url) {
  const db = env.DB, m = request.method, p = url.pathname;
  if (m === 'GET' && p === '/api/conta/niveis') return json({ niveis: NIVEIS.map((n) => ({ nivel: n.nivel, nome: n.nome, emoji: n.emoji, frase: n.frase })), google_client_id: clienteGoogle(env) });
  let c = {}; if (m === 'POST' || m === 'PUT') { try { c = await request.json(); } catch { /* vazio */ } }
  if (m === 'POST' && p === '/api/conta/cadastro') return cadastro(db, env, c, url.origin);
  if (m === 'POST' && p === '/api/conta/entrar') return entrar(db, c);
  if (m === 'POST' && p === '/api/conta/google') return google(db, env, c);
  if (m === 'POST' && p === '/api/conta/esqueci') return esqueci(request, db, env, c);
  if (m === 'POST' && p === '/api/conta/redefinir') return redefinir(db, c);
  const cli = await clienteLogado(request, env); if (!cli) return erro('Entre na sua conta.', 401);
  // Sem e-mail (conta antiga): só dá para ver a conta, salvar o e-mail e sair. REMOVER quando não houver mais cliente sem e-mail.
  const liberada = (m === 'GET' || m === 'PUT') && p === '/api/conta/eu' || (m === 'POST' && p === '/api/conta/sair');
  if (!cli.email && !liberada) return bloqueioEmail(cli);
  if (m === 'GET' && p === '/api/conta/eu') {
    const { results: peds } = await db.prepare("SELECT p.id, p.numero, p.dia, p.status FROM pedido p WHERE p.cliente_id = ? AND p.status <> 'cancelado' ORDER BY p.criado_em DESC, p.id DESC LIMIT 20").bind(cli.id).all();
    const { results: its } = peds.length ? await db.prepare(`SELECT pedido_id, nome, quantidade FROM item_pedido WHERE pedido_id IN (${peds.map(() => '?').join(',')}) ORDER BY id`).bind(...peds.map((x) => x.id)).all() : { results: [] };
    // o cliente vê o que pediu, nunca preço nem total
    const results = peds.map((x) => ({ numero: x.numero, dia: x.dia, status: x.status, itens: its.filter((i) => i.pedido_id === x.id).map((i) => ({ nome: i.nome, quantidade: i.quantidade })) }));
    return json({ cliente: paraCliente(cli), pedidos: results, faltaEmail: !cli.email });
  }
  if (p.startsWith('/api/conta/whats/')) { const r = await rotearWhatsConta(request, env, cli); if (r) return r; }   // confirmar celular pelo WhatsApp
  if (m === 'POST' && p === '/api/conta/email/reenviar') return reenviarConfirmacao(env, db, { tipo: 'cliente', id: cli.id, nome: cli.nome, email: cli.email, confirmado: !!cli.email_confirmado_em, origem: url.origin });
  if (m === 'POST' && p === '/api/conta/sair') { await db.prepare('DELETE FROM cliente_sessao WHERE token_hash = ?').bind(await hashToken(request.headers.get('X-Sessao-Cliente'))).run(); return json({ ok: true }); }
  if (m === 'PUT' && p === '/api/conta/whats') {   // o cliente liga ou desliga os convites por WhatsApp
    if (typeof c?.aceita !== 'boolean') return erro('Diga se quer receber.');
    if (c.aceita && !cli.celular) return erro('Cadastre um celular na sua conta para receber por WhatsApp.');
    await registrarConsentimento(db, cli, c.aceita, 'conta'); return json({ ok: true, whats: c.aceita });
  }
  if (m === 'PUT' && p === '/api/conta/eu') {   // salva o nome e/ou o e-mail (o e-mail é obrigatório para continuar)
    const digitado = String(c?.email ?? '').trim().toLowerCase();
    let email = cli.email;
    if (digitado) {
      email = emailOk(digitado); if (!email) return erro('E-mail inválido. Confira se digitou certo (ex.: nome@gmail.com).');
      if (await db.prepare('SELECT 1 AS x FROM cliente WHERE lower(email) = ? AND id <> ?').bind(email, cli.id).first()) return erro('Esse e-mail já tem conta. Toque em “Entrar”.', 409);
    }
    if (!email) return bloqueioEmail(cli);
    const nome = c?.nome === undefined ? cli.nome : String(c.nome).replace(/\s+/g, ' ').trim().slice(0, 40);
    if (nome.length < 2) return erro('Digite seu nome.');
    const mudou = email !== cli.email;   // e-mail novo (ou o primeiro): a confirmação começa de novo
    await db.prepare('UPDATE cliente SET nome = ?, email = ?, email_confirmado_em = ? WHERE id = ?').bind(nome, email, mudou ? null : (cli.email_confirmado_em ?? null), cli.id).run();
    if (mudou) await enviarConfirmacao(env, db, { tipo: 'cliente', ref_id: cli.id, email, nome, origem: url.origin });
    return json({ ok: true, faltaEmail: false });
  }
  return null;
}

// ---- gestão: área de cadastro de clientes ----
export async function rotearClientes(request, env, url) {
  const eu = await usuarioLogado(request, env); if (!eu) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname;
  const atendente = eu?.papel === 'atendente' || eu?.cargo === 'Atendente';   // atendente não mexe em saldo nem senha do cliente
  if (m === 'GET' && p === '/api/clientes') {
    const q = `%${(url.searchParams.get('q') ?? '').trim().toLowerCase().replace(/[%_]/g, '')}%`;
    const { results } = await db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM pedido p WHERE p.cliente_id = c.id AND p.status IN ('recebido','preparando','pronto','entregue')) AS pedidos,
      (SELECT MAX(p.dia) FROM pedido p WHERE p.cliente_id = c.id) AS ultima_visita FROM cliente c
      WHERE LOWER(c.nome) LIKE ?1 OR c.celular LIKE ?1 OR LOWER(COALESCE(c.email, '')) LIKE ?1 ORDER BY c.pontos_total DESC, c.criado_em DESC LIMIT 300`).bind(q).all();
    const porNivel = {}; for (const x of results) { const n = nivelDe(x.pontos_total).nome; porNivel[n] = (porNivel[n] ?? 0) + 1; }
    return json({ total: results.length, por_nivel: porNivel, clientes: results.map((x) => ({ id: x.id, nome: x.nome, celular: x.celular, email: x.email, pontos: x.pontos, pontos_total: x.pontos_total, nivel: nivelDe(x.pontos_total).nome, emoji: nivelDe(x.pontos_total).emoji, pedidos: x.pedidos, ultima_visita: x.ultima_visita, ativo: !!x.ativo, criado_em: x.criado_em, celular_verificado: !!x.celular_verificado_em })) });
  }
  const k = p.match(/^\/api\/clientes\/([\w-]+)(\/pontos|\/codigo-senha|\/saldo)?$/); if (!k) return null;
  if (m === 'POST' && (k[2] === '/saldo' || k[2] === '/codigo-senha') && atendente) return erro('Só gerente ou dono pode fazer isso.', 403);
  const cli = await db.prepare('SELECT * FROM cliente WHERE id = ?').bind(k[1]).first(); if (!cli) return erro('Cliente não encontrado.', 404);
  if (m === 'GET' && !k[2]) {
    const [{ results: pedidos }, { results: pontos }] = await Promise.all([
      db.prepare("SELECT numero, dia, total, status FROM pedido WHERE cliente_id = ? ORDER BY criado_em DESC LIMIT 30").bind(cli.id).all(),
      db.prepare('SELECT pontos, motivo, criado_em FROM ponto_mov WHERE cliente_id = ? ORDER BY id DESC LIMIT 30').bind(cli.id).all()]);
    return json({ cliente: { ...publico(cli), saldo: cli.saldo }, ativo: !!cli.ativo, aceite_em: cli.aceite_em, pedidos, pontos });
  }
  if (m === 'POST' && k[2] === '/saldo') { let b = {}; try { b = await request.json(); } catch { /* vazio */ } return ajustarSaldo(db, cli.id, b, eu.nome); }
  if (m === 'POST' && k[2] === '/codigo-senha') {   // cliente esqueceu a senha e está no balcão: a equipe gera um código de uso único
    if (!cli.senha_hash && !cli.google_sub) return erro('Essa conta não tem senha para trocar.', 409);
    return json({ ok: true, codigo: await gravarCodigo(db, cli.id), valido_min: RESET_MIN, email: cli.email, celular: cli.celular });
  }
  let c = {}; try { c = await request.json(); } catch { /* vazio */ }
  if (m === 'PUT' && !k[2]) {
    const nome = String(c.nome ?? cli.nome).replace(/\s+/g, ' ').trim().slice(0, 40); if (nome.length < 2) return erro('Nome inválido.');
    await db.prepare('UPDATE cliente SET nome = ?, ativo = ? WHERE id = ?').bind(nome, c.ativo === false ? 0 : 1, cli.id).run(); return json({ ok: true });
  }
  if (m === 'POST' && k[2] === '/pontos') {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin ajusta pontos.', 403);
    const pts = Number(c.pontos), motivo = String(c.motivo ?? '').trim().slice(0, 60);
    if (!Number.isInteger(pts) || pts === 0 || Math.abs(pts) > 100000) return erro('Digite os pontos (número inteiro, pode ser negativo).');
    if (!motivo) return erro('Diga o motivo do ajuste.');
    if (cli.pontos + pts < 0) return erro('O cliente não tem pontos suficientes.', 409);
    await db.batch([db.prepare("INSERT INTO ponto_mov (cliente_id, pontos, motivo) VALUES (?, ?, ?)").bind(cli.id, pts, 'ajuste: ' + motivo),
      db.prepare('UPDATE cliente SET pontos = pontos + ?1, pontos_total = pontos_total + MAX(?1, 0) WHERE id = ?2').bind(pts, cli.id)]);
    return json({ ok: true });
  }
  return null;
}
