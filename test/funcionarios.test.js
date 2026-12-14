// Funcionários: escala de folgas com horários, intervalo e férias, avisos da CLT (EC 141/2026 inclusa) e a opção de desconsiderar a CLT.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { verificarEscala, contaTurno, minutosNoturnos, regrasNaData, errosNovos } from '../src/dominio/clt.js';
import { moduloDaRota } from '../src/dominio/modulos.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const novoEnv = () => ({ DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' });
const chamar = async (env, caminho, corpo, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer segredo-teste' } }), env);
  return { status: r.status, corpo: await r.json().catch(() => null) };
};
const F = { id: 1, nome: 'Ana', contrato: 'clt' };
const T = (dia, entrada, saida, intervalo_min = 60, extra = {}) => ({ funcionario_id: 1, dia, tipo: 'trabalho', entrada, saida, intervalo_min, ...extra });
const regras = (av) => av.filter((a) => !a.ignorado).map((a) => a.regra).sort();
// semana de segunda 21/12/2026 (já na regra nova: 42h e 2 folgas)
const SEG = '2026-12-21', dia = (n) => `2026-12-${21 + n}`;

test('turno: vira a noite, desconta o intervalo e conta as horas noturnas', () => {
  const c = contaTurno({ entrada: '18:00', saida: '02:00', intervalo_min: 60 });
  assert.deepEqual([c.bruto, c.trabalhado, c.noturno], [480, 420, 240]);
  assert.equal(minutosNoturnos(4 * 60, 6 * 60), 60);
  assert.equal(contaTurno({ entrada: 'x', saida: '02:00' }), null);
});

test('lei muda em 16/12/2026 (42h, 2 folgas) e em 16/12/2027 (40h)', () => {
  assert.deepEqual([regrasNaData('2026-12-15').semanal, regrasNaData('2026-12-15').folgas], [44, 1]);
  assert.deepEqual([regrasNaData('2026-12-16').semanal, regrasNaData('2026-12-16').folgas], [42, 2]);
  assert.equal(regrasNaData('2027-12-16').semanal, 40);
});

test('dia: mais de 10h fere a lei; de 8h a 10h é hora extra; intervalo curto; 11h entre jornadas', () => {
  const v = (dias) => regras(verificarEscala({ funcionarios: [F], dias, de: SEG, ate: dia(6) }));
  assert.ok(v([T(dia(0), '12:00', '23:30', 60)]).includes('jornada_10h'));      // 10h30
  assert.ok(v([T(dia(0), '14:00', '23:00', 0)]).includes('intervalo'));          // 9h sem intervalo
  assert.ok(v([T(dia(0), '14:00', '23:30', 60)]).includes('hora_extra'));         // 8h30
  assert.ok(v([T(dia(0), '14:00', '22:00', 40)]).includes('intervalo_reduzido'));
  assert.ok(v([T(dia(0), '18:00', '23:00', 0)]).includes('intervalo'), '5h pede 15 min');
  assert.ok(!v([T(dia(0), '18:00', '22:00', 0)]).includes('intervalo'), '4h não pede');
  assert.ok(v([T(dia(0), '18:00', '04:00', 60), T(dia(1), '12:00', '18:00', 15)]).includes('interjornada'), 'saiu 4h, voltou 12h: 8h de descanso');
  assert.ok(!v([T(dia(0), '18:00', '01:00', 60), T(dia(1), '12:00', '18:00', 15)]).includes('interjornada'), '11h certinhas');
});

test('semana: duas folgas a partir de 16/12/2026; 42h; 7º dia seguido; domingos', () => {
  const cinco = [0, 1, 2, 3, 4].map((n) => T(dia(n), '18:00', '02:00', 60));   // 5 × 7h = 35h
  assert.deepEqual(regras(verificarEscala({ funcionarios: [F], dias: cinco, de: SEG, ate: dia(6) })).filter((r) => r !== 'noturno'), []);
  const seis = [...cinco, T(dia(5), '18:00', '02:00', 60)];                        // 6 dias: 1 folga só, 42h
  const r6 = regras(verificarEscala({ funcionarios: [F], dias: seis, de: SEG, ate: dia(6) }));
  assert.ok(r6.includes('folgas_semana')); assert.ok(!r6.includes('semana_horas'), '42h não passa');
  // antes da EC: 6x1 com 44h era permitido
  const antes = [0, 1, 2, 3, 4, 5].map((n) => T(`2026-11-${String(2 + n).padStart(2, '0')}`, '16:00', '23:00', 30));
  assert.ok(!regras(verificarEscala({ funcionarios: [F], dias: antes, de: '2026-11-02', ate: '2026-11-08' })).includes('folgas_semana'));
  // 7 dias seguidos
  const sete = [0, 1, 2, 3, 4, 5, 6].map((n) => T(dia(n), '18:00', '22:00', 0));
  assert.ok(regras(verificarEscala({ funcionarios: [F], dias: sete, de: SEG, ate: dia(6) })).includes('dias_seguidos'));
  // 3 domingos seguidos (comércio) / 2 para mulher (art. 386)
  const doms = ['2026-12-06', '2026-12-13', '2026-12-20'].map((d) => T(d, '18:00', '22:00', 0));
  assert.ok(regras(verificarEscala({ funcionarios: [F], dias: doms, de: '2026-12-14', ate: '2026-12-20' })).includes('domingo'));
  assert.ok(regras(verificarEscala({ funcionarios: [{ ...F, domingo_quinzenal: true }], dias: doms.slice(1), de: '2026-12-14', ate: '2026-12-20' })).includes('domingo_mulher'));
});

