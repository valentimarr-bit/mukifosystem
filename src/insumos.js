// Insumo por dentro (lote A): confiança e prazo de entrega, vários fornecedores (⭐ principal) e histórico de compras.
// Também a folga extra por confiança (só o Dono muda).
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { historicoCompras } from './dominio/compras.js';
import { FOLGA_CONFIANCA } from './dominio/estoque.js';

const erro = (m, s = 400) => json({ erro: m }, s);
export const CONFIANCAS = ['muito', 'razoavel', 'pouco'];
const corpo = async (r) => { try { return (await r.json()) ?? {}; } catch { return null; } };

/** Confiança: '' / null = herda (insumo) ou razoável (fornecedor). Devolve { v } ou { erro }. */
export function lerConfianca(v) {
  if (v === '' || v == null) return { v: null };
  return CONFIANCAS.includes(v) ? { v } : { erro: 'Confiança: muito, razoável ou pouco.' };
}
/** Prazo de entrega em dias inteiros de 0 a 60; vazio = sem prazo / herda. */
export function lerEntrega(v) {
  if (v === '' || v == null) return { v: null };
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 60 ? { v: n } : { erro: 'Prazo de entrega: dias de 0 a 60.' };
}

/** Folga extra por confiança (somada à folga geral). */
export async function lerFolgasConfianca(db) {
  const { results } = await db.prepare("SELECT chave, valor FROM configuracao WHERE chave LIKE 'folga_confianca_%'").all();
  const out = { ...FOLGA_CONFIANCA };
  for (const r of results) { const k = r.chave.replace('folga_confianca_', ''), n = Number(r.valor); if (k in out && Number.isFinite(n)) out[k] = n; }
  return out;
}

/** Fornecedores do insumo: os da tabela + o principal de insumo.fornecedor_id (banco novo, antes do vínculo existir). */
async function fornecedoresDo(db, i) {
  const { results } = await db.prepare(`SELECT f.id, f.nome, f.confianca, f.entrega_dias, f.ativo, x.principal FROM insumo_fornecedor x
    JOIN fornecedor f ON f.id = x.fornecedor_id WHERE x.insumo_id = ? ORDER BY x.principal DESC, f.nome COLLATE NOCASE`).bind(i.id).all();
  const lista = results.map((f) => ({ ...f, principal: f.id === i.fornecedor_id }));
  if (i.fornecedor_id && !lista.some((f) => f.id === i.fornecedor_id)) {
    const f = await db.prepare('SELECT id, nome, confianca, entrega_dias, ativo FROM fornecedor WHERE id = ?').bind(i.fornecedor_id).first();
    if (f) lista.unshift({ ...f, principal: true });
  }
  return lista;
}

/** Nomes do texto antigo "outros fornecedores" que não viraram vínculo (para não sumir nada). */
const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
function outrosSemVinculo(texto, lista) {
  const tem = new Set(lista.map((f) => semAcento(f.nome)));
  return String(texto ?? '').split(';').map((t) => t.trim()).filter((t) => t && !tem.has(semAcento(t)));
}

/** Banco montado do zero (seed depois das migrações): liga na hora os nomes do texto antigo que são fornecedores cadastrados. */
async function ligarOutros(db, i) {
  const nomes = String(i.outros_fornecedores ?? '').split(';').map(semAcento).filter(Boolean); if (!nomes.length) return;
  const { results } = await db.prepare('SELECT id, nome FROM fornecedor').all();
  const ops = results.filter((f) => nomes.includes(semAcento(f.nome)) && f.id !== i.fornecedor_id)
    .map((f) => db.prepare('INSERT OR IGNORE INTO insumo_fornecedor (insumo_id, fornecedor_id, principal) VALUES (?, ?, 0)').bind(i.id, f.id));
  if (ops.length) await db.batch(ops);
}

