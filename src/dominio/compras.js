// Histórico de compras de um insumo: variação de preço e agrupamento por mês. Funções puras.
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const r1 = (x) => Math.round((x + Number.EPSILON) * 10) / 10;
const pct = (de, para) => (de > 0 && para != null ? r1(((para - de) / de) * 100) : null);

/**
 * @param {{data:string, fornecedor:string|null, quantidade:number, valor_pago:number|null}[]} compras em ordem de data
 * @param {{agrupar?: boolean, limite?: number}} [op] agrupa por mês quando passa de `limite` (12) compras
 */
export function historicoCompras(compras, { agrupar = true, limite = 12 } = {}) {
  const linhas = compras.map((c) => ({ ...c, preco: c.valor_pago > 0 && c.quantidade > 0 ? r2(c.valor_pago / c.quantidade) : null }));
  let anterior = null;
  for (const l of linhas) { l.variacao = l.preco != null ? pct(anterior, l.preco) : null; if (l.preco != null) anterior = l.preco; }
  const comPreco = linhas.filter((l) => l.preco != null);
  const qtd = comPreco.reduce((s, l) => s + l.quantidade, 0), valor = comPreco.reduce((s, l) => s + l.valor_pago, 0);
  const resumo = {
    compras: linhas.length,
    quantidade: r2(linhas.reduce((s, l) => s + l.quantidade, 0)),
    preco_medio: qtd > 0 ? r2(valor / qtd) : null,   // médio ponderado pela quantidade
    primeiro_preco: comPreco[0]?.preco ?? null, ultimo_preco: comPreco.at(-1)?.preco ?? null,
    variacao_periodo: comPreco.length > 1 ? pct(comPreco[0].preco, comPreco.at(-1).preco) : null,
  };
  if (!agrupar || linhas.length <= limite) return { agrupado: false, resumo, linhas };
  const meses = new Map();
  for (const l of linhas) {
    const m = l.data.slice(0, 7);
    if (!meses.has(m)) meses.set(m, { mes: m, compras: 0, quantidade: 0, q_preco: 0, valor: 0 });
    const g = meses.get(m); g.compras++; g.quantidade += l.quantidade;
    if (l.preco != null) { g.q_preco += l.quantidade; g.valor += l.valor_pago; }
  }
  let ant = null;
  const grupos = [...meses.values()].map((g) => {
    const preco = g.q_preco > 0 ? r2(g.valor / g.q_preco) : null;
    const v = preco != null ? pct(ant, preco) : null; if (preco != null) ant = preco;
    return { mes: g.mes, compras: g.compras, quantidade: r2(g.quantidade), preco, variacao: v };
  });
  return { agrupado: true, resumo, linhas: grupos };
}
