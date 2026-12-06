// Perdas do estoque: registrar (quebrou, venceu, derramou...) e o relatório "o que saiu a mais do que a venda explica" + CMV.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { periodo } from './desempenho.js';
import { diaDoTurno } from './venda.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const r2 = (n) => Math.round(n * 100) / 100;
const somar = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const MOTIVOS = ['quebrou', 'venceu', 'derramou', 'erro de preparo', 'cortesia', 'outro'];
/** Referência de CMV (custo dos ingredientes ÷ preço de venda) para destacar o que está caro. Decisão provisória: 35%. */
export const CMV_REFERENCIA = 35;
const preco = (i) => i.preco_unidade ?? i.preco_referencia ?? null;
const corpo = async (r) => { try { return (await r.json()) ?? {}; } catch { return null; } };

/** Registra uma perda: sai do estoque (movimento 'perda'), com o custo na hora, e o motivo fica guardado. */
export async function registrarPerda(db, { insumo_id, insumo, quantidade, motivo, obs, usuario }) {
  const q = Number(quantidade);
  if (!(q > 0) || !Number.isFinite(q)) return { erro: 'Diga quanto se perdeu (maior que zero).' };
  const m = MOTIVOS.includes(motivo) ? motivo : 'outro';
  const i = insumo_id ? await db.prepare('SELECT * FROM insumo WHERE id = ?').bind(insumo_id).first() : await db.prepare('SELECT * FROM insumo WHERE nome = ?').bind(insumo ?? '').first();
  if (!i) return { erro: 'Item não encontrado.' };
  const p = preco(i);
  const nota = String(obs ?? '').trim().slice(0, 200);
  await db.prepare(`INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, custo, motivo, usuario) VALUES (?, 'perda', ?, ?, ?, ?)`)
    .bind(i.id, -q, p == null ? null : r2(-q * p), nota ? `${m}: ${nota}` : m, usuario ?? null).run();
  return { ok: true, insumo: i.nome, quantidade: q, motivo: m, custo: p == null ? null : r2(q * p) };
}

/**
 * Relatório do período: por item, o que a venda explica (teórico, pela ficha) × perdas registradas × diferença na contagem.
 * "Fora do esperado" = perdas + o que sumiu na contagem, em % do teórico.
 */
