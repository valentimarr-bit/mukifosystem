// Página inicial: previsão do tempo (3 dias, Porto Alegre) e quanto renderam as últimas 3 mesmas-dias-da-semana.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { diaDoTurno } from './venda.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const VENDA = "p.status NOT IN ('cancelado', 'aberta', 'aguardando_pagamento')";
const URL_CLIMA = 'https://api.open-meteo.com/v1/forecast?latitude=-30.03&longitude=-51.22&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=America%2FSao_Paulo&forecast_days=3';

/** Texto e ícone do código de tempo da Open-Meteo (WMO). */
export function descreverTempo(codigo) {
  const c = Number(codigo);
  if (c === 0) return { icone: '☀️', texto: 'Céu limpo' };
  if (c <= 2) return { icone: '🌤️', texto: 'Poucas nuvens' };
  if (c === 3) return { icone: '☁️', texto: 'Nublado' };
  if (c === 45 || c === 48) return { icone: '🌫️', texto: 'Neblina' };
  if (c >= 51 && c <= 57) return { icone: '🌦️', texto: 'Garoa' };
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return { icone: '🌧️', texto: 'Chuva' };
  if (c >= 71 && c <= 77) return { icone: '❄️', texto: 'Frio intenso' };
  if (c >= 95) return { icone: '⛈️', texto: 'Temporal' };
  return { icone: '🌡️', texto: 'Tempo variável' };
}

async function clima() {
  try {
    const r = await fetch(URL_CLIMA, { cf: { cacheTtl: 1800, cacheEverything: true } });
    if (!r.ok) return null;
    const d = (await r.json()).daily;
    return d.time.map((dia, i) => ({ dia, ...descreverTempo(d.weather_code[i]), max: Math.round(d.temperature_2m_max[i]), min: Math.round(d.temperature_2m_min[i]), chuva: d.precipitation_probability_max?.[i] ?? null }));
  } catch { return null; }
}

/** Últimas 3 ocorrências do mesmo dia da semana de `hoje` (sem contar hoje). */
export async function ultimasSemanas(db, hoje) {
  const datas = [7, 14, 21].map((n) => { const [y, m, d] = hoje.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10); });
  const { results } = await db.prepare(`SELECT p.dia AS dia, COUNT(*) AS pedidos, COALESCE(SUM(p.total), 0) AS fat FROM pedido p WHERE ${VENDA} AND p.dia IN (?, ?, ?) GROUP BY p.dia`).bind(...datas).all();
  const por = new Map(results.map((r) => [r.dia, r]));
  return datas.map((dia) => ({ dia, pedidos: por.get(dia)?.pedidos ?? 0, faturamento: Math.round((por.get(dia)?.fat ?? 0) * 100) / 100 }));
}

export async function rotearInicio(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  if (request.method !== 'GET' || url.pathname !== '/api/inicio/resumo') return null;
  const ver = eu.papel === 'superadmin' || ['desempenho', 'financeiro', 'caixa'].some((m) => eu.modulos?.includes(m));   // faturamento só para quem já vê números
  const hoje = diaDoTurno();
  const [tempo, semanas] = await Promise.all([clima(), ver ? ultimasSemanas(env.DB, hoje) : null]);
  return json({ dia: hoje, clima: tempo, semanas });
}
