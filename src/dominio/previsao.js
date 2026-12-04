// Previsão de compras com feriados e dias de chuva: um multiplicador por dia da semana (terça … domingo, como em DIAS).
const SEMANA = [2, 3, 4, 5, 6, 0];   // getUTCDay de terça, quarta, quinta, sexta, sábado, domingo

export const PASSO = 25, MIN = -100, MAX = 300;

/** Percentual válido: inteiro, múltiplo de 25, de -100 a +300. */
export const percentualValido = (n) => Number.isInteger(n) && n % PASSO === 0 && n >= MIN && n <= MAX && n !== 0;

const soma = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

/**
 * Multiplicadores [terça … domingo] para a próxima ocorrência de cada dia a partir de `hoje` (AAAA-MM-DD).
 * `ajustes` = [{ data, percentual }]; dois ajustes no mesmo dia somam (feriado +25 e chuva -25 = 0). Nunca abaixo de 0.
 */
export function fatoresDaSemana(ajustes, hoje) {
  const porData = new Map();
  for (const a of ajustes ?? []) porData.set(a.data, (porData.get(a.data) ?? 0) + Number(a.percentual || 0));
  return SEMANA.map((dow) => {
    for (let k = 0; k < 7; k++) {
      const d = soma(hoje, k);
      if (new Date(d + 'T12:00:00Z').getUTCDay() === dow) return Math.max(0, 1 + (porData.get(d) ?? 0) / 100);
    }
    return 1;
  });
}
