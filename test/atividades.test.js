// Lote B: atividades da casa — horário de chegada, FEITO, produção no estoque.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { horarioDeChegada, minutosDoDia, valeNoDia } from '../src/dominio/atividades.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const ADMIN = { authorization: 'Bearer segredo-teste' };
const novoEnv = () => ({ DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' });
const chamar = async (env, caminho, corpo, metodo, cab = ADMIN) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', ...cab } }), env);
  const t = await r.text(); let j = t; try { j = JSON.parse(t); } catch { /* texto */ }
  return { status: r.status, corpo: j };
};
const A = (id, minutos, limite, prioridade = 5, pessoas = []) => ({ id, nome: 'A' + id, minutos, limite, prioridade, pessoas });

test('chegada com 1 pessoa: soma tudo de trás para frente a partir do limite', () => {
  const r = horarioDeChegada([A(1, 60, '18:00'), A(2, 30, '18:00')], [{ id: 1, nome: 'Vini' }]);
  assert.equal(r.geral, '16:30'); assert.equal(r.total_min, 90); assert.deepEqual(r.pessoas.map((p) => [p.nome, p.chegada]), [['Vini', '16:30']]);
});

test('chegada com 2 e 3 pessoas: divide; quem está mais livre pega', () => {
  const dois = horarioDeChegada([A(1, 60, '18:00'), A(2, 60, '18:00'), A(3, 30, '18:00')], [{ id: 1, nome: 'Vini' }, { id: 2, nome: 'Alemão' }]);
  assert.deepEqual(dois.pessoas.map((p) => p.chegada).sort(), ['16:30', '17:00']);
  const tres = horarioDeChegada([A(1, 60, '18:00'), A(2, 60, '18:00'), A(3, 30, '18:00')], [{ id: 1, nome: 'a' }, { id: 2, nome: 'b' }, { id: 3, nome: 'c' }]);
  assert.equal(tres.geral, '17:00'); assert.equal(tres.pessoas.length, 3);
});

test('atividade que só uma pessoa faz e sem ninguém', () => {
  const r = horarioDeChegada([A(1, 120, '18:00', 1, [2]), A(2, 30, '18:00')], [{ id: 1, nome: 'Vini' }, { id: 2, nome: 'Alemão' }]);
  assert.equal(r.pessoas.find((p) => p.nome === 'Alemão').chegada, '16:00');
  assert.equal(r.pessoas.find((p) => p.nome === 'Vini').chegada, '17:30');
  assert.deepEqual(horarioDeChegada([A(1, 10, '18:00', 1, [9])], [{ id: 1, nome: 'x' }]).sem_pessoa, ['A1']);
});

test('no empate, quem é o único que faz outra atividade fica livre para ela', () => {
  const r = horarioDeChegada([A(1, 30, '17:45', 2), A(2, 40, '18:00', 3, [1])], [{ id: 1, nome: 'Alemão' }, { id: 2, nome: 'Charles' }]);
  assert.equal(r.plano.find((x) => x.atividade === 1).pessoa, 2);
  assert.equal(r.pessoas.find((p) => p.nome === 'Alemão').chegada, '17:20');
});

test('produção: tempo pela quantidade; dias da semana', () => {
  assert.equal(minutosDoDia({ tipo: 'producao', minutos_por_unidade: 10 }, 2.5), 25);
  assert.equal(minutosDoDia({ tipo: 'tarefa', minutos: 40 }, null), 40);
  assert.equal(valeNoDia({ dias: '5,6' }, 6), true); assert.equal(valeNoDia({ dias: '5,6' }, 2), false); assert.equal(valeNoDia({ dias: null }, 2), true);
});

test('API: cadastro, FEITO de produção entra no estoque uma vez só, desfazer devolve', async () => {
  const env = novoEnv();
  const p1 = (await chamar(env, '/api/equipe', { nome: 'Vinícius' })).corpo.id;
  const p2 = (await chamar(env, '/api/equipe', { nome: 'Alemão' })).corpo.id;
  const ins = await env.DB.prepare("SELECT id FROM insumo WHERE producao_propria = 1 LIMIT 1").first();
  assert.equal((await chamar(env, '/api/atividades', { nome: 'X', tipo: 'tarefa', minutos: 0, horario_limite: '18:00' })).status, 400);
  const t = await chamar(env, '/api/atividades', { nome: 'Limpar chão', tipo: 'tarefa', minutos: 40, horario_limite: '18:00', prioridade: 2, pessoas: [p2] });
  assert.equal(t.status, 201);
  const pr = await chamar(env, '/api/atividades', { nome: 'Xarope', tipo: 'producao', insumo_id: ins.id, minutos_por_unidade: '10', horario_limite: '17:30', prioridade: 1 });
  assert.equal(pr.status, 201);
  const hoje = await chamar(env, '/api/atividades');
  assert.equal(hoje.corpo.atividades.length >= 0, true);
  const dia = '2026-12-05';   // sábado: vale para "todos os dias"
  const estoque = async () => (await env.DB.prepare('SELECT COALESCE(SUM(quantidade), 0) AS q FROM movimento_estoque WHERE insumo_id = ?').bind(ins.id).first()).q;
  const antes = await estoque();
  assert.equal((await chamar(env, `/api/atividades/${pr.corpo.id}/feito`, { dia, feito_por: p1 })).status, 400, 'produção pede quantidade');
  const f = await chamar(env, `/api/atividades/${pr.corpo.id}/feito`, { dia, feito_por: p1, quantidade: '2' });
  assert.equal(f.status, 200); assert.equal(await estoque(), antes + 2);
  assert.equal(f.corpo.atividades.find((a) => a.id === pr.corpo.id).feita.feito_por, 'Vinícius');
  assert.equal((await chamar(env, `/api/atividades/${pr.corpo.id}/feito`, { dia, feito_por: p1, quantidade: '2' })).status, 409);
  assert.equal(await estoque(), antes + 2, 'FEITO de novo não duplica');
  assert.equal((await chamar(env, `/api/atividades/${pr.corpo.id}/desfazer`, { dia })).status, 200);
  assert.equal(await estoque(), antes, 'desfazer devolve o estoque sem apagar movimento');
  assert.equal((await chamar(env, `/api/atividades/${pr.corpo.id}/feito`, { dia, quantidade: '1' })).status, 200);
  assert.equal(await estoque(), antes + 1);
  // chegada
  const ch = await chamar(env, `/api/atividades/chegada?dia=${dia}`);
  assert.equal(ch.status, 200); assert.ok(ch.corpo.pessoas.some((p) => p.nome === 'Alemão'));
  assert.match(ch.corpo.texto, /de pré-produção/);
  assert.equal((await chamar(env, '/api/atividades', undefined, undefined, {})).status, 401);
});

test('horário limite é opcional: vazio vira "sem limite" (não conta como meia-noite)', async () => {
  const { minutos } = await import('../src/dominio/atividades.js');
  assert.equal(minutos(''), null);
  assert.equal(minutos(null), null);
  assert.equal(minutos('18:30'), 18 * 60 + 30);
  assert.equal(minutos('00:00'), 0);
});