async function detalhe(db, id) {
  const i = await db.prepare(`SELECT i.id, i.nome, i.embalagem, i.tipo, i.confianca, i.entrega_dias, i.fornecedor_id, i.outros_fornecedores,
      f.nome AS fornecedor, f.confianca AS fornecedor_confianca, f.entrega_dias AS fornecedor_entrega
    FROM insumo i LEFT JOIN fornecedor f ON f.id = i.fornecedor_id WHERE i.id = ?`).bind(id).first();
  if (!i) return null;
  await ligarOutros(db, i);
  const fornecedores = await fornecedoresDo(db, i);
  return {
    id: i.id, nome: i.nome, embalagem: i.embalagem, tipo: i.tipo,
    confianca: i.confianca, entrega_dias: i.entrega_dias,
    herdado: { fornecedor: i.fornecedor, confianca: i.fornecedor_confianca, entrega_dias: i.fornecedor_entrega },
    efetivo: { confianca: i.confianca ?? i.fornecedor_confianca ?? null, entrega_dias: i.entrega_dias ?? i.fornecedor_entrega ?? null },
    fornecedores, outros_texto: outrosSemVinculo(i.outros_fornecedores, fornecedores),
    folgas: await lerFolgasConfianca(db),
    producao: await fichaProducao(db, id),
  };
}

/** Ficha de produção (lote C2): quanto rende uma receita e os ingredientes (na unidade de ficha de cada um). */
async function fichaProducao(db, id) {
  try {
    const ins = await db.prepare('SELECT rendimento, producao_propria FROM insumo WHERE id = ?').bind(id).first();
    const { results } = await db.prepare('SELECT f.ingrediente_id AS insumo_id, i.nome, i.unidade_ficha AS unidade, f.quantidade FROM ficha_producao f JOIN insumo i ON i.id = f.ingrediente_id WHERE f.insumo_id = ? ORDER BY i.nome').bind(id).all();
    return { propria: !!ins?.producao_propria, rendimento: ins?.rendimento ?? null, ingredientes: results };
  } catch { return null; }
}

async function salvarFichaProducao(db, id, c) {
  const rend = c.rendimento === '' || c.rendimento == null ? null : Number(String(c.rendimento).replace(',', '.'));
  if (rend !== null && !(rend > 0 && rend < 10000)) return erro('Rendimento: quanto sai de uma receita (maior que zero).');
  const ings = Array.isArray(c.ingredientes) ? c.ingredientes : [];
  const linhas = [];
  for (const g of ings) {
    const iid = Number(g?.insumo_id), q = Number(String(g?.quantidade ?? '').replace(',', '.'));
    if (!Number.isInteger(iid) || iid === id) return erro('Ingrediente inválido.');
    if (!(q > 0 && q < 1e6)) return erro('Quantidade do ingrediente inválida.');
    if (!(await db.prepare('SELECT 1 AS x FROM insumo WHERE id = ?').bind(iid).first())) return erro('Ingrediente não encontrado.', 404);
    linhas.push([iid, q]);
  }
  await db.batch([db.prepare('UPDATE insumo SET rendimento = ? WHERE id = ?').bind(rend, id), db.prepare('DELETE FROM ficha_producao WHERE insumo_id = ?').bind(id),
    ...linhas.map(([iid, q]) => db.prepare('INSERT OR REPLACE INTO ficha_producao (insumo_id, ingrediente_id, quantidade) VALUES (?, ?, ?)').bind(id, iid, q))]);
  return json({ ok: true, ...(await detalhe(db, id)) });
}

/** Define o principal: atualiza insumo.fornecedor_id e a tabela (os dois andam juntos). */
async function definirPrincipal(db, insumoId, fornecedorId) {
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO insumo_fornecedor (insumo_id, fornecedor_id, principal) VALUES (?, ?, 0)').bind(insumoId, fornecedorId),
    db.prepare('UPDATE insumo_fornecedor SET principal = CASE WHEN fornecedor_id = ? THEN 1 ELSE 0 END WHERE insumo_id = ?').bind(fornecedorId, insumoId),
    db.prepare('UPDATE insumo SET fornecedor_id = ? WHERE id = ?').bind(fornecedorId, insumoId),
  ]);
}

async function compras(db, id, url) {
  const meses = Math.min(36, Math.max(1, Number(url.searchParams.get('meses')) || 6));
  const { results } = await db.prepare(`SELECT c.data, f.nome AS fornecedor, ic.quantidade, ic.valor_pago FROM item_compra ic
    JOIN compra c ON c.id = ic.compra_id LEFT JOIN fornecedor f ON f.id = c.fornecedor_id
    WHERE ic.insumo_id = ? AND c.data >= date('now', ?) ORDER BY c.data, c.id, ic.id`).bind(id, `-${meses} months`).all();
  const h = historicoCompras(results, { agrupar: url.searchParams.get('todas') !== '1' });
  return json({ meses, ...h });
}

