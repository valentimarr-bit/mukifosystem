// Página inicial: previsão do tempo (3 dias, Porto Alegre) e quanto renderam as últimas 3 mesmas-dias-da-semana.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { diaDoTurno } from './venda.js';
import { feriadoDe, proximosFeriados } from './dominio/feriados.js';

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

/** Previsão dos próximos 3 dias (a partir de `hoje`) e o clima de cada dia passado (`historico[data]`). */
async function clima(hoje) {
  try {
    const r = await fetch(URL_CLIMA, { cf: { cacheTtl: 1800, cacheEverything: true } });
    if (!r.ok) return null;
    const d = (await r.json()).daily;
    const todos = d.time.map((dia, i) => ({ dia, ...descreverTempo(d.weather_code[i]), max: Math.round(d.temperature_2m_max[i]), min: Math.round(d.temperature_2m_min[i]), chuva: d.precipitation_probability_max?.[i] ?? null, mm: d.precipitation_sum?.[i] ?? null }));
    return { previsao: todos.filter((x) => x.dia >= hoje).slice(0, 3), historico: Object.fromEntries(todos.filter((x) => x.dia < hoje).map((x) => [x.dia, { icone: x.icone, texto: x.texto, max: x.max, mm: x.mm }])) };
  } catch { return null; }
}

/** Últimas 3 ocorrências do mesmo dia da semana de `hoje` (sem contar hoje). */
export async function ultimasSemanas(db, hoje, n = 3) {
  const datas = Array.from({ length: n }, (_, i) => 7 * (i + 1)).map((n) => { const [y, m, d] = hoje.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10); });
  const { results } = await db.prepare(`SELECT p.dia AS dia, COUNT(*) AS pedidos, COALESCE(SUM(p.total), 0) AS fat FROM pedido p WHERE ${VENDA} AND p.dia IN (${datas.map(() => '?').join(',')}) GROUP BY p.dia`).bind(...datas).all();
  const por = new Map(results.map((r) => [r.dia, r]));
  return datas.map((dia) => ({ dia, pedidos: por.get(dia)?.pedidos ?? 0, faturamento: Math.round((por.get(dia)?.fat ?? 0) * 100) / 100 }));
}

const brl = (n) => 'R$ ' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const NOME_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Mensagem de boas-vindas que muda a cada dia e comenta o que está acontecendo (puro: testável sem banco). */
export function montarInsight({ hoje, semanas, clima: tempo }) {
  const [y, m, d] = hoje.split('-').map(Number), dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(), nome = NOME_DIA[dow];
  const n = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  const pick = (lista) => lista[n % lista.length];
  const partes = [];
  const reais = (semanas ?? []).filter((x) => x.faturamento > 0);
  if (reais.length >= 2) {
    const media = reais.reduce((s, x) => s + x.faturamento, 0) / reais.length, ultima = semanas[0].faturamento;
    if (ultima > 0) {
      const pct = Math.round((ultima / media - 1) * 100);
      if (pct >= 5) partes.push(pick([`Na última ${nome} o bar fez ${brl(ultima)}, ${pct}% acima da média. Bora repetir!`, `${brl(ultima)} na última ${nome}: ${pct}% acima do normal. A equipe está voando!`]));
      else if (pct <= -5) partes.push(pick([`A última ${nome} foi ${brl(ultima)}, ${Math.abs(pct)}% abaixo da média. Hoje é dia de virar o jogo!`, `Última ${nome}: ${brl(ultima)}. Dá para passar disso: capricha no atendimento e puxa o combo!`]));
      else partes.push(`A última ${nome} fechou em ${brl(ultima)}, bem na média de ${brl(media)}. Hoje dá para passar!`);
    }
  }
  const prox = proximosFeriados(hoje, 1)[0];
  if (prox) {
    const dias = Math.round((Date.UTC(...prox.data.split('-').map((v, i) => (i === 1 ? Number(v) - 1 : Number(v)))) - Date.UTC(y, m - 1, d)) / 86400000);
    if (dias === 0) partes.push(`Hoje é feriado: ${prox.nome}. Casa cheia, prepare o estoque!`);
    else if (dias <= 7) partes.push(`${prox.nome} ${dias === 1 ? 'é amanhã' : 'é daqui a ' + dias + ' dias'}: dia de movimento diferente, confira o estoque.`);
  }
  const hojeTempo = tempo?.[0];
  if (hojeTempo) {
    if ((hojeTempo.chuva ?? 0) >= 60) partes.push(pick(['Chuva a caminho: capricha no delivery e no cantinho coberto.', 'Vem chuva por aí. Dia bom para caldo, petisco quente e delivery.']));
    else if (hojeTempo.max >= 30) partes.push(pick(['Calorão previsto: gelo de sobra e chope no ponto!', 'Dia quente: chope gelado e drink refrescante vão sair muito.']));
    else if (hojeTempo.max <= 14) partes.push(pick(['Frio na rua: sugira o prato quente e a dose para esquentar.', 'Dia frio: a cozinha vai ser a estrela hoje.']));
    else partes.push(pick(['Tempo bom: o povo sai de casa. Bora receber bem!', 'Clima agradável: boa noite para encher a casa.']));
  }
  const motiva = [['Fala, equipe! Vambora, força!', 'Cada pedido certo é um cliente que volta.'], ['Foco e sorriso: o resto a gente resolve.', 'Quem prepara antes serve melhor depois.'], ['Bora que hoje o bar é nosso!', 'Time unido atende rápido e sorrindo.'], ['Força, galera! Detalhe cuidado vira fama.', 'Organização hoje, tranquilidade na hora do aperto.']][n % 4];
  if (dow === 0 || dow === 1) partes.push(dow === 1 ? 'Segunda: dia de organizar a casa e fazer as compras para a semana.' : 'Domingo: fechar a semana com chave de ouro!');
  return { titulo: motiva[0], texto: [...partes.slice(0, 2), motiva[1]].join(' ') };
}

export async function rotearInicio(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  if (request.method !== 'GET' || url.pathname !== '/api/inicio/resumo') return null;
  const ver = eu.papel === 'superadmin' || ['desempenho', 'financeiro', 'caixa'].some((m) => eu.modulos?.includes(m));   // faturamento só para quem já vê números
  const hoje = diaDoTurno(), n = Math.min(12, Math.max(3, Number(url.searchParams.get('semanas')) || 6));
  const [tempo, semanas] = await Promise.all([clima(hoje), ver ? ultimasSemanas(env.DB, hoje, n) : null]);
  const semanasComTempo = semanas?.map((x) => ({ ...x, tempo: tempo?.historico?.[x.dia] ?? null, feriado: feriadoDe(x.dia)?.nome ?? null })) ?? null;
  return json({ dia: hoje, clima: tempo?.previsao ?? null, semanas: semanasComTempo, insight: montarInsight({ hoje, semanas: semanas?.slice(0, 3) ?? null, clima: tempo?.previsao ?? null }) });
}
