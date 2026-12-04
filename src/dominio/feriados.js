// Calendário de feriados: nacionais, os que mudam com a Páscoa e os de Porto Alegre / RS. Puro: não usa banco.

const soma = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const dd = (ano, m, d) => `${ano}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher), em AAAA-MM-DD. */
export function pascoa(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return dd(ano, mes, dia);
}

/** Todos os feriados do ano: [{ data, nome, tipo }] em ordem. tipo: nacional | local | facultativo. */
export function feriadosDoAno(ano) {
  const p = pascoa(ano);
  const lista = [
    [dd(ano, 1, 1), 'Ano Novo', 'nacional'], [dd(ano, 2, 2), 'Nossa Senhora dos Navegantes (Porto Alegre)', 'local'],
    [soma(p, -48), 'Segunda de Carnaval', 'facultativo'], [soma(p, -47), 'Terça de Carnaval', 'facultativo'], [soma(p, -2), 'Sexta-feira Santa', 'nacional'],
    [dd(ano, 4, 21), 'Tiradentes', 'nacional'], [dd(ano, 5, 1), 'Dia do Trabalho', 'nacional'], [soma(p, 60), 'Corpus Christi', 'facultativo'],
    [dd(ano, 9, 7), 'Independência do Brasil', 'nacional'], [dd(ano, 9, 20), 'Revolução Farroupilha (RS)', 'local'],
    [dd(ano, 10, 12), 'Nossa Senhora Aparecida', 'nacional'], [dd(ano, 11, 2), 'Finados', 'nacional'], [dd(ano, 11, 15), 'Proclamação da República', 'nacional'],
    [dd(ano, 11, 20), 'Consciência Negra', 'nacional'], [dd(ano, 12, 24), 'Véspera de Natal', 'facultativo'], [dd(ano, 12, 25), 'Natal', 'nacional'], [dd(ano, 12, 31), 'Réveillon', 'facultativo'],
  ];
  return lista.map(([data, nome, tipo]) => ({ data, nome, tipo })).sort((a, b) => a.data.localeCompare(b.data));
}

/** Nome do feriado daquela data (AAAA-MM-DD) ou null. */
export function feriadoDe(iso) {
  const ano = Number(String(iso).slice(0, 4));
  return feriadosDoAno(ano).find((f) => f.data === iso) ?? null;
}

/** Os próximos `n` feriados a partir de `hoje` (inclusive). */
export function proximosFeriados(hoje, n = 8) {
  const ano = Number(hoje.slice(0, 4));
  return [...feriadosDoAno(ano), ...feriadosDoAno(ano + 1)].filter((f) => f.data >= hoje).slice(0, n);
}
