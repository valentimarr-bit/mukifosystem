// Mapa 2D do salão: grade configurável e a casa de cada mesa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { lerGrade, validarMapa, GRADE_PADRAO } from '../src/dominio/salao.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const novoEnv = () => ({ DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' });
const chamar = async (env, caminho, corpo, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer segredo-teste' } }), env);
  return { status: r.status, corpo: await r.json().catch(() => null) };
};

test('lerGrade: texto estranho volta ao padrão', () => {
  assert.deepEqual(lerGrade('{"colunas":8,"linhas":4}'), { colunas: 8, linhas: 4 });
  assert.deepEqual(lerGrade('lixo'), GRADE_PADRAO);
  assert.deepEqual(lerGrade('{"colunas":0,"linhas":4}'), GRADE_PADRAO);
  assert.deepEqual(lerGrade('{"colunas":21,"linhas":4}'), GRADE_PADRAO);
});

test('validarMapa: grade de 1 a 20, mesa dentro do salão e sem casa repetida', () => {
  assert.ok(validarMapa({ colunas: 0, linhas: 3, posicoes: [] }, [1]).erro);
  assert.ok(validarMapa({ colunas: 3, linhas: 3, posicoes: [{ id: 9, x: 1, y: 1 }] }, [1]).erro, 'mesa que não existe');
  assert.ok(validarMapa({ colunas: 3, linhas: 3, posicoes: [{ id: 1, x: 4, y: 1 }] }, [1]).erro, 'fora da grade');
  assert.ok(validarMapa({ colunas: 3, linhas: 3, posicoes: [{ id: 1, x: 2, y: 2 }, { id: 2, x: 2, y: 2 }] }, [1, 2]).erro, 'mesma casa');
  assert.ok(validarMapa({ colunas: 3, linhas: 3, posicoes: [{ id: 1, x: 1, y: 1 }, { id: 1, x: 2, y: 2 }] }, [1]).erro, 'mesa repetida');
  const ok = validarMapa({ colunas: 3, linhas: 2, posicoes: [{ id: 1, x: 3, y: 2 }, { id: 2, x: null, y: null }] }, [1, 2]);
  assert.deepEqual(ok, { colunas: 3, linhas: 2, posicoes: [{ id: 1, x: 3, y: 2 }, { id: 2, x: null, y: null }] });
});

test('API do mapa: gerente salva a grade e a casa das mesas; mesa removida sai do mapa', async () => {
  const env = novoEnv();
  assert.equal((await chamar(env, '/api/salao/mesas', { quantidade: 3 })).status, 201);
  let r = (await chamar(env, '/api/salao/mesas')).corpo;
  assert.deepEqual(r.grade, GRADE_PADRAO);
  assert.ok(r.mesas.every((m) => m.x === null && m.y === null), 'mesa nova começa sem lugar');
  const [a, b, c] = r.mesas;
  const s = await chamar(env, '/api/salao/mapa', { colunas: 4, linhas: 3, posicoes: [{ id: a.id, x: 1, y: 1 }, { id: b.id, x: 4, y: 3 }] }, 'PUT');
  assert.equal(s.status, 200);
  r = (await chamar(env, '/api/salao/mesas')).corpo;
  assert.deepEqual(r.grade, { colunas: 4, linhas: 3 });
  assert.deepEqual(r.mesas.map((m) => [m.x, m.y]), [[1, 1], [4, 3], [null, null]]);
  assert.equal((await chamar(env, '/api/salao/mapa', { colunas: 4, linhas: 3, posicoes: [{ id: c.id, x: 1, y: 1 }] }, 'PUT')).status, 400, 'mesa que não veio continua no lugar e conta na conferência');
  assert.equal((await chamar(env, '/api/salao/mapa', { colunas: 3, linhas: 3, posicoes: [] }, 'PUT')).status, 400, 'encolher a grade com mesa na beirada');
  assert.equal((await chamar(env, `/api/salao/mesas/${b.id}`, null, 'DELETE')).status, 200);
  assert.equal((await chamar(env, '/api/salao/mapa', { colunas: 3, linhas: 3, posicoes: [{ id: c.id, x: 3, y: 3 }] }, 'PUT')).status, 200, 'a mesa tirada liberou a casa');
});

test('tela do Salão tem mapa, lista e arrumação só para o gerente', () => {
  const h = readFileSync(new URL('../public/salao.html', import.meta.url), 'utf8');
  for (const t of ['🗺️ Mapa do salão', '✏️ Arrumar o mapa', 'Salvar o mapa', '/api/salao/mapa', 'grid-template-columns:repeat(']) assert.ok(h.includes(t), t);
  assert.match(h, /arrumarBar'\)\.hidden = vista !== 'mapa' \|\| !ehGerente\(\)/);
});
