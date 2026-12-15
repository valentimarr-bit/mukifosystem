// Cadastro de ingredientes e insumos (Gestão › Estoque › Ingredientes): lista com filtros, criar, editar e excluir.
// Beneficiado = insumo.producao_propria (feito em casa a partir de outros insumos).
import { json } from './api.js';
import { usuarioLogado } from './auth.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const r2 = (x) => Math.round(x * 100) / 100;
const txt = (v, n = 80) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n); return t || null; };
const num = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));
const bool = (v, padrao) => (v === undefined ? padrao : v === true || v === 1 || v === '1' || v === 'sim' ? 1 : 0);
const sn = (v) => (v === 'sim' ? 1 : v === 'nao' ? 0 : null);

export const UNIDADES = ['KG', 'g', 'L', 'ml', 'UN', 'Maço', 'Caixa', 'Pacote'];
export const NIVEIS = ['negativo', 'abaixo', 'ok'];

/** Valida o corpo do cadastro. Devolve { d } ou { erro }. */
export function lerIngrediente(c, { exigeGrupoFornecedor = false } = {}) {
  const nome = txt(c.nome, 80); if (!nome) return { erro: 'Falta o nome do ingrediente.' };
  if (exigeGrupoFornecedor && !txt(c.grupo, 40)) return { erro: 'Escolha o grupo do ingrediente.' };
  const unidade = txt(c.unidade_consumo, 20); if (!unidade) return { erro: 'Escolha a unidade de consumo (KG, UN, L…).' };
  const embalagem = txt(c.embalagem, 40) ?? unidade;
  const conteudo = num(c.conteudo) ?? 1;
  if (!(conteudo > 0 && conteudo < 1e7)) return { erro: 'Conteúdo da embalagem: quanto cabe em 1 embalagem (maior que zero).' };
  const minimo = num(c.estoque_minimo), custo = num(c.custo);
  if (minimo !== null && !(minimo >= 0 && minimo < 1e7)) return { erro: 'Estoque mínimo inválido.' };
  if (custo !== null && !(custo >= 0 && custo < 1e7)) return { erro: 'Custo inválido.' };
  const forn = c.fornecedor_id === '' || c.fornecedor_id == null ? null : Number(c.fornecedor_id);
  if (forn !== null && !Number.isInteger(forn)) return { erro: 'Fornecedor inválido.' };
  if (exigeGrupoFornecedor && forn === null && !bool(c.beneficiado, 0)) return { erro: 'Escolha o fornecedor do ingrediente.' };   // beneficiado é feito em casa: sem fornecedor
  return { d: { nome, tipo: txt(c.grupo, 40) ?? 'Sem grupo', unidade, embalagem, conteudo, minimo, custo, forn,
    controla_estoque: bool(c.controla_estoque, 1), controla_cmv: bool(c.controla_cmv, 1), beneficiado: bool(c.beneficiado, 0) } };
}

const SELECT = `SELECT i.id, i.nome, i.tipo AS grupo, i.unidade_ficha AS unidade_consumo, i.embalagem, i.conteudo, i.minimo_alerta AS estoque_minimo,
    i.controla_estoque, i.controla_cmv, i.producao_propria AS beneficiado, i.fornecedor_id, f.nome AS fornecedor,
    COALESCE((SELECT SUM(quantidade) FROM movimento_estoque WHERE insumo_id = i.id), 0) AS estoque_atual,
    COALESCE((SELECT SUM(ic.valor_pago) / SUM(ic.quantidade) FROM item_compra ic WHERE ic.insumo_id = i.id AND ic.quantidade > 0 AND ic.valor_pago > 0), i.preco_unidade, i.preco_referencia) AS custo_medio
  FROM insumo i LEFT JOIN fornecedor f ON f.id = i.fornecedor_id`;

const formatar = (r) => ({ ...r, controla_estoque: !!r.controla_estoque, controla_cmv: !!r.controla_cmv, beneficiado: !!r.beneficiado,
  estoque_atual: r2(r.estoque_atual), custo_medio: r.custo_medio == null ? null : r2(r.custo_medio) });

async function listar(db, url) {
  const q = url.searchParams, onde = ['i.ativo = 1'], args = [];
  const busca = txt(q.get('descricao'), 60); if (busca) { onde.push("i.nome LIKE ? ESCAPE '\\'"); args.push(`%${busca.replace(/[\\%_]/g, '\\$&')}%`); }
  const grupo = txt(q.get('grupo'), 40); if (grupo) { onde.push('i.tipo = ?'); args.push(grupo); }
  const forn = Number(q.get('fornecedor_id')); if (Number.isInteger(forn) && forn > 0) { onde.push('i.fornecedor_id = ?'); args.push(forn); }
  const ce = sn(q.get('controle')); if (ce !== null) { onde.push('i.controla_estoque = ?'); args.push(ce); }
  const be = sn(q.get('beneficiado')); if (be !== null) { onde.push('i.producao_propria = ?'); args.push(be); }
  const { results } = await db.prepare(`${SELECT} WHERE ${onde.join(' AND ')} ORDER BY i.nome COLLATE NOCASE`).bind(...args).all();
  let itens = results.map(formatar);
  const nivel = q.get('nivel');   // negativo = estoque abaixo de zero; abaixo = zerado ou no nível de alerta; ok = acima do mínimo
  if (nivel === 'negativo') itens = itens.filter((i) => i.estoque_atual < 0);
  else if (nivel === 'abaixo') itens = itens.filter((i) => i.estoque_atual <= 0 || (i.estoque_minimo != null && i.estoque_atual <= i.estoque_minimo));
  else if (nivel === 'ok') itens = itens.filter((i) => i.estoque_atual > 0 && (i.estoque_minimo == null || i.estoque_atual > i.estoque_minimo));
  const { results: gr } = await db.prepare('SELECT DISTINCT tipo FROM insumo WHERE ativo = 1 ORDER BY tipo COLLATE NOCASE').all();
  const { results: fo } = await db.prepare('SELECT id, nome FROM fornecedor WHERE ativo = 1 ORDER BY nome COLLATE NOCASE').all();
  return json({ itens, grupos: gr.map((g) => g.tipo), fornecedores: fo, unidades: UNIDADES });
}

