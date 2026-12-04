// Produção da casa (xarope, preparos, gelo…): entrada do insumo produzido no estoque.
// Se o insumo tiver ficha de produção (lote C), os ingredientes saem do estoque na mesma proporção.
/** Monta os comandos (não executa). quantidade em embalagens do insumo produzido. */
export async function comandosProducao(db, insumoId, quantidade, referencia, usuario) {
  const q = Number(quantidade); if (!(q > 0)) return [];
  const ops = [db.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, referencia, usuario) VALUES (?, 'producao', ?, ?, ?)").bind(insumoId, q, referencia, usuario ?? null)];
  let ficha = [];
  try {   // a tabela ficha_producao chega no lote C; antes disso, só a entrada
    const ins = await db.prepare('SELECT rendimento FROM insumo WHERE id = ?').bind(insumoId).first();
    const { results } = await db.prepare('SELECT f.ingrediente_id, f.quantidade, i.conteudo FROM ficha_producao f JOIN insumo i ON i.id = f.ingrediente_id WHERE f.insumo_id = ?').bind(insumoId).all();
    const rend = Number(ins?.rendimento) || 1;
    ficha = results.map((r) => ({ id: r.ingrediente_id, sai: (q / rend) * (r.quantidade / (r.conteudo || 1)) }));   // ficha em unidade de ficha → embalagens
  } catch { ficha = []; }
  for (const f of ficha) if (f.sai > 0) ops.push(db.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, motivo, referencia, usuario) VALUES (?, 'producao', ?, 'ingrediente da produção', ?, ?)").bind(f.id, -f.sai, referencia, usuario ?? null));
  return ops;
}

/** Desfaz uma produção sem apagar nada: lança o contrário de cada movimento da referência. */
export async function comandosDesfazer(db, referencia, usuario) {
  const { results } = await db.prepare("SELECT insumo_id, SUM(quantidade) AS q FROM movimento_estoque WHERE referencia = ? GROUP BY insumo_id").bind(referencia).all();
  return results.filter((r) => Math.abs(r.q) > 1e-9).map((r) => db.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, motivo, referencia, usuario) VALUES (?, 'ajuste', ?, 'produção desfeita', ?, ?)").bind(r.insumo_id, -r.q, referencia, usuario ?? null));
}
