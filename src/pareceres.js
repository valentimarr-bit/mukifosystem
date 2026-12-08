// Pareceres do Início: o que o passado mostra e ideias para os próximos dias, com números reais.
// Base: o faturamento de cada dia (vendas do app + histórico importado do caixa e dos relatórios),
// o horário de cada venda, o clima de cada dia (Open-Meteo) e o calendário (feriados, vésperas, jogos).
// O cálculo (montarPareceres) é puro; carregarPareceres só busca os dados.
import { feriadoValido, marcasDoDia } from './dominio/calendario.js';
import { carregarCalendario } from './previsao.js';

const VENDA = "p.status NOT IN ('cancelado', 'aberta', 'aguardando_pagamento')";
const DIA_MS = 864e5;
const somar = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * DIA_MS).toISOString().slice(0, 10);
const dow = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const NOME_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const NOME_DIAS = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const reais = (n) => 'R$ ' + Math.round(n).toLocaleString('pt-BR');
const pct = (n) => (n > 0 ? '+' : '') + Math.round(n) + '%';
const rel = (n) => (Math.round(n) === 0 ? 'o mesmo que o normal' : Math.abs(Math.round(n)) + (n > 0 ? '% a mais' : '% a menos'));   // "11% a menos"
const ddmm = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
const mediana = (l) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const media = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
const CHUVA_MM = 5, CALOR = 28, FRIO = 16;

/** Quanto o dia vendeu em relação ao "normal" do mesmo dia da semana (mediana das 4 semanas antes e 4 depois). */
function razoes(dias) {
  const por = new Map(dias.map((d) => [d.dia, d.fat]));
  const r = new Map();
  for (const d of dias) {
    if (!(d.fat > 0)) continue;
    const viz = [];
    for (const k of [-28, -21, -14, -7, 7, 14, 21, 28]) { const v = por.get(somar(d.dia, k)); if (v > 0) viz.push(v); }
    if (viz.length >= 3) r.set(d.dia, d.fat / mediana(viz));
  }
  return r;
}

/** Efeito médio (em %) de um grupo de dias, comparado ao normal do mesmo dia da semana. */
function efeito(r, filtro) {
  const l = [...r.entries()].filter(([dia]) => filtro(dia)).map(([, v]) => v);
  return l.length ? { n: l.length, pct: (mediana(l) - 1) * 100 } : null;
}

/** Normal de cada dia da semana nas últimas `semanas` semanas (mediana dos dias abertos, sem feriado). */
function normalPorDia(dias, hoje, cfg, semanas = 8) {
  const de = somar(hoje, -7 * semanas), base = Array.from({ length: 7 }, () => []), abertos = Array(7).fill(0), total = Array(7).fill(0);
  for (const d of dias) {
    if (d.dia < de || d.dia >= hoje) continue;
    const w = dow(d.dia); total[w]++;
    if (d.fat > 0) { abertos[w]++; if (!feriadoValido(d.dia, cfg)) base[w].push(d.fat); }
  }
  return base.map((l, w) => ({ valor: mediana(l) ?? 0, abre: total[w] ? abertos[w] / total[w] >= 0.5 : false }));
}