const fornecedorExiste = async (db, id) => { return id === null || !!(await db.prepare('SELECT 1 AS x FROM fornecedor WHERE id = ?').bind(id).first());
};

async function gravar(db, d, id) {
  if (!(await fornecedorExiste(db, d.forn))) return erro('Fornecedor não encontrado.', 404);
  if (await db.prepare('SELECT 1 AS x FROM insumo WHERE nome = ? COLLATE NOCASE AND id <> ?').bind(d.nome, id ?? 0).first()) return erro('Já existe um ingrediente com esse nome.', 409);
  const v = [d.nome, d.tipo, d.embalagem, d.unidade, d.conteudo, d.beneficiado, d.forn, d.custo, d.minimo, d.controla_estoque, d.controla_cmv];
  if (id == null) {
    const x = await db.prepare(`INSERT INTO insumo (nome, tipo, embalagem, unidade_ficha, conteudo, producao_propria, fornecedor_id, preco_unidade, minimo_alerta, controla_estoque, controla_cmv)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`).bind(...v).first();
    if (d.forn) await db.prepare('INSERT OR IGNORE INTO insumo_fornecedor (insumo_id, fornecedor_id, principal) VALUES (?, ?, 1)').bind(x.id, d.forn).run();
    id = x.id;
  } else {
    await db.prepare(`UPDATE insumo SET nome = ?, tipo = ?, embalagem = ?, unidade_ficha = ?, conteudo = ?, producao_propria = ?, fornecedor_id = ?, preco_unidade = ?,
      minimo_alerta = ?, controla_estoque = ?, controla_cmv = ? WHERE id = ?`).bind(...v, id).run();
    if (d.forn) await db.batch([
      db.prepare('INSERT OR IGNORE INTO insumo_fornecedor (insumo_id, fornecedor_id, principal) VALUES (?, ?, 0)').bind(id, d.forn),
      db.prepare('UPDATE insumo_fornecedor SET principal = CASE WHEN fornecedor_id = ? THEN 1 ELSE 0 END WHERE insumo_id = ?').bind(d.forn, id)]);
  }
  const r = await db.prepare(`${SELECT} WHERE i.id = ?`).bind(id).first();
  return json({ ok: true, item: formatar(r) }, 200);
}

/** Excluir: sem uso, apaga; com histórico (estoque, compras, fichas), só tira da lista (arquivado) para não quebrar os números. */
async function excluir(db, id) {
  const uso = await db.prepare(`SELECT (SELECT COUNT(*) FROM movimento_estoque WHERE insumo_id = ?1) + (SELECT COUNT(*) FROM ficha_tecnica WHERE insumo_id = ?1)
    + (SELECT COUNT(*) FROM item_compra WHERE insumo_id = ?1) + (SELECT COUNT(*) FROM ficha_producao WHERE insumo_id = ?1 OR ingrediente_id = ?1) AS n`).bind(id).first();
  if (uso.n > 0) { await db.prepare('UPDATE insumo SET ativo = 0 WHERE id = ?').bind(id).run(); return json({ ok: true, arquivado: true }); }
  await db.batch([db.prepare('DELETE FROM insumo_fornecedor WHERE insumo_id = ?').bind(id), db.prepare('DELETE FROM insumo WHERE id = ?').bind(id)]);
  return json({ ok: true, arquivado: false });
}

export async function rotearIngredientes(request, env, url) {
  const p = url.pathname, m = request.method;
  const k = p.match(/^\/api\/ingredientes(?:\/(\d+))?$/); if (!k) return null;
  if (!(await usuarioLogado(request, env))) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, id = k[1] ? Number(k[1]) : null;
  if (!id && m === 'GET') return listar(db, url);
  if (!id && m === 'POST' || id && m === 'PUT') {
    let c; try { c = (await request.json()) ?? {}; } catch { return erro('Corpo da requisição não é JSON'); }
    if (id && !(await db.prepare('SELECT 1 AS x FROM insumo WHERE id = ? AND ativo = 1').bind(id).first())) return erro('Ingrediente não encontrado.', 404);
    const r = lerIngrediente(c, { exigeGrupoFornecedor: !id }); if (r.erro) return erro(r.erro);
    const g = await gravar(db, r.d, id); return !id && g.status === 200 ? new Response(g.body, { status: 201, headers: g.headers }) : g;
  }
  if (id && m === 'DELETE') {
    if (!(await db.prepare('SELECT 1 AS x FROM insumo WHERE id = ? AND ativo = 1').bind(id).first())) return erro('Ingrediente não encontrado.', 404);
    return excluir(db, id);
  }
  return erro('Método não aceito.', 405);
}
