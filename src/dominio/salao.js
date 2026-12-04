// Salão: divisão da conta entre pessoas (em centavos, sem perder nem inventar dinheiro).
/** Divide `valor` (R$) em `pessoas` partes: as primeiras levam os centavos que sobram. Ex.: 100 ÷ 3 → 33,34 · 33,33 · 33,33. */
export function dividirConta(valor, pessoas) {
  const n = Number(pessoas), total = Math.round(Number(valor) * 100);
  if (!Number.isInteger(n) || n < 1 || n > 50) throw new Error('Divida entre 1 e 50 pessoas.');
  if (!Number.isFinite(total) || total < 0) throw new Error('Valor inválido.');
  const base = Math.floor(total / n), sobra = total % n;
  return Array.from({ length: n }, (_, i) => (base + (i < sobra ? 1 : 0)) / 100);
}
