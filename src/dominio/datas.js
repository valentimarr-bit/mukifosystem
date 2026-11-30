// Faixas de data em UTC para filtrar colunas criado_em/quando sem funções no campo (o índice continua sendo usado).
// O dia de calendário é o de São Paulo (UTC−3): 00:00 local = 03:00 UTC. Horários no banco: 'AAAA-MM-DD HH:MM:SS' em UTC.
const somarUm = (d) => new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);

/** Primeiro instante (UTC) do dia de calendário d (inclusive). */
export const inicioDoDia = (d) => `${d} 03:00:00`;
/** Primeiro instante (UTC) do dia seguinte a d (exclusivo): use com "< ?". */
export const fimDoDia = (d) => `${somarUm(d)} 03:00:00`;