test('férias: partes, 14 dias, início antes de folga/feriado, dia de trabalho dentro das férias', () => {
  const fer = (inicio, fim, id = 1) => ({ id, funcionario_id: 1, inicio, fim });
  const v = (ferias, dias = []) => regras(verificarEscala({ funcionarios: [F], dias, ferias, de: '2027-01-01', ate: '2027-03-31', feriado: (d) => (d === '2027-02-02' ? { nome: 'Navegantes' } : null) }));
  assert.ok(v([fer('2027-01-05', '2027-01-08')]).includes('ferias_curta'));
  assert.ok(v([fer('2027-01-08', '2027-01-20')]).includes('ferias_inicio'), 'sexta: domingo em 2 dias');
  assert.ok(v([fer('2027-01-31', '2027-02-10')]).includes('ferias_inicio'), 'antes do feriado');
  assert.ok(!v([fer('2027-01-05', '2027-01-20')]).includes('ferias_inicio'), 'terça: pode');
  assert.ok(v([fer('2027-01-05', '2027-01-14', 1), fer('2027-02-09', '2027-02-18', 2), fer('2027-03-09', '2027-03-18', 3)]).includes('ferias_14'));
  assert.ok(v([fer('2027-01-05', '2027-01-20')], [T('2027-01-07', '18:00', '22:00', 0)]).includes('ferias'));
});

test('extra, dia marcado e CLT desligada: o aviso aparece como desconsiderado', () => {
  const longo = [T(dia(0), '10:00', '23:00', 60)];
  const v = (o) => verificarEscala({ funcionarios: [F], dias: longo, de: SEG, ate: dia(6), ...o }).find((a) => a.regra === 'jornada_10h');
  assert.equal(v({}).ignorado, false);
  assert.equal(v({ funcionarios: [{ ...F, contrato: 'extra' }] }).ignorado, true);
  assert.equal(v({ dias: [{ ...longo[0], ignorar_clt: 1 }] }).ignorado, true);
  assert.equal(v({ ignorarTudo: true }).ignorado, true);
  assert.equal(errosNovos([], [v({ ignorarTudo: true })]).length, 0);
  // aviso da semana: marcar "sem CLT" em qualquer dia trabalhado da semana desconsidera
  const seis = [0, 1, 2, 3, 4, 5].map((n) => T(dia(n), '18:00', '02:00', 60, n === 2 ? { ignorar_clt: 1 } : {}));
  assert.equal(verificarEscala({ funcionarios: [F], dias: seis, de: SEG, ate: dia(6) }).find((a) => a.regra === 'folgas_semana').ignorado, true);
  // ...mas um 7º dia sem marcar volta a ferir (cada dia marcado perdoa só um)
  const sete = [...seis, T(dia(6), '18:00', '02:00', 60)];
  const av = verificarEscala({ funcionarios: [F], dias: sete, de: SEG, ate: dia(6) });
  assert.equal(av.find((a) => a.regra === 'folgas_semana').ignorado, false);
  assert.equal(av.find((a) => a.regra === 'semana_horas').ignorado, true, '49h: tirando o dia marcado (7h) fica em 42h');
  const oito = sete.map((t, i) => (i === 6 ? { ...t, saida: '03:00' } : t));   // 50h: tirando 7h ainda passa
  assert.equal(verificarEscala({ funcionarios: [F], dias: oito, de: SEG, ate: dia(6) }).find((a) => a.regra === 'semana_horas').ignorado, false);
});

