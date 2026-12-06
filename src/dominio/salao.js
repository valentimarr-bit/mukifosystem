// Salão: divisão da conta entre pessoas (em centavos, sem perder nem inventar dinheiro).
/** Divide `valor` (R$) em `pessoas` partes: as primeiras levam os centavos que sobram. Ex.: 100 ÷ 3 → 33,34 · 33,33 · 33,33. */
export function dividirConta(valor, pessoas) {
  const n = Number(pessoas), total = Math.round(Number(valor) * 100);
  if (!Number.isInteger(n) || n < 1 || n > 50) throw new Error('Divida entre 1 e 50 pessoas.');
  if (!Number.isFinite(total) || total < 0) throw new Error('Valor inválido.');
  const base = Math.floor(total / n), sobra = total % n;
  return Array.from({ length: n }, (_, i) => (base + (i < sobra ? 1 : 0)) / 100);
}

// Mapa do salão: grade de colunas × linhas; cada mesa ocupa uma casa (x = coluna, y = linha, a partir de 1).
export const GRADE_PADRAO = { colunas: 6, linhas: 5 };
export const GRADE_MAX = 20;

/** Lê a grade guardada (texto JSON) com segurança; qualquer coisa estranha volta ao padrão. */
export function lerGrade(texto) {
  try {
    const g = JSON.parse(texto ?? '');
    const ok = (n) => Number.isInteger(n) && n >= 1 && n <= GRADE_MAX;
    if (ok(g?.colunas) && ok(g?.linhas)) return { colunas: g.colunas, linhas: g.linhas };
  } catch { /* volta ao padrão */ }
  return { ...GRADE_PADRAO };
}

/**
 * Confere o mapa enviado pelo gerente. `posicoes`: [{ id, x, y }] (x/y null = tira do mapa). `ids`: mesas ativas.
 * Devolve { erro } ou { colunas, linhas, posicoes } pronto para gravar. Duas mesas não podem dividir a mesma casa.
 */
export function validarMapa(corpo, ids) {
  const colunas = Number(corpo?.colunas), linhas = Number(corpo?.linhas);
  const ok = (n) => Number.isInteger(n) && n >= 1 && n <= GRADE_MAX;
  if (!ok(colunas) || !ok(linhas)) return { erro: `O salão vai de 1 a ${GRADE_MAX} colunas e de 1 a ${GRADE_MAX} linhas.` };
  if (!Array.isArray(corpo?.posicoes)) return { erro: 'Mande a posição das mesas.' };
  const validos = new Set(ids.map(Number)), vistos = new Set(), casas = new Set(), posicoes = [];
  for (const p of corpo.posicoes) {
    const id = Number(p?.id);
    if (!validos.has(id)) return { erro: 'Mesa não encontrada.' };
    if (vistos.has(id)) return { erro: 'Mesa repetida no mapa.' };
    vistos.add(id);
    if (p.x == null || p.y == null) { posicoes.push({ id, x: null, y: null }); continue; }
    const x = Number(p.x), y = Number(p.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 1 || y < 1 || x > colunas || y > linhas) return { erro: 'Tem mesa fora do salão. Aumente a grade ou mude a mesa de lugar.' };
    const casa = x + ',' + y;
    if (casas.has(casa)) return { erro: 'Duas mesas no mesmo lugar.' };
    casas.add(casa); posicoes.push({ id, x, y });
  }
  return { colunas, linhas, posicoes };
}
