// App da sinuca (/sinuca-app): link separado, só com campeonato, fila e ranking, para quem entra com o Google.
// O primeiro cliente que abre o app vira o "Diretor da sinuca": ele faz na sinuca o que a equipe faz (mesa do campeonato,
// mesas e fila), sem ver mais nada do sistema. Ele passa o cargo para outra pessoa quando quiser; só existe um por vez.
// Decisão do dono (2026-12-02), para o campeonato do mesmo dia.
import { json } from './api.js';
import { usuarioLogado, desligadosDo } from './auth.js';
import { clienteLogado, bloqueioEmail } from './clientes.js';

const CHAVE = 'sinuca_diretor';
const erro = (m, s = 400) => json({ erro: m }, s);

/** Rotas de gestão que o diretor NÃO usa: convites em massa por WhatsApp (dados de todos os clientes) e o local do bar. */
const SO_EQUIPE = [/^\/api\/campeonato\/gestao\/whats/, /^\/api\/campeonato\/gestao\/modalidades\/[\w-]+\/convidar$/, /^\/api\/sinuca\/gestao\/local$/];

export async function diretorId(db) {
  return (await db.prepare('SELECT valor FROM configuracao WHERE chave = ?').bind(CHAVE).first())?.valor ?? null;
}

/**
 * Quem pode usar a gestão da sinuca nesta requisição: a equipe com o módulo "campeonato" ou o Diretor da sinuca (cliente).
 * Devolve { nome, diretor } ou uma Response de erro (401/403).
 */
export async function gestorDaSinuca(request, env, caminho, msgSemModulo) {
  const eu = await usuarioLogado(request, env);
  if (eu) return eu.modulos.includes('campeonato') ? { ...eu, diretor: false } : erro(msgSemModulo, 403);
  const cli = await clienteLogado(request, env);
  if (!cli) return erro('Entre com seu nome e senha.', 401);
  if ((await diretorId(env.DB)) !== cli.id) return erro('Só o Diretor da sinuca pode fazer isso.', 403);
  if ((await desligadosDo(env.DB)).includes('campeonato')) return erro('Este módulo está desligado pelo dono.', 403);
  if (SO_EQUIPE.some((r) => r.test(caminho))) return erro('Isso só a equipe do bar faz.', 403);
  return { nome: `${cli.nome} (diretor)`, diretor: true, cliente: cli };
}

const primeiroNome = (n) => String(n ?? '').trim().split(/\s+/).slice(0, 2).join(' ');
const mascarar = (e) => { const [u, d] = String(e ?? '').split('@'); return d ? `${u.slice(0, 2)}***@${d}` : ''; };

async function estado(db, cli) {
  // O primeiro a entrar vira diretor. INSERT OR IGNORE: dois ao mesmo tempo, só um ganha.
  await db.prepare('INSERT OR IGNORE INTO configuracao (chave, valor) VALUES (?, ?)').bind(CHAVE, cli.id).run();
  const id = await diretorId(db);
  const d = id ? await db.prepare('SELECT id, nome FROM cliente WHERE id = ?').bind(id).first() : null;
  return { cliente: { id: cli.id, nome: cli.nome }, diretor: id === cli.id, diretor_nome: d ? primeiroNome(d.nome) : null };
}

/** GET /api/sinuca-app/eu · GET /api/sinuca-app/pessoas?q= (diretor) · POST /api/sinuca-app/diretor { cliente_id } (diretor) */
export async function rotearSinucaApp(request, env, url) {
  const db = env.DB, p = url.pathname, m = request.method;
  const cli = await clienteLogado(request, env);
  if (!cli) return erro('Entre com o Google para usar o app da sinuca.', 401);
  if (m === 'GET' && p === '/api/sinuca-app/eu') {
    if ((await desligadosDo(db)).includes('campeonato')) return erro('A sinuca está desligada pelo dono.', 403);
    return json(await estado(db, cli));
  }
  const souDiretor = (await diretorId(db)) === cli.id;
  if (m === 'GET' && p === '/api/sinuca-app/pessoas') {
    if (!souDiretor) return erro('Só o Diretor da sinuca vê essa lista.', 403);
    const q = String(url.searchParams.get('q') ?? '').trim();
    if (q.length < 2) return json({ pessoas: [] });
    const { results } = await db.prepare("SELECT id, nome, email FROM cliente WHERE ativo = 1 AND id <> ? AND (nome LIKE ? OR email LIKE ?) ORDER BY nome COLLATE NOCASE LIMIT 20")
      .bind(cli.id, `%${q}%`, `%${q}%`).all();
    return json({ pessoas: results.map((c) => ({ id: c.id, nome: c.nome, email: mascarar(c.email) })) });
  }
  if (m === 'POST' && p === '/api/sinuca-app/diretor') {
    const sem = bloqueioEmail(cli); if (sem) return sem;
    let c = {}; try { c = await request.json(); } catch { return erro('Corpo da requisição não é JSON'); }
    const alvo = String(c?.cliente_id ?? '');
    if (alvo === cli.id) return erro('Você já é o diretor.');
    const novo = await db.prepare('SELECT id, nome FROM cliente WHERE id = ? AND ativo = 1').bind(alvo).first();
    if (!novo) return erro('Pessoa não encontrada.', 404);
    // Só troca se quem pediu ainda é o diretor (dois pedidos ao mesmo tempo não criam dois diretores).
    const r = await db.prepare('UPDATE configuracao SET valor = ? WHERE chave = ? AND valor = ?').bind(novo.id, CHAVE, cli.id).run();
    if (!r?.meta?.changes) return erro('Só o Diretor da sinuca pode passar o cargo.', 403);
    return json({ ok: true, diretor_nome: primeiroNome(novo.nome) });
  }
  return erro('Rota não encontrada.', 404);
}