export async function rotearInsumos(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname;
  if (p === '/api/estoque/folgas') {
    if (m === 'GET') return json({ folgas: await lerFolgasConfianca(db) });
    if (m !== 'PUT') return erro('Método não aceito.', 405);
    if (eu.papel !== 'superadmin') return erro('Só o Dono muda a folga por confiança.', 403);
    const c = await corpo(request); if (!c) return erro('Corpo da requisição não é JSON');
    const ops = [];
    for (const k of CONFIANCAS) {
      if (c[k] === undefined) continue;
      const n = Number(String(c[k]).replace(',', '.')) / 100;   // a tela manda em pontos percentuais
      if (!(n >= 0 && n <= 1)) return erro('Folga extra: de 0 a 100%.');
      ops.push(db.prepare('INSERT INTO configuracao (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor').bind(`folga_confianca_${k}`, String(n)));
    }
    if (ops.length) await db.batch(ops);
    return json({ ok: true, folgas: await lerFolgasConfianca(db) });
  }
  let k = p.match(/^\/api\/insumos\/(\d+)(?:\/(compras|fornecedores|producao)(?:\/(\d+)(?:\/(principal))?)?)?$/);
  if (!k) return null;
  const id = Number(k[1]), parte = k[2], fid = k[3] ? Number(k[3]) : null;
  const ins = await db.prepare('SELECT id, fornecedor_id FROM insumo WHERE id = ?').bind(id).first();
  if (!ins) return erro('Item não encontrado.', 404);
  if (!parte) {
    if (m === 'GET') return json(await detalhe(db, id));
    if (m !== 'PUT') return erro('Método não aceito.', 405);
    const c = await corpo(request); if (!c) return erro('Corpo da requisição não é JSON');
    const conf = lerConfianca(c.confianca), ent = lerEntrega(c.entrega_dias);
    if (conf.erro) return erro(conf.erro); if (ent.erro) return erro(ent.erro);
    await db.prepare('UPDATE insumo SET confianca = ?, entrega_dias = ? WHERE id = ?').bind(conf.v, ent.v, id).run();
    return json({ ok: true, ...(await detalhe(db, id)) });
  }
  if (parte === 'compras') return m === 'GET' ? compras(db, id, url) : erro('Método não aceito.', 405);
  if (parte === 'producao') { if (m !== 'PUT') return erro('Método não aceito.', 405); const c = await corpo(request); return c ? salvarFichaProducao(db, id, c) : erro('Corpo da requisição não é JSON'); }
  // fornecedores do insumo
  if (!fid && m === 'POST') {
    const c = await corpo(request); if (!c) return erro('Corpo da requisição não é JSON');
    const f = await db.prepare('SELECT id FROM fornecedor WHERE id = ?').bind(Number(c.fornecedor_id)).first();
    if (!f) return erro('Fornecedor não encontrado.', 404);
    if (c.principal || !ins.fornecedor_id) await definirPrincipal(db, id, f.id);   // o primeiro fornecedor já vira o principal
    else await db.prepare('INSERT OR IGNORE INTO insumo_fornecedor (insumo_id, fornecedor_id, principal) VALUES (?, ?, 0)').bind(id, f.id).run();
    return json({ ok: true, ...(await detalhe(db, id)) }, 201);
  }
  if (fid && k[4] === 'principal' && m === 'PUT') {
    if (!(await db.prepare('SELECT 1 AS x FROM fornecedor WHERE id = ?').bind(fid).first())) return erro('Fornecedor não encontrado.', 404);
    await definirPrincipal(db, id, fid);
    return json({ ok: true, ...(await detalhe(db, id)) });
  }
  if (fid && !k[4] && m === 'DELETE') {
    if (ins.fornecedor_id === fid) return erro('Esse é o principal. Escolha outro ⭐ principal antes de tirar.', 409);
    await db.prepare('DELETE FROM insumo_fornecedor WHERE insumo_id = ? AND fornecedor_id = ?').bind(id, fid).run();
    return json({ ok: true, ...(await detalhe(db, id)) });
  }
  return erro('Método não aceito.', 405);
}
