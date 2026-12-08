// Pareceres do Início: passado (meses, tendência, dias, horas, clima, feriados, recorde) e futuro (7 dias, mês, feriados, alavancas).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { montarPareceres } from '../src/pareceres.js';
import { lerCalendario } from '../src/dominio/calendario.js';

const somar = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const BASE = [0, 0, 1600, 1500, 2500, 6000, 5000];   // dom..sáb (segunda fechada, domingo fraco)
function historico(hoje, dias = 400, fn = () => 1) {
  const l = [];
  for (let i = dias; i >= 1; i--) { const dia = somar(hoje, -i), w = new Date(dia + 'T12:00:00Z').getUTCDay(), fat = (w === 0 ? 1200 : BASE[w]) * fn(dia); if (fat > 0) l.push({ dia, fat, n: Math.round(fat / 25), fat_n: fat }); }
  return l;
}
const HORAS = [[12, 3000], [13, 2000], [18, 800], [19, 1500], [20, 3000], [21, 6000], [22, 9000], [23, 12000], [0, 11000], [1, 7000], [2, 3000]].map(([hora, fat]) => ({ hora, fat, n: Math.round(fat / 25) }));
const cfg = lerCalendario(null);

test('pareceres: pouco histórico só avisa', () => {
  const r = montarPareceres({ hoje: '2026-12-08', dias: historico('2026-12-08', 10), cfg });
  assert.equal(r.passado.length, 1); assert.match(r.passado[0].titulo, /pouco histórico/); assert.equal(r.futuro.length, 0);
});

test('pareceres: passado com meses, dias da semana, horários, clima, feriados e recorde', () => {
  const hoje = '2026-12-08';
  const dias = historico(hoje, 400, (d) => (d === '2026-07-17' ? 3 : 1));
  const clima = Object.fromEntries(dias.map((d, i) => [d.dia, { max: i % 9 === 0 ? 32 : 22, mm: i % 7 === 0 ? 12 : 0 }]));
  for (const d of dias) if (clima[d.dia].mm >= 5) d.fat *= 0.7;   // chuva derruba 30%
  const r = montarPareceres({ hoje, dias, horas: HORAS, clima, cfg });
  const t = (re) => r.passado.find((x) => re.test(x.titulo));
  assert.ok(t(/últimos 12 meses/)); assert.ok(t(/últimos 12 meses/).grafico.length >= 10);
  assert.match(t(/fazem \d+% do dinheiro/).titulo, /Sexta e sábado/);
  assert.match(t(/fazem/).texto, /mais fraco é domingo/, 'segunda fechada não conta como dia fraco');
  assert.match(t(/Das 22h às 01h/).titulo, /entra \d+%/);
  assert.match(t(/tempo mexe/).texto, /chuva .* vende 3\d% a menos/);
  assert.match(t(/Recorde/).titulo, /17\/07\/26/);
});

test('pareceres: futuro com 7 dias (chuva e feriado), projeção do mês, alavancas em R$', () => {
  const hoje = '2026-12-20';
  const dias = historico(hoje, 400);
  const prev = [{ dia: '2026-12-22', max: 24, mm: 15, chuva: 90, icone: '🌧️' }, { dia: '2026-12-23', max: 31, mm: 0, chuva: 0, icone: '☀️' }];
  const r = montarPareceres({ hoje, dias, horas: HORAS, clima: {}, previsao: prev, cfg });
  assert.equal(r.previsao7.length, 7);
  const ter = r.previsao7.find((d) => d.dia === '2026-12-22'), qui = r.previsao7.find((d) => d.dia === '2026-12-24'), seg = r.previsao7.find((d) => d.dia === '2026-12-21');
  assert.ok(ter.valor < 1600 && ter.motivos.some((m) => /chuva -15%/.test(m)), 'sem histórico de chuva, usa -15%');
  assert.ok(qui.motivos.some((m) => /feriado/.test(m)), 'véspera de Natal é feriado facultativo');
  assert.equal(seg.fechado, true);
  const t = (re) => r.futuro.find((x) => re.test(x.titulo));
  assert.ok(t(/Próximos 7 dias/)); assert.ok(t(/Dezembro deve fechar/)); assert.match(t(/Dezembro deve fechar/).texto, /dezembro do ano passado/);
  assert.ok(t(/feriados nos próximos 60 dias|Feriado chegando/)); assert.ok(t(/Chuva prevista/)); assert.ok(t(/Calor \(sem chuva\)/)); assert.match(t(/Chuva prevista/).titulo, /terça 22\/12/);
  assert.ok(t(/\+R\$ 2 por venda/)); assert.match(t(/Domingo: \+20%/).titulo, /por mês/);
  assert.ok(t(/Das 18h às 21h/));
  assert.ok(r.futuro.every((x) => x.titulo && x.texto && x.icone));
});

test('Início: tela mostra os pareceres (futuro e passado, gráficos e 7 dias)', () => {
  const h = readFileSync(new URL('../public/inicio.html', import.meta.url), 'utf8'), i = readFileSync(new URL('../src/inicio.js', import.meta.url), 'utf8');
  assert.match(h, /id="parecerFuturo"/); assert.match(h, /id="parecerPassado"/); assert.match(h, /class="prev7"/);
  assert.match(i, /carregarPareceres/); assert.match(i, /forecast_days=8/); assert.match(i, /pareceres \}\);/);
});
