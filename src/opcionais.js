// Adicionais e opcionais (lote C1): cadastro na gestão e leitura para o cardápio, a venda e o app.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { disponibilidade } from './trava.js';
import { gruposVisiveis, validarEscolha } from './dominio/opcionais.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const corpo = async (r) => { try { return (await r.json()) ?? {}; } catch { return null; } };
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

/** produto_id → grupos (com disponibilidade de cada opção). disp: Map de disponibilidade (opcional, já carregada). */
export async function carregarGrupos(db, disp = null) {
  const [{ results: liga }, { results: ops }, d] = await Promise.all([
    db.prepare('SELECT pg.produto_id, pg.ordem, g.id, g.nome, g.minimo, g.maximo FROM produto_grupo pg JOIN grupo_opcional g ON g.id = pg.grupo_id WHERE g.ativo = 1 ORDER BY pg.produto_id, pg.ordem, g.id').all(),
    db.prepare('SELECT o.grupo_id, o.produto_id, o.preco, p.nome, p.ativo FROM opcional o JOIN produto p ON p.id = o.produto_id ORDER BY o.preco, p.nome').all(),
    disp ? Promise.resolve(disp) : disponibilidade(db, null)]);
  const porGrupo = new Map();
  for (const o of ops) {
    if (!porGrupo.has(o.grupo_id)) porGrupo.set(o.grupo_id, []);
    const r = d.get(o.produto_id);
    porGrupo.get(o.grupo_id).push({ produto_id: o.produto_id, nome: o.nome, preco: Number(o.preco) || 0, disponivel: !!o.ativo && (r == null || r > 0) });
  }
  const out = new Map();
  for (const l of liga) {
    if (!out.has(l.produto_id)) out.set(l.produto_id, []);
    out.get(l.produto_id).push({ id: l.id, nome: l.nome, minimo: l.minimo, maximo: l.maximo, opcoes: porGrupo.get(l.id) ?? [] });
  }
  return out;
}

/** Para o cardápio: grupos visíveis do produto; null = o produto sai (obrigatório sem opção); [] = sem grupos. */
export function gruposDoCardapio(grupos, produtoId) {
  const g = grupos.get(produtoId);
  return g ? gruposVisiveis(g) : [];
}

/** Confere a escolha para um produto. Devolve { erro } ou { opcoes }. */
export async function escolha(db, produtoId, escolhidos, grupos = null) {
  const g = (grupos ?? (await carregarGrupos(db))).get(produtoId);
  if (!g) return (escolhidos ?? []).length ? { erro: 'Esse produto não tem opcionais.' } : { opcoes: [] };
  return validarEscolha(g, escolhidos);
}

async function listar(db) {
  const [{ results: grupos }, { results: ops }, { results: prods }] = await Promise.all([
    db.prepare('SELECT * FROM grupo_opcional ORDER BY ativo DESC, nome COLLATE NOCASE').all(),
    db.prepare('SELECT o.grupo_id, o.produto_id, o.preco, p.nome, p.ativo FROM opcional o JOIN produto p ON p.id = o.produto_id ORDER BY p.nome').all(),
    db.prepare('SELECT pg.grupo_id, pg.produto_id, p.nome FROM produto_grupo pg JOIN produto p ON p.id = pg.produto_id ORDER BY p.nome').all()]);
  return grupos.map((g) => ({ ...g, opcoes: ops.filter((o) => o.grupo_id === g.id), produtos: prods.filter((p) => p.grupo_id === g.id) }));
}

function lerGrupo(c) {
  const nome = String(c.nome ?? '').trim().slice(0, 60); if (!nome) return { erro: 'Falta o nome do grupo.' };
  const min = Number(c.minimo ?? 0), max = Number(c.maximo ?? 1);
  if (!Number.isInteger(min) || min < 0 || min > 10) return { erro: 'Mínimo: de 0 a 10.' };
  if (!Number.isInteger(max) || max < 1 || max > 20 || max < min) return { erro: 'Máximo: de 1 a 20 e não menor que o mínimo.' };
  return { d: { nome, minimo: min, maximo: max, ativo: c.ativo === false ? 0 : 1 } };
}

export async function rotearOpcionais(request, env, url) {
  if (!(await usuarioLogado(request, env))) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname; let k;
  if (m === 'GET' && p === '/api/opcionais') return json({ grupos: await listar(db) });
  const c = ['POST', 'PUT'].includes(m) ? await corpo(request) : {}; if (!c) return erro('Corpo da requisição não é JSON');
  if (m === 'POST' && p === '/api/opcionais/grupos') {
    const r = lerGrupo(c); if (r.erro) return erro(r.erro);
    const x = await db.prepare('INSERT INTO grupo_opcional (nome, minimo, maximo, ativo) VALUES (?, ?, ?, ?) RETURNING id').bind(r.d.nome, r.d.minimo, r.d.maximo, r.d.ativo).first();
    return json({ ok: true, id: x.id }, 201);
  }
  if ((k = p.match(/^\/api\/opcionais\/grupos\/(\d+)(?:\/(opcoes|produtos)(?:\/(\d+))?)?$/))) {
    const gid = Number(k[1]);
    if (!(await db.prepare('SELECT 1 AS x FROM grupo_opcional WHERE id = ?').bind(gid).first())) return erro('Grupo não encontrado.', 404);
    if (!k[2] && m === 'PUT') { const r = lerGrupo(c); if (r.erro) return erro(r.erro); await db.prepare('UPDATE grupo_opcional SET nome = ?, minimo = ?, maximo = ?, ativo = ? WHERE id = ?').bind(r.d.nome, r.d.minimo, r.d.maximo, r.d.ativo, gid).run(); return json({ ok: true }); }
    if (!k[2] && m === 'DELETE') { await db.prepare('DELETE FROM grupo_opcional WHERE id = ?').bind(gid).run(); return json({ ok: true }); }
    if (k[2] === 'opcoes' && !k[3] && m === 'POST') {
      const pid = Number(c.produto_id), preco = Number(String(c.preco ?? 0).replace(',', '.'));
      if (!(await db.prepare('SELECT 1 AS x FROM produto WHERE id = ?').bind(pid).first())) return erro('Produto não encontrado.', 404);
      if (!(preco >= 0 && preco < 10000)) return erro('Preço inválido (0 = incluso).');
      await db.prepare('INSERT INTO opcional (grupo_id, produto_id, preco) VALUES (?, ?, ?) ON CONFLICT (grupo_id, produto_id) DO UPDATE SET preco = excluded.preco').bind(gid, pid, r2(preco)).run();
      return json({ ok: true }, 201);
    }
    if (k[2] === 'opcoes' && k[3] && m === 'DELETE') { await db.prepare('DELETE FROM opcional WHERE grupo_id = ? AND produto_id = ?').bind(gid, Number(k[3])).run(); return json({ ok: true }); }
    if (k[2] === 'produtos' && !k[3] && m === 'PUT') {   // lista completa dos produtos que oferecem o grupo
      const ids = Array.isArray(c.produtos) ? [...new Set(c.produtos.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : [];
      await db.batch([db.prepare('DELETE FROM produto_grupo WHERE grupo_id = ?').bind(gid),
        ...ids.map((pid, i) => db.prepare('INSERT OR IGNORE INTO produto_grupo (produto_id, grupo_id, ordem) SELECT id, ?, ? FROM produto WHERE id = ?').bind(gid, i, pid))]);
      return json({ ok: true });
    }
  }
  return null;
}