test('API: cadastra, monta a escala, barra o que fere a CLT e salva desconsiderando', async () => {
  const env = novoEnv();
  assert.equal(moduloDaRota('/api/escala/dia', 'POST'), 'funcionarios');
  const p = await chamar(env, '/api/funcionarios', { nome: 'Bia', funcao: 'Bartender', contrato: 'clt', entrada_padrao: '18:00', saida_padrao: '02:00', intervalo_padrao: 60 });
  assert.equal(p.status, 201); const id = p.corpo.id;
  for (let n = 0; n < 5; n++) assert.equal((await chamar(env, '/api/escala/dia', { funcionario_id: id, dia: dia(n), tipo: 'trabalho', entrada: '18:00', saida: '02:00', intervalo_min: 60 })).status, 200);
  // 6º dia: só uma folga na semana → 409 e não salva
  const sexto = { funcionario_id: id, dia: dia(5), tipo: 'trabalho', entrada: '18:00', saida: '02:00', intervalo_min: 60 };
  const r = await chamar(env, '/api/escala/dia', sexto);
  assert.equal(r.status, 409); assert.equal(r.corpo.fere_clt, true); assert.ok(r.corpo.avisos.some((a) => a.regra === 'folgas_semana'));
  let e = (await chamar(env, `/api/escala?de=${SEG}&ate=${dia(6)}`)).corpo;
  assert.equal(e.dias.length, 5, 'não salvou');
  // desconsiderando a CLT neste dia: salva e o aviso fica marcado como desconsiderado
  assert.equal((await chamar(env, '/api/escala/dia', { ...sexto, ignorar_clt: true })).status, 200);
  e = (await chamar(env, `/api/escala?de=${SEG}&ate=${dia(6)}`)).corpo;
  assert.equal(e.dias.length, 6); assert.ok(e.avisos.find((a) => a.regra === 'folgas_semana').ignorado);
  assert.equal(e.regras.semanal, 42);
  assert.ok(e.feriados.some((f) => f.data === '2026-12-25'));
  assert.ok(e.avisos.some((a) => a.regra === 'feriado' && a.dia === '2026-12-25'));
  // salvar mesmo assim (confirmar): fica o aviso ativo
  const dom = { funcionario_id: id, dia: dia(6), tipo: 'trabalho', entrada: '18:00', saida: '23:00', intervalo_min: 15 };
  assert.equal((await chamar(env, '/api/escala/dia', dom)).status, 409);
  assert.equal((await chamar(env, '/api/escala/dia', { ...dom, confirmar: true })).status, 200);
  // limpar
  assert.equal((await chamar(env, '/api/escala/dia', { funcionario_id: id, dia: dia(6), tipo: 'limpar' })).status, 200);
  // copiar a semana para a seguinte
  const c = await chamar(env, '/api/escala/copiar', { de: SEG, para: '2026-12-28' });
  assert.equal(c.status, 200); assert.equal(c.corpo.copiados, 6);
  // férias: 3 dias → 409; desconsiderando → 201
  const f = { funcionario_id: id, inicio: '2027-02-09', fim: '2027-02-11' };
  assert.equal((await chamar(env, '/api/ferias', f)).status, 409);
  const ok = await chamar(env, '/api/ferias', { ...f, ignorar_clt: true });
  assert.equal(ok.status, 201);
  assert.equal((await chamar(env, '/api/ferias', { funcionario_id: id, inicio: '2027-02-10', fim: '2027-02-20' })).status, 400, 'sobrepõe');
  assert.equal((await chamar(env, `/api/ferias/${ok.corpo.id}`, null, 'DELETE')).status, 200);
  // CLT desligada na tela: nada barra
  assert.equal((await chamar(env, '/api/escala/clt', { ignorar: true })).status, 200);
  assert.equal((await chamar(env, '/api/escala/dia', { funcionario_id: id, dia: '2027-01-04', tipo: 'trabalho', entrada: '08:00', saida: '23:00', intervalo_min: 0 })).status, 200);
  // cadastro
  assert.equal((await chamar(env, `/api/funcionarios/${id}`, { nome: 'Bia', contrato: 'extra', admissao: '2026-01-10' }, 'PUT')).status, 200);
  const l = (await chamar(env, '/api/funcionarios')).corpo.funcionarios.find((x) => x.id === id);
  assert.equal(l.contrato, 'extra'); assert.equal(l.admissao, '2026-01-10');
  assert.equal((await chamar(env, '/api/escala/dia', { funcionario_id: id, dia: dia(0), tipo: 'trabalho', entrada: '18', saida: '02:00' })).status, 400);
});