/** Monta os pareceres. dias: [{dia, fat, n, fat_n}] (n e fat_n só das vendas uma a uma, para o ticket); horas: [{hora, fat, n, dias}]. */
export function montarPareceres({ hoje, dias = [], horas = [], clima = {}, previsao = [], cfg, jogos = [] }) {
  const passado = [], futuro = [];
  const abertos = dias.filter((d) => d.fat > 0 && d.dia < hoje).sort((a, b) => a.dia.localeCompare(b.dia));
  if (abertos.length < 21) return { passado: [{ icone: '⏳', titulo: 'Ainda pouco histórico', texto: `São ${abertos.length} dias com vendas. Com pelo menos 3 semanas de dados os pareceres aparecem aqui.` }], futuro: [], previsao7: [] };
  const r = razoes(dias);
  const primeiro = abertos[0].dia;

  // ── PASSADO ────────────────────────────────────────────────────────────────
  // 1. Meses: total, melhor e pior (só meses completos), média por dia aberto.
  const meses = new Map();
  for (const d of abertos) { const k = d.dia.slice(0, 7); const m = meses.get(k) ?? { fat: 0, dias: 0, n: 0, fat_n: 0 }; m.fat += d.fat; m.dias++; m.n += d.n || 0; m.fat_n += d.fat_n || 0; meses.set(k, m); }
  const mesAtual = hoje.slice(0, 7), mesIni = primeiro.slice(0, 7);
  const completos = [...meses.entries()].filter(([k]) => k !== mesAtual && !(k === mesIni && primeiro.slice(8) > '03'));
  const doze = abertos.filter((d) => d.dia >= somar(hoje, -365));
  const tot12 = doze.reduce((s, d) => s + d.fat, 0);
  if (completos.length >= 2) {
    const ord = [...completos].sort((a, b) => b[1].fat - a[1].fat), [mk, mv] = ord[0], [pk, pv] = ord.at(-1);
    const nomeMes = (k) => MES[Number(k.slice(5)) - 1] + '/' + k.slice(2, 4);
    passado.push({ icone: '📆', titulo: `${reais(tot12)} nos últimos ${doze.length >= 300 ? '12 meses' : doze.length + ' dias abertos'}`,
      texto: `Média de ${reais(tot12 / doze.length)} por dia aberto. Melhor mês: ${nomeMes(mk)} (${reais(mv.fat)}, ${reais(mv.fat / mv.dias)} por dia). Mês mais fraco: ${nomeMes(pk)} (${reais(pv.fat)}, ${reais(pv.fat / pv.dias)} por dia) — ${Math.round((1 - pv.fat / mv.fat) * 100)}% abaixo do melhor.`,
      grafico: completos.map(([k, v]) => ({ rotulo: MES[Number(k.slice(5)) - 1].slice(0, 3), valor: Math.round(v.fat) })) });
  }

  // 2. Tendência: 90 dias contra os 90 anteriores (faturamento, nº de vendas e ticket).
  const janela = (de, ate) => { const l = abertos.filter((d) => d.dia >= de && d.dia < ate), ln = l.filter((d) => d.n > 0); return { fat: l.reduce((s, d) => s + d.fat, 0), n: ln.reduce((s, d) => s + d.n, 0), fat_n: ln.reduce((s, d) => s + (d.fat_n || 0), 0), dias: l.length, dias_n: ln.length }; };   // ticket e movimento só dos dias com venda uma a uma
  const a = janela(somar(hoje, -90), hoje), b = janela(somar(hoje, -180), somar(hoje, -90));
  if (a.dias >= 30 && b.dias >= 30) {
    const vf = (a.fat / a.dias / (b.fat / b.dias) - 1) * 100;
    const ta = a.dias_n >= 20 ? a.fat_n / a.n : null, tb = b.dias_n >= 20 ? b.fat_n / b.n : null, vt = ta && tb ? (ta / tb - 1) * 100 : null;
    const vn = a.dias_n >= 20 && b.dias_n >= 20 ? (a.n / a.dias_n / (b.n / b.dias_n) - 1) * 100 : null;
    const origem = vt == null || vn == null ? '' : Math.abs(vn) > Math.abs(vt) ? ` O que mais mudou foi o movimento (${pct(vn)} vendas por dia); o ticket médio variou ${pct(vt)} (${reais(ta)} por venda).` : ` O que mais mudou foi o ticket médio (${pct(vt)}, agora ${reais(ta)} por venda); o movimento variou ${pct(vn)}.`;
    passado.push({ icone: vf >= 0 ? '📈' : '📉', titulo: `Últimos 3 meses: ${pct(vf)} por dia contra os 3 anteriores`, texto: `${reais(a.fat / a.dias)} por dia aberto agora, contra ${reais(b.fat / b.dias)} antes.${origem}`, tom: vf >= 0 ? 'bom' : 'ruim' });
  }

  // 3. Últimas 2 semanas contra o normal: alerta de queda ou sinal de alta.
  const rec = [...r.entries()].filter(([dia]) => dia >= somar(hoje, -14) && dia < hoje).map(([, v]) => v);
  if (rec.length >= 5) {
    const v = (media(rec) - 1) * 100;
    if (Math.abs(v) >= 8) passado.push({ icone: v < 0 ? '⚠️' : '🔥', titulo: v < 0 ? `Últimas 2 semanas ${Math.round(-v)}% abaixo do normal` : `Últimas 2 semanas ${Math.round(v)}% acima do normal`,
      texto: v < 0 ? 'Comparando cada dia com o mesmo dia da semana das semanas ao redor. Vale olhar o que mudou: equipe, cardápio, preço, concorrência, clima ou obra na rua.' : 'Comparando cada dia com o mesmo dia da semana das semanas ao redor. Descubra o que está funcionando e repita.', tom: v < 0 ? 'ruim' : 'bom' });
  }

  // 4. Dias da semana: participação, média e o mais fraco.
  const sem = Array.from({ length: 7 }, (_, w) => { const l = doze.filter((d) => dow(d.dia) === w); return { w, fat: l.reduce((s, d) => s + d.fat, 0), dias: l.length, media: l.length ? l.reduce((s, d) => s + d.fat, 0) / l.length : 0 }; });
  const semanasBase = Math.max(1, Math.round(Math.min(365, (Date.parse(hoje) - Date.parse(doze[0]?.dia ?? hoje)) / DIA_MS) / 7));
  const abertosSem = sem.filter((s) => s.dias >= 4 && s.dias / semanasBase >= 0.6).sort((x, y) => y.fat - x.fat);   // só os dias em que a casa abre de costume
  if (abertosSem.length >= 3) {
    const top2 = abertosSem.slice(0, 2), part = (top2[0].fat + top2[1].fat) / tot12 * 100, fraco = [...abertosSem].sort((x, y) => x.media - y.media)[0];
    passado.push({ icone: '🗓️', titulo: `${NOME_DIA[top2[0].w][0].toUpperCase() + NOME_DIA[top2[0].w].slice(1)} e ${NOME_DIA[top2[1].w]} fazem ${Math.round(part)}% do dinheiro`,
      texto: abertosSem.map((s) => `${NOME_DIA[s.w].slice(0, 3)} ${reais(s.media)}`).join(' · ') + ` (média por dia aberto). O mais fraco é ${NOME_DIA[fraco.w]}: ${reais(fraco.media)}, ${Math.round((1 - fraco.media / top2[0].media) * 100)}% abaixo de ${NOME_DIA[top2[0].w]}.`,
      grafico: [0, 1, 2, 3, 4, 5, 6].map((w) => ({ rotulo: NOME_DIA[w].slice(0, 3), valor: Math.round(sem[w].media) })) });
    const seg = sem[1];
    if (seg.dias >= 3 && seg.dias / semanasBase < 0.6) passado.push({ icone: '🔑', titulo: `A casa abriu em ${seg.dias} segundas`, texto: `Média de ${reais(seg.media)} nessas segundas. Compare com o custo de abrir (equipe, luz, perdas) para decidir se vale abrir mais vezes — por exemplo, só em véspera de feriado ou com jogo.` });
  }

  // 5. Horários: pico, a janela de 3 horas que mais rende e o ticket por hora.
  const hs = horas.filter((h) => h.fat > 0);
  if (hs.length >= 4) {
    const ordem = (h) => (h < 9 ? h + 24 : h), th = hs.reduce((s, h) => s + h.fat, 0), seq = [...hs].sort((x, y) => ordem(x.hora) - ordem(y.hora));
    let melhor = null;
    for (let i = 0; i < seq.length; i++) { const j3 = seq.filter((h) => ordem(h.hora) >= ordem(seq[i].hora) && ordem(h.hora) < ordem(seq[i].hora) + 3); const f = j3.reduce((s, h) => s + h.fat, 0); if (!melhor || f > melhor.f) melhor = { de: seq[i].hora, f }; }
    const pico = [...hs].sort((x, y) => y.fat - x.fat)[0], h2 = (h) => String(h % 24).padStart(2, '0') + 'h';
    const tick = hs.filter((h) => h.n >= 30).map((h) => ({ ...h, t: h.fat / h.n })).sort((x, y) => y.t - x.t);
    passado.push({ icone: '🕘', titulo: `Das ${h2(melhor.de)} às ${h2(melhor.de + 3)} entra ${Math.round(melhor.f / th * 100)}% do dinheiro`,
      texto: `A hora mais forte é ${h2(pico.hora)} (${Math.round(pico.fat / th * 100)}% do faturamento).` + (tick.length >= 3 ? ` O ticket é maior às ${h2(tick[0].hora)} (${reais(tick[0].t)} por venda) e menor às ${h2(tick.at(-1).hora)} (${reais(tick.at(-1).t)}).` : ''),
      grafico: seq.map((h) => ({ rotulo: h2(h.hora), valor: Math.round(h.fat) })) });
  }

  // 6. Clima: chuva, calor e frio contra o normal do mesmo dia da semana.
  const temClima = (dia) => clima[dia] && clima[dia].max != null;
  const chuva = efeito(r, (d) => temClima(d) && clima[d].mm >= CHUVA_MM), seco = efeito(r, (d) => temClima(d) && (clima[d].mm ?? 0) < 1);
  const calor = efeito(r, (d) => temClima(d) && clima[d].max >= CALOR), frio = efeito(r, (d) => temClima(d) && clima[d].max <= FRIO);
  const partes = [];
  if (chuva && chuva.n >= 5) partes.push(`dia de chuva (${chuva.n} dias) vende ${rel(chuva.pct)}${seco && seco.n >= 5 ? `, dia seco ${rel(seco.pct)}` : ''}`);
  if (calor && calor.n >= 5) partes.push(`dia de ${CALOR}° ou mais (${calor.n} dias): ${rel(calor.pct)}`);
  if (frio && frio.n >= 5) partes.push(`dia frio, até ${FRIO}° (${frio.n} dias): ${rel(frio.pct)}`);
  if (partes.length) passado.push({ icone: '🌦️', titulo: 'Como o tempo mexe no caixa', texto: 'Comparando com o mesmo dia da semana: ' + partes.join('; ') + '.' });

  // 7. Feriados, vésperas e jogos.
  const fer = efeito(r, (d) => !!feriadoValido(d, cfg)), vesp = efeito(r, (d) => !feriadoValido(d, cfg) && !!feriadoValido(somar(d, 1), cfg));
  const diasJogo = new Set(jogos.map((j) => j.data)), jogo = efeito(r, (d) => diasJogo.has(d));
  const pf = [];
  if (fer && fer.n >= 2) pf.push(`feriado (${fer.n} dias): ${rel(fer.pct)}`);
  if (vesp && vesp.n >= 2) pf.push(`véspera de feriado (${vesp.n} dias): ${rel(vesp.pct)}`);
  if (jogo && jogo.n >= 3) pf.push(`dia de jogo da dupla (${jogo.n} dias): ${rel(jogo.pct)}`);
  if (pf.length) passado.push({ icone: '🎉', titulo: 'Feriados, vésperas e jogos', texto: 'Contra o mesmo dia da semana normal: ' + pf.join('; ') + '. Use isso para comprar e escalar a equipe.' });

  // 8. Recordes e concentração.
  const top = [...abertos].sort((x, y) => y.fat - x.fat), rec1 = top[0];
  const marcaRec = feriadoValido(somar(rec1.dia, 1), cfg) ? ` (véspera de ${feriadoValido(somar(rec1.dia, 1), cfg).nome})` : feriadoValido(rec1.dia, cfg) ? ` (${feriadoValido(rec1.dia, cfg).nome})` : diasJogo.has(rec1.dia) ? ' (dia de jogo)' : '';
  const dez = Math.max(1, Math.round(doze.length * 0.1)), parteTop = [...doze].sort((x, y) => y.fat - x.fat).slice(0, dez).reduce((s, d) => s + d.fat, 0) / (tot12 || 1) * 100;
  passado.push({ icone: '🏆', titulo: `Recorde: ${reais(rec1.fat)} em ${ddmm(rec1.dia)}/${rec1.dia.slice(2, 4)}`,
    texto: `Foi uma ${NOME_DIA[dow(rec1.dia)]}${marcaRec}. Os outros melhores: ${top.slice(1, 4).map((d) => `${ddmm(d.dia)} ${reais(d.fat)}`).join(', ')}. Os ${dez} melhores dias (10%) trouxeram ${Math.round(parteTop)}% do faturamento: noite boa não pode faltar produto nem gente.` });

  // ── FUTURO ─────────────────────────────────────────────────────────────────
  const normal = normalPorDia(dias, hoje, cfg);
  const fatorChuva = chuva && chuva.n >= 5 ? 1 + chuva.pct / 100 : 0.85, fatorCalor = calor && calor.n >= 5 ? 1 + calor.pct / 100 : 1.05;
  const fatorFer = fer && fer.n >= 2 ? 1 + fer.pct / 100 : 1 + (cfg.percentuais?.feriado ?? 0) / 100, fatorVesp = vesp && vesp.n >= 2 ? 1 + vesp.pct / 100 : 1 + (cfg.percentuais?.vespera ?? 0) / 100;
  const prevDia = new Map(previsao.map((p) => [p.dia, p]));
  const estimar = (dia) => {
    const n = normal[dow(dia)]; if (!n.abre || !n.valor) return { dia, valor: 0, fechado: true, motivos: [] };
    let v = n.valor; const motivos = [];
    if (feriadoValido(dia, cfg)) { v *= fatorFer; motivos.push(`feriado ${pct((fatorFer - 1) * 100)}`); }
    else if (feriadoValido(somar(dia, 1), cfg)) { v *= fatorVesp; motivos.push(`véspera ${pct((fatorVesp - 1) * 100)}`); }
    const p = prevDia.get(dia);
    if (p && ((p.mm ?? 0) >= CHUVA_MM || (p.chuva ?? 0) >= 70)) { v *= fatorChuva; motivos.push(`chuva ${pct((fatorChuva - 1) * 100)}`); }
    else if (p && p.max >= CALOR) { v *= fatorCalor; motivos.push(`calor ${pct((fatorCalor - 1) * 100)}`); }
    return { dia, valor: Math.round(v / 50) * 50, fechado: false, motivos, icone: p?.icone ?? null, max: p?.max ?? null };
  };
  const previsao7 = Array.from({ length: 7 }, (_, i) => estimar(somar(hoje, i)));
  const sem7 = previsao7.reduce((s, d) => s + d.valor, 0);
  if (sem7 > 0) futuro.push({ icone: '🔮', titulo: `Próximos 7 dias: cerca de ${reais(sem7)}`, texto: 'Pelo normal de cada dia da semana nas últimas 8 semanas, ajustado pela previsão do tempo e pelos feriados (com o efeito que eles tiveram aqui no passado). Use para comprar e escalar a equipe.', previsao: true });

  // Projeção do mês.
  const [y, m] = hoje.split('-').map(Number), fimMes = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const feito = dias.filter((d) => d.dia.slice(0, 7) === mesAtual && d.dia < hoje).reduce((s, d) => s + d.fat, 0);
  let resto = 0; for (let d = hoje; d <= fimMes; d = somar(d, 1)) resto += estimar(d).valor;
  const proj = feito + resto, mesAnoPassado = `${y - 1}-${String(m).padStart(2, '0')}`, mAnt = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  const fatMes = (k) => dias.filter((d) => d.dia.slice(0, 7) === k).reduce((s, d) => s + d.fat, 0);
  const comp = [];
  const fAno = fatMes(mesAnoPassado), fAnt = fatMes(mAnt);
  const anoCompleto = fAno > 0 && dias.some((d) => d.dia <= `${mesAnoPassado}-03` && d.fat > 0);
  if (anoCompleto) comp.push(`${pct((proj / fAno - 1) * 100)} contra ${MES[m - 1]} do ano passado (${reais(fAno)})`);
  if (fAnt > 0) comp.push(`${pct((proj / fAnt - 1) * 100)} contra ${MES[(m + 10) % 12]} (${reais(fAnt)})`);
  if (resto > 0) futuro.push({ icone: '🎯', titulo: `${MES[m - 1][0].toUpperCase() + MES[m - 1].slice(1)} deve fechar perto de ${reais(proj)}`, texto: `Já entraram ${reais(feito)}; faltam cerca de ${reais(resto)} até o dia ${fimMes.slice(8)}.` + (comp.length ? ' Isso dá ' + comp.join(' e ') + '.' : ''), tom: anoCompleto ? (proj >= fAno ? 'bom' : 'ruim') : null });
  if (anoCompleto && proj < fAno) {
    const diasRest = previsao7.length ? [...Array(Math.round((Date.parse(fimMes) - Date.parse(hoje)) / DIA_MS) + 1)].map((_, i) => estimar(somar(hoje, i))).filter((d) => !d.fechado).length : 0;
    if (diasRest > 0) futuro.push({ icone: '💪', titulo: `Para bater ${MES[m - 1]} do ano passado faltam ${reais(fAno - proj)}`, texto: `São ${reais((fAno - proj) / diasRest)} a mais por dia aberto até o fim do mês (${diasRest} dias). Uma noite especial (música, Gre-Nal no telão, promoção no dia fraco) pode cobrir boa parte.` });
  }

  // O mês que vem, no ano passado, contra a média dos meses completos.
  const anoProx = m === 12 ? y : y - 1, mesProx = m === 12 ? 1 : m + 1, kProx = `${anoProx}-${String(mesProx).padStart(2, '0')}`;
  const fK = fatMes(kProx), mediaMes = completos.length ? completos.reduce((s, [, v]) => s + v.fat, 0) / completos.length : 0;
  if (fK > 0 && mediaMes > 0 && completos.some(([k]) => k === kProx)) futuro.push({ icone: '🧭', titulo: `${MES[mesProx - 1][0].toUpperCase() + MES[mesProx - 1].slice(1)} do ano passado: ${pct((fK / mediaMes - 1) * 100)} contra a média dos meses`,
    texto: `Foram ${reais(fK)} em ${MES[mesProx - 1]} de ${anoProx}, para uma média de ${reais(mediaMes)} por mês. Ajuste compras, escala e férias da equipe para esse ritmo.` });

  // Feriados e jogos que vêm (60 dias), com o efeito que tiveram aqui.
  const vem = [];
  for (let i = 0; i <= 60; i++) { const d = somar(hoje, i); const f = feriadoValido(d, cfg); if (f) vem.push({ d, f }); }
  if (vem.length) futuro.push({ icone: '📌', titulo: `${vem.length === 1 ? 'Feriado chegando' : vem.length + ' feriados nos próximos 60 dias'}`,
    texto: vem.slice(0, 5).map(({ d, f }) => `${f.nome} (${NOME_DIA[dow(d)]}, ${ddmm(d)})`).join('; ') + '.' + (fer && fer.n >= 2 ? ` Aqui, o feriado costuma vender ${rel(fer.pct)}` + (vesp && vesp.n >= 2 ? ` e a véspera ${rel(vesp.pct)}` : '') + ' — reforce estoque e equipe na véspera.' : ' Reforce estoque e equipe na véspera.') });
  const jogosVem = jogos.filter((j) => j.data >= hoje && j.data <= somar(hoje, 14));
  if (jogosVem.length) futuro.push({ icone: '⚽', titulo: `${jogosVem.length} jogo(s) da dupla nas próximas 2 semanas`, texto: jogosVem.slice(0, 4).map((j) => `${ddmm(j.data)} ${j.time === 'grenal' ? 'Gre-Nal' : j.time === 'gremio' ? 'Grêmio' : 'Inter'}${j.adversario ? ' x ' + j.adversario : ''}${j.hora ? ' ' + String(j.hora).slice(0, 5) : ''}`).join('; ') + '.' + (jogo && jogo.n >= 3 ? ` Aqui, dia de jogo costuma vender ${rel(jogo.pct)}.` : '') + ' Telão, balde de cerveja e petisco para dividir vendem mais nesses dias.' });

  // Tempo dos próximos dias.
  const sete = previsao.filter((p) => p.dia >= hoje && p.dia < somar(hoje, 7)), quando = (p) => `${NOME_DIA[dow(p.dia)]} ${ddmm(p.dia)}`;
  const chuvosos = sete.filter((p) => (p.mm ?? 0) >= CHUVA_MM || (p.chuva ?? 0) >= 70), quentes = sete.filter((p) => p.max >= CALOR && !chuvosos.includes(p));
  if (chuvosos.length) futuro.push({ icone: '🌧️', titulo: `Chuva prevista: ${chuvosos.map(quando).join(', ')}`, texto: `Aqui, dia de chuva costuma vender ${rel((fatorChuva - 1) * 100)}.${chuvosos.length >= 4 ? ' Semana molhada: ajuste a compra da semana toda, não só de um dia.' : ''} Prepare menos perecível, reforce o delivery e o pedido pelo celular, e lembre os clientes fiéis (WhatsApp) de que a casa está aberta.` });
  if (quentes.length) futuro.push({ icone: '🥵', titulo: `Calor (sem chuva): ${quentes.map((p) => `${quando(p)} ${p.max}°`).join(', ')}`, texto: `Aqui, dia de ${CALOR}° ou mais costuma vender ${rel((fatorCalor - 1) * 100)}. Gelo, chope e drinks gelados em dobro; confira o freezer na véspera.` });

  // Alavancas de crescimento com valor em R$.
  const vendasMes = a.dias_n ? a.n / a.dias_n * (a.dias / 90 * 30) : 0, ticketAgora = a.n ? a.fat_n / a.n : 0;
  if (vendasMes > 100 && ticketAgora > 0) futuro.push({ icone: '➕', titulo: `+R$ 2 por venda = +${reais(vendasMes * 2)} por mês`, texto: `São cerca de ${Math.round(vendasMes).toLocaleString('pt-BR')} vendas por mês com ticket de ${reais(ticketAgora)}. Oferecer a porção, a segunda dose ou a sobremesa em toda venda faz essa diferença sem precisar de cliente novo.` });
  if (abertosSem.length >= 3) {
    const fraco = [...abertosSem].sort((x, y) => x.media - y.media)[0], forte = abertosSem[0];
    const ganho = fraco.media * 0.2 * 4.3;
    futuro.push({ icone: '🚀', titulo: `${NOME_DIA[fraco.w][0].toUpperCase() + NOME_DIA[fraco.w].slice(1)}: +20% = +${reais(ganho)} por mês`, texto: `É o dia mais fraco (${reais(fraco.media)}, contra ${reais(forte.media)} de ${NOME_DIA[forte.w]}). Ideias: noite temática fixa (samba, karaokê, sinuca valendo prêmio), promoção só nesse dia, convidar grupos e empresas do bairro. Meça 4 semanas e compare.` });
  }
  if (hs.length >= 4) {
    const th = hs.reduce((s, h) => s + h.fat, 0), cedo = hs.filter((h) => h.hora >= 18 && h.hora <= 20).reduce((s, h) => s + h.fat, 0) / th * 100;
    const pico = hs.filter((h) => h.hora >= 22 || h.hora <= 1).reduce((s, h) => s + h.fat, 0) / th * 100;
    if (cedo < 15) futuro.push({ icone: '🍻', titulo: `Das 18h às 21h entra só ${Math.round(cedo)}% do dinheiro`, texto: `Das 22h à 1h entram ${Math.round(pico)}%. Quem chega cedo fica mais e gasta mais: um happy hour curto das 18h às 21h, com preço de chope e petisco, traz movimento antes do pico sem tirar margem do horário cheio.` });
    const dia = hs.filter((h) => h.hora >= 11 && h.hora <= 15).reduce((s, h) => s + h.fat, 0) / th * 100;
    if (dia >= 5) futuro.push({ icone: '☀️', titulo: `O turno do dia (11h às 16h) já faz ${Math.round(dia)}% do faturamento`, texto: 'Tem público de almoço e tarde. Um prato do dia fixo, ou um combo de almoço com bebida, pode transformar esse movimento em rotina e aproveitar a equipe e a cozinha que já estão ali.' });
  }

  return { passado, futuro, previsao7 };
}

