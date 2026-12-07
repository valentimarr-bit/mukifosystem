// Página inicial: previsão do tempo (3 dias, Porto Alegre) e quanto renderam as últimas 3 mesmas-dias-da-semana.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { diaDoTurno } from './venda.js';
import { proximosFeriados } from './dominio/feriados.js';
import { marcasDoDia, feriadoValido, lerCalendario } from './dominio/calendario.js';
import { carregarCalendario } from './previsao.js';
import { periodo } from './desempenho.js';
import { sugerirPromocoes, comentarioFaturamento } from './promocoes.js';
import { calcularSugestoes, rotearSugestoes } from './sugestoes.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const VENDA = "p.status NOT IN ('cancelado', 'aberta', 'aguardando_pagamento')";
// Rua Mariante 627, Rio Branco, Porto Alegre (coordenadas aproximadas). Dá para ajustar com os segredos CLIMA_LAT e CLIMA_LON.
const LAT = -30.0290, LON = -51.2085;
const urlClima = (env) => `https://api.open-meteo.com/v1/forecast?latitude=${Number(env?.CLIMA_LAT) || LAT}&longitude=${Number(env?.CLIMA_LON) || LON}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum&timezone=America%2FSao_Paulo&past_days=84&forecast_days=3`;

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
async function clima(hoje, env) {
  try {
    const r = await fetch(urlClima(env), { cf: { cacheTtl: 1800, cacheEverything: true } });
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

const somarDia = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const cacheAnalise = new Map();   // 10 minutos por dia: a análise de 56 dias é pesada e não muda a cada abertura

/** Faturamento do mês até ontem, o mesmo trecho do mês passado e de um ano atrás, e o melhor mesmo-dia-da-semana das últimas semanas. */
async function faturamentoAnterior(db, hoje, dias) {
  const [y, m, d] = hoje.split('-').map(Number);
  const soma = async (de, ate) => (de > ate ? 0 : (await db.prepare(`SELECT COALESCE(SUM(p.total), 0) AS f FROM pedido p WHERE ${VENDA} AND p.dia BETWEEN ? AND ?`).bind(de, ate).first())?.f ?? 0);
  const pad = (n) => String(n).padStart(2, '0');
  const trecho = (ano, mes) => { const ult = new Date(Date.UTC(ano, mes, 0)).getUTCDate(), fim = Math.min(d - 1, ult); return [`${ano}-${pad(mes)}-01`, `${ano}-${pad(mes)}-${pad(Math.max(fim, 0))}`]; };
  const [mp, ma] = m === 1 ? [y - 1, 12] : [y, m - 1];
  const [mes, ant, ano] = d > 1 ? await Promise.all([soma(`${y}-${pad(m)}-01`, somarDia(hoje, -1)), soma(...trecho(mp, ma)), soma(...trecho(y - 1, m))]) : [0, 0, 0];
  const dowHoje = new Date(hoje + 'T12:00:00Z').getUTCDay();
  const iguais = (dias ?? []).filter((x) => x.fat > 0 && x.dia < hoje && new Date(x.dia + 'T12:00:00Z').getUTCDay() === dowHoje).sort((a, b) => b.fat - a.fat);
  return { hoje, mes, mesAnterior: ant, anoAnterior: ano, melhor: iguais[0] ? { dia: iguais[0].dia, fat: iguais[0].fat } : null };
}

async function analise(db, hoje, tempo) {
  const k = hoje, c = cacheAnalise.get(k);
  if (c && Date.now() - c.em < 600000) return c.v;
  const per = await periodo(db, somarDia(hoje, -56), somarDia(hoje, -1));
  const v = { per, ant: await faturamentoAnterior(db, hoje, per.dias) };
  // As ideias "antigas" (texto simples, sem botão): continuam valendo como comentários ao lado do motor novo.
  const antigas = sugerirPromocoes({ hoje, produtos: per.produtos, dias: per.dias, hora: per.hora, cobertura_ficha_pct: per.cobertura_ficha_pct, sem_ficha: per.sem_ficha, previsao: tempo?.previsao ?? [], historico: tempo?.historico ?? {} });
  try {   // motor novo: lucro estimado, elasticidade, janelas fracas, combos, comentários dos números e botão Implementar
    const novas = await calcularSugestoes(db, { hoje, de: somarDia(hoje, -56), ate: somarDia(hoje, -1), base: per, tempo });
    v.promocoes = juntarSugestoes(novas, antigas);
  } catch (e) {   // se o motor novo falhar, ficam só as ideias simples: o Início nunca fica sem sugestão
    console.log('sugestoes: ' + (e?.message ?? e));
    v.promocoes = antigas;
  }
  v.comentario = comentarioFaturamento(v.ant);
  cacheAnalise.set(k, { em: Date.now(), v }); if (cacheAnalise.size > 5) cacheAnalise.delete(cacheAnalise.keys().next().value);
  return v;
}

/**
 * Junta as sugestões do motor novo (com botão) com as ideias antigas (só texto), sem repetir assunto:
 * - ideia antiga sobre um produto que já tem sugestão com botão sai (o motor novo fez a conta completa e não pode haver conselho contraditório);
 * - o combo antigo sai se o motor novo já sugeriu um combo;
 * - calor, chuva e fichas técnicas: fica só uma versão (a nova, que é mais completa);
 * - título igual: fica o primeiro.
 * As antigas que sobram viram "comentários": aparecem depois das sugestões com botão e dos avisos.
 */
export function juntarSugestoes(novas = [], antigas = []) {
  const nomes = novas.flatMap((s) => (s.acao ? s.nomes ?? [] : []));
  const titulos = new Set(novas.map((s) => s.titulo));
  const temNova = (re) => novas.some((s) => re.test(s.titulo));
  const fica = antigas.filter((a) => {
    if (titulos.has(a.titulo)) return false;
    if (nomes.some((n) => n && a.titulo.includes(n))) return false;
    if (/Combo/.test(a.titulo) && novas.some((s) => s.tipo === 'combo')) return false;
    if (/Calor/.test(a.titulo) && temNova(/Calor/)) return false;
    if (/Chuva/.test(a.titulo) && temNova(/Chuva/)) return false;
    if (/fichas técnicas|Poucos dados/.test(a.titulo) && temNova(/fichas técnicas|Poucos dados/)) return false;
    if (/dia mais fraco/.test(a.titulo) && temNova(/mais fraco/)) return false;
    return true;
  }).map((a) => ({ ...a, id: 'antiga:' + a.titulo, comentario: true }));
  const comBotao = novas.filter((s) => s.acao), resto = novas.filter((s) => !s.acao);
  return [...comBotao, ...resto, ...fica];
}

const brl = (n) => 'R$ ' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const NOME_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];


// Frases por dia da semana (0 = domingo): quanto mais, menos repete. Escolhidas pelo dia do calendário.
const TITULOS = {
  0: ['Domingo de fechar com chave de ouro, {nome}!', 'Último dia da semana, {nome}: bora deixar a casa lembrada!', 'Domingo é dia de gratidão e casa organizada. Força, {nome}!', 'Fechar bem a semana começa agora, {nome}.', 'Domingo no Mukifo: sem pressa, mas com capricho!'],
  1: ['Segunda é dia de arrumar a casa, {nome}!', 'Bar fechado, cabeça aberta: hoje a gente organiza, {nome}.', 'Segunda de bastidor: o que se prepara hoje rende a semana toda!', 'Hora de repor, contar e planejar, {nome}. Quem organiza, voa!', 'Segunda: dia de compra e de pensar grande, {nome}.'],
  2: ['Terça: abrindo a semana com o pé direito, {nome}!', 'Bora aquecer os motores, {nome}: terça também enche!', 'Terça de casa tranquila e atendimento caprichado, {nome}.', 'Começo de semana é hora de fidelizar cliente, {nome}!', 'Terça no Mukifo: quem vem hoje é freguês de verdade.'],
  3: ['Quarta: metade do caminho, {nome}. Segura o ritmo!', 'Quarta-feira merece drink bem servido, {nome}!', 'Meio de semana, casa em movimento. Vambora, {nome}!', 'Quarta é dia de mostrar serviço, {nome}.', 'Quem atende bem na quarta, lota na sexta. Bora, {nome}!'],
  4: ['Quinta: a sexta já está batendo na porta, {nome}!', 'Quinta é a pré-sexta: estoque conferido e casa pronta, {nome}.', 'Hoje é dia de aquecer para o fim de semana, {nome}!', 'Quinta de compras e de preparar o terreno, {nome}.', 'Bora, {nome}: o fim de semana começa na quinta!'],
  5: ['SEXTOU, {nome}! Hoje o bar é palco!', 'Sexta no Mukifo: casa cheia, sorriso no rosto, {nome}!', 'É sexta, {nome}! Respira fundo e bora fazer história!', 'Dia de ouro, {nome}: capricho em cada copo e em cada prato!', 'Sexta é a nossa final de campeonato, {nome}. Vambora!'],
  6: ['Sábado é dia de lotar a casa, {nome}!', 'Sábado de casa cheia: equipe afinada e sorriso no rosto, {nome}!', 'Hoje é o grande jogo, {nome}. Bora vencer!', 'Sábado no Mukifo: é hora de brilhar, {nome}!', 'Sábado pede ritmo e carinho com o cliente, {nome}. Força!'],
};
const ELOGIOS = ['{nome}, nossa, como o teu trabalho tem sido bom! A casa sente.', 'Quero te dizer, {nome}: o teu capricho aparece em cada pedido. Obrigado!', '{nome}, é um prazer ter você na equipe. Dá para ver a dedicação!', 'Tá de parabéns, {nome}! O cliente percebe quando o time é bom.', '{nome}, o teu esforço faz o Mukifo ser o que é. Valeu demais!', 'Que bom ter você aqui, {nome}! Seu jeito de trabalhar faz diferença.', '{nome}, o teu trabalho está sendo muito bom. Continue assim!', 'Reconhecimento é importante: {nome}, você está mandando muito bem!'];
const FECHOS = ['Cada pedido certo é um cliente que volta.', 'Quem prepara antes serve melhor depois.', 'Time unido atende rápido e sorrindo.', 'Detalhe cuidado vira fama no bairro.', 'Um bom atendimento vale mais que qualquer promoção.', 'Organização hoje, tranquilidade na hora do aperto.', 'Cliente bem recebido volta e traz amigo.', 'Boteco bom é o que tem história e gente boa.', 'Limpo, rápido e simpático: a receita do sucesso.', 'Respira, sorri e serve. O resto flui.', 'A equipe que se ajuda não passa aperto.', 'Hoje a gente faz melhor do que ontem. Simples assim.'];

/** Mensagem de boas-vindas que muda a cada dia e comenta o que está acontecendo (puro: testável sem banco). */
export function montarInsight({ hoje, semanas, clima: tempo, nome: quem = '', calendario = lerCalendario(null) }) {
  const [y, m, d] = hoje.split('-').map(Number), dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(), nome = NOME_DIA[dow];
  const n = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  const pick = (lista) => lista[n % lista.length];
  const partes = [], masc = dow === 0 || dow === 6, naUlt = masc ? 'no último' : 'na última', aUlt = masc ? 'O último' : 'A última';
  const reais = (semanas ?? []).filter((x) => x.faturamento > 0);
  if (reais.length >= 2) {
    const media = reais.reduce((s, x) => s + x.faturamento, 0) / reais.length, ultima = semanas[0].faturamento;
    if (ultima > 0) {
      const pct = Math.round((ultima / media - 1) * 100);
      if (pct >= 5) partes.push(pick([`${naUlt[0].toUpperCase() + naUlt.slice(1)} ${nome} o bar fez ${brl(ultima)}, ${pct}% acima da média. Bora repetir!`, `${brl(ultima)} ${naUlt} ${nome}: ${pct}% acima do normal. A equipe está voando!`]));
      else if (pct <= -5) partes.push(pick([`${aUlt} ${nome} foi ${brl(ultima)}, ${Math.abs(pct)}% abaixo da média. Hoje é dia de virar o jogo!`, `${aUlt.slice(2)[0].toUpperCase() + aUlt.slice(3)} ${nome}: ${brl(ultima)}. Dá para passar disso: capricha no atendimento e puxa o combo!`]));
      else partes.push(`${aUlt} ${nome} fechou em ${brl(ultima)}, bem na média de ${brl(media)}. Hoje dá para passar!`);
    }
  }
  const prox = proximosFeriados(hoje, 30).find((f) => !calendario.feriados_desligados.includes(f.nome));   // só feriado que o gestor deixou valendo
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
  const primeiro = String(quem).trim().split(/\s+/)[0] || 'equipe';
  const titulo = TITULOS[dow][Math.floor(n / 7) % TITULOS[dow].length].replace('{nome}', primeiro);   // a mesma frase só volta depois de várias semanas
  const fecho = FECHOS[(n * 5 + dow) % FECHOS.length], elogio = ELOGIOS[(n * 3 + Math.floor(n / 7)) % ELOGIOS.length].replace('{nome}', primeiro);
  if (dow === 1) partes.push('Dia de organizar a casa e fazer as compras da semana.');
  if (dow === 0) partes.push('Fechar a semana com chave de ouro!');
  return { titulo, texto: [elogio, ...partes.slice(0, 2), fecho].join(' ') };
}

/** Meta do dia = média das mesmas semanas anteriores; medalha pelo quanto já foi alcançado; sequência de semanas crescendo. */
export function metaDoDia(semanas, vendidoHoje) {
  const reais = (semanas ?? []).filter((x) => x.faturamento > 0);
  if (reais.length < 2) return null;
  const meta = Math.round(reais.reduce((a, x) => a + x.faturamento, 0) / reais.length * 100) / 100;
  const pct = Math.round((vendidoHoje / meta) * 100);
  const medalha = pct >= 120 ? { icone: '🥇', texto: 'Dia de ouro! Passou 20% da meta' } : pct >= 100 ? { icone: '🥈', texto: 'Meta batida!' } : pct >= 50 ? { icone: '🥉', texto: 'Mais da metade da meta' } : null;
  let sequencia = 0;   // semanas seguidas, da mais recente para trás, em que cada uma vendeu mais que a anterior
  for (let i = 0; i < semanas.length - 1 && semanas[i].faturamento > semanas[i + 1].faturamento && semanas[i + 1].faturamento > 0; i++) sequencia++;
  return { meta, vendido: Math.round(vendidoHoje * 100) / 100, pct, medalha, sequencia };
}

const acrescentar = (insight, extra) => (extra ? { ...insight, texto: insight.texto + ' ' + extra } : insight);

export async function rotearInicio(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  const ver = eu.papel === 'superadmin' || ['desempenho', 'financeiro', 'caixa'].some((m) => eu.modulos?.includes(m));   // faturamento só para quem já vê números
  if (url.pathname.startsWith('/api/inicio/sugestoes/')) {
    return rotearSugestoes(request, env, url, async () => {
      if (!ver) return null;
      const hoje = diaDoTurno();
      return (await analise(env.DB, hoje, await clima(hoje, env))).promocoes;
    }, () => cacheAnalise.clear());
  }
  if (request.method !== 'GET' || url.pathname !== '/api/inicio/resumo') return null;
  const hoje = diaDoTurno(), n = Math.min(12, Math.max(3, Number(url.searchParams.get('semanas')) || 6));
  const [tempo, semanas] = await Promise.all([clima(hoje, env), ver ? ultimasSemanas(env.DB, hoje, n) : null]);
  let metaHoje = null;
  if (ver && semanas) { const v = await env.DB.prepare(`SELECT COALESCE(SUM(p.total), 0) AS fat FROM pedido p WHERE ${VENDA} AND p.dia = ?`).bind(hoje).first(); metaHoje = metaDoDia(semanas, v?.fat ?? 0); }
  const somaD = (iso, k) => { const [a, b, c] = iso.split('-').map(Number); return new Date(Date.UTC(a, b - 1, c + k)).toISOString().slice(0, 10); };
  const { cfg: cal, jogos } = await carregarCalendario(env.DB, somaD(hoje, -7 * 12 - 2), somaD(hoje, 7));
  // cada dia do comparativo leva as marcas: feriado, véspera de feriado ("a quinta bombou porque a sexta era feriado") e jogo da dupla
  const semanasComTempo = semanas?.map((x) => ({ ...x, tempo: tempo?.historico?.[x.dia] ?? null, feriado: feriadoValido(x.dia, cal)?.nome ?? null, marcas: marcasDoDia(x.dia, cal, jogos) })) ?? null;
  const climaComMarcas = tempo?.previsao?.map((c) => ({ ...c, marcas: c.dia ? marcasDoDia(c.dia, cal, jogos) : [] })) ?? null;
  let analiseAtual = null;
  if (ver) { try { analiseAtual = await analise(env.DB, hoje, tempo); } catch { analiseAtual = null; } }   // a análise nunca derruba o Início
  return json({ dia: hoje, clima: climaComMarcas, semanas: semanasComTempo, meta: metaHoje, insight: acrescentar(montarInsight({ hoje, semanas: semanas?.slice(0, 3) ?? null, clima: tempo?.previsao ?? null, nome: eu.nome, calendario: cal }), analiseAtual?.comentario), promocoes: analiseAtual?.promocoes ?? null });
}
