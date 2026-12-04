// Adicionais e opcionais: regras puras (sem banco).
// grupos: [{ id, nome, minimo, maximo, opcoes: [{ produto_id, nome, preco, disponivel }] }]

/** Grupos que o cliente vê: só opções disponíveis. Devolve null se um grupo obrigatório ficou sem opção (o produto sai do cardápio). */
export function gruposVisiveis(grupos) {
  const out = [];
  for (const g of grupos ?? []) {
    const opcoes = g.opcoes.filter((o) => o.disponivel !== false).map(({ disponivel, ...o }) => o);
    if (g.minimo > 0 && opcoes.length < g.minimo) return null;
    if (opcoes.length) out.push({ id: g.id, nome: g.nome, minimo: g.minimo, maximo: Math.max(g.minimo, g.maximo), opcoes });
  }
  return out;
}

/**
 * Confere a escolha do cliente/balcão. escolhidos: ids de produto (cada opção uma vez).
 * @returns {{erro:string} | {opcoes:{produto_id:number, nome:string, preco:number, grupo_id:number}[]}}
 */
export function validarEscolha(grupos, escolhidos) {
  const ids = [...new Set((escolhidos ?? []).map(Number))];
  const vis = gruposVisiveis(grupos);
  if (vis === null) return { erro: 'Esse produto está sem opção disponível agora.' };
  const opcoes = [];
  for (const id of ids) {
    const g = vis.find((x) => x.opcoes.some((o) => o.produto_id === id));
    if (!g) return { erro: 'Uma das opções escolhidas não está disponível.' };
    const o = g.opcoes.find((x) => x.produto_id === id);
    opcoes.push({ produto_id: id, nome: o.nome, preco: Number(o.preco) || 0, grupo_id: g.id });
  }
  for (const g of vis) {
    const n = opcoes.filter((o) => o.grupo_id === g.id).length;
    if (n < g.minimo) return { erro: `Escolha ${g.minimo === 1 ? 'uma opção' : g.minimo + ' opções'} em "${g.nome}".` };
    if (n > g.maximo) return { erro: `Em "${g.nome}" dá para escolher até ${g.maximo}.` };
  }
  return { opcoes };
}

/** Chave de uma linha (produto + opções em ordem) para juntar linhas iguais. */
export const chaveLinha = (produtoId, opcoes) => `${produtoId}|${[...(opcoes ?? [])].map(Number).sort((a, b) => a - b).join(',')}`;