const cache = new Map();
async function climaAno(env, de, ate) {
  const lat = Number(env?.CLIMA_LAT) || -30.0290, lon = Number(env?.CLIMA_LON) || -51.2085;
  try {
    const u = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${de}&end_date=${ate}&daily=temperature_2m_max,precipitation_sum&timezone=America%2FSao_Paulo`;
    const r = await fetch(u, { cf: { cacheTtl: 86400, cacheEverything: true } });
    if (!r.ok) return {};
    const d = (await r.json()).daily;
    return Object.fromEntries(d.time.map((dia, i) => [dia, { max: d.temperature_2m_max[i], mm: d.precipitation_sum[i] }]).filter(([, v]) => v.max != null));
  } catch { return {}; }
}

/** Busca os dados e monta os pareceres (cache de 30 minutos por dia). tempo: o clima do Início (previsão e últimos 84 dias). */
export async function carregarPareceres(db, env, hoje, tempo) {
  const c = cache.get(hoje);
  if (c && Date.now() - c.em < 1800000) return c.v;
  const de = somar(hoje, -400);
  const { cfg, jogos } = await carregarCalendario(db, de, somar(hoje, 30));
  const [{ results: dias }, { results: horas }, climaPassado] = await Promise.all([
    db.prepare(`SELECT p.dia AS dia, SUM(p.total) AS fat, SUM(CASE WHEN p.origem <> 'relatorio' THEN 1 ELSE 0 END) AS n, SUM(CASE WHEN p.origem <> 'relatorio' THEN p.total ELSE 0 END) AS fat_n
      FROM pedido p WHERE ${VENDA} AND p.dia BETWEEN ? AND ? GROUP BY p.dia`).bind(de, hoje).all(),
    db.prepare(`SELECT CAST(strftime('%H', datetime(p.pago_em, '-3 hours')) AS INTEGER) AS hora, SUM(p.total) AS fat, COUNT(*) AS n
      FROM pedido p WHERE ${VENDA} AND p.origem IN ('balcao', 'celular', 'caixa') AND p.pago_em IS NOT NULL AND p.dia BETWEEN ? AND ? GROUP BY hora`).bind(somar(hoje, -120), somar(hoje, -1)).all(),
    climaAno(env, de, somar(hoje, -1)),
  ]);
  const clima = { ...climaPassado };
  for (const [dia, v] of Object.entries(tempo?.historico ?? {})) if (!clima[dia]) clima[dia] = { max: v.max, mm: v.mm };
  const v = montarPareceres({ hoje, dias, horas, clima, previsao: tempo?.previsao7 ?? tempo?.previsao ?? [], cfg, jogos });
  v.previsao7 = v.previsao7.map((d) => ({ ...d, marcas: marcasDoDia(d.dia, cfg, jogos).map((m) => m.texto) }));
  cache.set(hoje, { em: Date.now(), v }); if (cache.size > 3) cache.delete(cache.keys().next().value);
  return v;
}
