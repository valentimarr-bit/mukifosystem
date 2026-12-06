// Calendário do bar: feriados que o gestor escolheu, véspera de feriado e jogos da dupla Gre-Nal. Puro: não usa banco.
import { feriadosDoAno } from './feriados.js';

export const TIMES = { gremio: 'Grêmio', inter: 'Inter', grenal: 'Gre-Nal' };
const soma = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

/** Lê a configuração guardada (texto JSON); qualquer coisa estranha vira o padrão: todos os feriados valem e os jogos contam. */
export function lerCalendario(texto) {
  let c = null; try { c = JSON.parse(texto ?? ''); } catch { c = null; }
  const desl = Array.isArray(c?.feriados_desligados) ? c.feriados_desligados.filter((x) => typeof x === 'string') : [];
  return { feriados_desligados: desl, jogos: c?.jogos !== false };
}

/** Nomes de todos os feriados do calendário (servem de chave: a data muda de ano para ano, o nome não). */
export const nomesDeFeriados = () => feriadosDoAno(2026).map((f) => ({ nome: f.nome, tipo: f.tipo }));

/** Feriado que vale naquela data (respeitando os desligados) ou null. */
export function feriadoValido(iso, cfg) {
  const f = feriadosDoAno(Number(String(iso).slice(0, 4))).find((x) => x.data === iso);
  return f && !cfg.feriados_desligados.includes(f.nome) ? f : null;
}

/** Texto curto do jogo: "Gre-Nal 16:00", "Jogo do Inter x Bahia 21:30 (fora)". */
export function textoJogo(j) {
  const quem = j.time === 'grenal' ? 'Gre-Nal' : `Jogo do ${TIMES[j.time] ?? j.time}${j.adversario ? ' x ' + j.adversario : ''}`;
  return `${quem}${j.hora ? ' ' + j.hora : ''}${j.time !== 'grenal' && !j.em_casa ? ' (fora)' : ''}`;
}

/**
 * Marcas de um dia: feriado, véspera de feriado (o dia seguinte é feriado) e jogos.
 * Devolve [{ tipo: 'feriado'|'vespera'|'jogo', texto }]. `jogos` = jogos cadastrados (qualquer data; filtra aqui).
 */
export function marcasDoDia(iso, cfg, jogos = []) {
  const m = [];
  const f = feriadoValido(iso, cfg); if (f) m.push({ tipo: 'feriado', texto: `Feriado: ${f.nome}` });
  const amanha = feriadoValido(soma(iso, 1), cfg); if (amanha) m.push({ tipo: 'vespera', texto: `Véspera de feriado (${amanha.nome})` });
  if (cfg.jogos) for (const j of jogos) if (j.data === iso) m.push({ tipo: 'jogo', texto: textoJogo(j) });
  return m;
}

/** Avisos de compra para os próximos `dias` dias a partir de hoje (inclusive): só os dias que têm alguma marca. */
export function avisosDeCompra(hoje, cfg, jogos = [], dias = 7) {
  const out = [];
  for (let i = 0; i < dias; i++) { const d = soma(hoje, i), marcas = marcasDoDia(d, cfg, jogos); if (marcas.length) out.push({ data: d, em_dias: i, marcas }); }
  return out;
}

/** Confere um jogo enviado pela tela. Devolve { erro } ou o jogo limpo. */
export function validarJogo(c, hoje) {
  const data = String(c?.data ?? '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(data))) return { erro: 'Escolha a data do jogo.' };
  if (hoje && data < soma(hoje, -400)) return { erro: 'Data muito antiga.' };
  const hora = c?.hora ? String(c.hora) : null;
  if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return { erro: 'Hora inválida (use 21:30).' };
  if (!Object.hasOwn(TIMES, c?.time)) return { erro: 'Escolha: Grêmio, Inter ou Gre-Nal.' };
  const adversario = c.time === 'grenal' ? null : (String(c?.adversario ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || null);
  return { data, hora, time: c.time, adversario, em_casa: c?.em_casa === false ? 0 : 1 };
}