export async function relatorioPerdas(db, de, ate) {
  const q = (sql, ...b) => db.prepare(sql).bind(...b).all().then((r) => r.results);
  const [mov, insumos, recentes, per] = await Promise.all([
    q(`SELECT insumo_id, tipo, SUM(quantidade) AS qtd, SUM(custo) AS custo FROM movimento_estoque
       WHERE tipo IN ('venda', 'perda', 'diferenca_contagem') AND date(datetime(criado_em, '-12 hours')) BETWEEN ? AND ? GROUP BY insumo_id, tipo`, de, ate),
    q('SELECT id, nome, embalagem, preco_unidade, preco_referencia FROM insumo'),
    q(`SELECT m.id, m.criado_em, i.nome AS insumo, i.embalagem, -m.quantidade AS quantidade, -m.custo AS custo, m.motivo, m.usuario FROM movimento_estoque m JOIN insumo i ON i.id = m.insumo_id
       WHERE m.tipo = 'perda' AND date(datetime(m.criado_em, '-12 hours')) BETWEEN ? AND ? ORDER BY m.id DESC LIMIT 30`, de, ate),
    periodo(db, de, ate),
  ]);
  const porId = new Map(insumos.map((i) => [i.id, i]));
  const linhas = new Map();
  for (const m of mov) {
    const i = porId.get(m.insumo_id); if (!i) continue;
    const l = linhas.get(i.id) ?? { insumo: i.nome, embalagem: i.embalagem, teorico: 0, perda: 0, contagem: 0, teorico_valor: 0, perda_valor: 0, contagem_valor: 0 };
    const p = preco(i), valor = m.custo != null ? m.custo : p != null ? m.qtd * p : 0;
    if (m.tipo === 'venda') { l.teorico += -m.qtd; l.teorico_valor += -(p != null ? m.qtd * p : 0); }
    else if (m.tipo === 'perda') { l.perda += -m.qtd; l.perda_valor += -valor; }
    else { l.contagem += m.qtd; l.contagem_valor += valor; }   // negativo = sumiu; positivo = sobrou
    linhas.set(i.id, l);
  }
  const itens = [...linhas.values()].map((l) => {
    const fora = l.perda - Math.min(0, l.contagem), foraValor = l.perda_valor - Math.min(0, l.contagem_valor);
    return { ...l, teorico: r2(l.teorico), perda: r2(l.perda), contagem: r2(l.contagem), teorico_valor: r2(l.teorico_valor), perda_valor: r2(l.perda_valor), contagem_valor: r2(l.contagem_valor),
      fora: r2(fora), fora_valor: r2(foraValor), fora_pct: l.teorico > 0 ? Math.round((fora / l.teorico) * 1000) / 10 : null };
  }).filter((l) => l.teorico || l.perda || l.contagem).sort((a, b) => b.fora_valor - a.fora_valor || b.teorico_valor - a.teorico_valor);
  const motivos = new Map();
  for (const r of await q(`SELECT COALESCE(NULLIF(trim(CASE WHEN instr(motivo, ':') > 0 THEN substr(motivo, 1, instr(motivo, ':') - 1) ELSE motivo END), ''), 'outro') AS m, COUNT(*) AS n, COALESCE(SUM(-custo), 0) AS valor
      FROM movimento_estoque WHERE tipo = 'perda' AND date(datetime(criado_em, '-12 hours')) BETWEEN ? AND ? GROUP BY m`, de, ate)) motivos.set(r.m, { motivo: r.m, registros: r.n, valor: r2(r.valor) });
  const comCusto = per.cmv + per.lucro_bruto;
  const prods = per.produtos.filter((p) => p.cmv > 0 && p.fat > 0).map((p) => ({ nome: p.nome, qtd: p.qtd, fat: p.fat, cmv: p.cmv, cmv_pct: Math.round((p.cmv / p.fat) * 1000) / 10 }));
  const soma = (k) => r2(itens.reduce((t, x) => t + x[k], 0));
  return {
    de, ate, referencia_cmv_pct: CMV_REFERENCIA,
    totais: { teorico_valor: soma('teorico_valor'), perda_valor: soma('perda_valor'), sumiu_valor: r2(-itens.reduce((t, x) => t + Math.min(0, x.contagem_valor), 0)), fora_valor: soma('fora_valor'),
      fora_pct: soma('teorico_valor') > 0 ? Math.round((soma('fora_valor') / soma('teorico_valor')) * 1000) / 10 : null },
    cmv: { total: per.cmv, faturamento_com_ficha: r2(comCusto), pct: comCusto ? Math.round((per.cmv / comCusto) * 1000) / 10 : null, lucro_bruto: per.lucro_bruto, cobertura_ficha_pct: per.cobertura_ficha_pct },
    produtos_caros: prods.filter((p) => p.cmv_pct > CMV_REFERENCIA && p.qtd >= 3).sort((a, b) => b.cmv_pct - a.cmv_pct).slice(0, 10),
    produtos_baratos: prods.filter((p) => p.qtd >= 3).sort((a, b) => a.cmv_pct - b.cmv_pct).slice(0, 5),
    motivos: [...motivos.values()].sort((a, b) => b.valor - a.valor), itens: itens.slice(0, 60), recentes,
  };
}

export async function rotearPerdas(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  const m = request.method;
  if (m === 'GET') {
    const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '');
    let ate = ok(url.searchParams.get('ate')) ? url.searchParams.get('ate') : diaDoTurno();
    let de = ok(url.searchParams.get('de')) ? url.searchParams.get('de') : somar(ate, -6);
    if (de > ate) [de, ate] = [ate, de];
    if (Math.round((new Date(ate) - new Date(de)) / 864e5) > 365) return erro('Escolha no máximo 1 ano.');
    return json({ ...(await relatorioPerdas(env.DB, de, ate)), motivos_lista: MOTIVOS });
  }
  if (m === 'POST') {
    const b = await corpo(request); if (!b) return erro('Pedido inválido');
    const r = await registrarPerda(env.DB, { ...b, usuario: eu.nome ?? eu.usuario ?? null });
    return r.erro ? erro(r.erro) : json(r, 201);
  }
  return erro('Método não aceito', 405);
}
