// Calendário do bar: feriados que o gestor escolhe, véspera de feriado e jogos do Grêmio e do Inter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { lerCalendario, marcasDoDia, avisosDeCompra, validarJogo, textoJogo, feriadoValido, ajustesAutomaticos, PERCENTUAIS_PADRAO } from '../src/dominio/calendario.js';
import { fatoresDaSemana } from '../src/dominio/previsao.js';
import { montarInsight } from '../src/inicio.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const novoEnv = () => ({ DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' });
const chamar = async (env, caminho, corpo, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer segredo-teste' } }), env);
  return { status: r.status, corpo: await r.json().catch(() => null) };
};
const PADRAO = lerCalendario(null);

test('lerCalendario: padrão = todos os feriados valem e os jogos contam', () => {
  assert.deepEqual(PADRAO, { feriados_desligados: [], jogos: true, percentuais: { feriado: 25, vespera: 25, jogo: 25, grenal: 50 } });
  assert.deepEqual(lerCalendario('{"feriados_desligados":["Finados",3],"jogos":false,"percentuais":{"grenal":100,"jogo":300,"feriado":-25}}'),
    { feriados_desligados: ['Finados'], jogos: false, percentuais: { feriado: -25, vespera: 25, jogo: 25, grenal: 100 } }, '300% passa do limite (200%) e volta ao padrão');
});

test('véspera de feriado: o dia anterior ganha a marca; feriado desligado não conta', () => {
  // 2026-11-19 (quinta) é véspera da Consciência Negra (sexta, 20/11)
  assert.deepEqual(marcasDoDia('2026-11-19', PADRAO), [{ tipo: 'vespera', texto: 'Véspera de feriado (Consciência Negra)', pct: 25 }]);
  assert.deepEqual(marcasDoDia('2026-11-20', PADRAO).map((m) => m.tipo), ['feriado']);
  const sem = { feriados_desligados: ['Consciência Negra'], jogos: true };
  assert.deepEqual(marcasDoDia('2026-11-19', sem), []);
  assert.equal(feriadoValido('2026-11-20', sem), null);
});

test('jogos: aparecem só se o gestor deixou ligado; texto curto', () => {
  const jogos = [{ data: '2026-12-10', hora: '21:30', time: 'inter', adversario: 'Bahia', em_casa: 0 }, { data: '2026-12-13', hora: '16:00', time: 'grenal', adversario: null, em_casa: 1 }];
  assert.equal(textoJogo(jogos[0]), 'Jogo do Inter x Bahia 21:30 (fora)');
  assert.equal(textoJogo(jogos[1]), 'Gre-Nal 16:00');
  assert.deepEqual(marcasDoDia('2026-12-10', PADRAO, jogos), [{ tipo: 'jogo', time: 'inter', texto: 'Jogo do Inter x Bahia 21:30 (fora)', pct: 25 }]);
  assert.equal(marcasDoDia('2026-12-13', PADRAO, jogos)[0].pct, 50, 'Gre-Nal tem percentual próprio');
  assert.deepEqual(marcasDoDia('2026-12-10', { ...PADRAO, jogos: false }, jogos), []);
  const av = avisosDeCompra('2026-12-08', PADRAO, jogos, 7);
  assert.deepEqual(av.map((a) => [a.data, a.em_dias]), [['2026-12-10', 2], ['2026-12-13', 5]]);
});

test('compra aumenta sozinha: feriado, véspera e jogo somam; feriado já anotado à mão não entra duas vezes', () => {
  const cfg = { ...PADRAO, percentuais: { ...PERCENTUAIS_PADRAO, vespera: 50, grenal: 100 } };
  const jogos = [{ data: '2026-11-19', hora: '21:00', time: 'grenal', em_casa: 1 }];
  // 2026-11-17 terça: quinta 19/11 é véspera da Consciência Negra (sexta 20/11) e tem Gre-Nal
  const auto = ajustesAutomaticos('2026-11-17', cfg, jogos);
  assert.deepEqual(auto.map((a) => [a.data, a.percentual]), [['2026-11-19', 50], ['2026-11-19', 100], ['2026-11-20', 25]]);
  const f = fatoresDaSemana(auto, '2026-11-17');   // [ter, qua, qui, sex, sáb, dom]
  assert.deepEqual(f, [1, 1, 2.5, 1.25, 1, 1]);
  assert.deepEqual(ajustesAutomaticos('2026-11-17', cfg, jogos, new Set(['2026-11-20'])).map((a) => a.data), ['2026-11-19', '2026-11-19']);
  assert.deepEqual(ajustesAutomaticos('2026-11-17', { ...cfg, percentuais: { feriado: 0, vespera: 0, jogo: 0, grenal: 0 } }, jogos), [], '0% = não muda');
});

test('validarJogo confere data, hora e time', () => {
  assert.ok(validarJogo({ data: 'x', time: 'inter' }).erro);
  assert.ok(validarJogo({ data: '2026-12-10', time: 'flamengo' }).erro);
  assert.ok(validarJogo({ data: '2026-12-10', hora: '25:00', time: 'inter' }).erro);
  assert.deepEqual(validarJogo({ data: '2026-12-10', hora: '21:30', time: 'grenal', adversario: 'ignorado' }), { data: '2026-12-10', hora: '21:30', time: 'grenal', adversario: null, em_casa: 1 });
});

test('insight do Início ignora feriado desligado', () => {
  const ins = montarInsight({ hoje: '2026-12-21', semanas: null, clima: null, calendario: { feriados_desligados: ['Véspera de Natal', 'Natal', 'Réveillon', 'Ano Novo'], jogos: true } });
  assert.doesNotMatch(ins.texto, /Natal/);
});

test('API: gestor escolhe feriados, liga jogos e cadastra jogo; avisos e lista de feriados respeitam', async () => {
  const env = novoEnv();
  let c = (await chamar(env, '/api/previsao/calendario')).corpo;
  assert.equal(c.jogos_ligados, true); assert.ok(c.feriados.length > 10 && c.feriados.every((f) => f.vale)); assert.equal(c.pode_mudar, true);
  const todos = c.feriados.map((f) => f.nome);
  assert.equal((await chamar(env, '/api/previsao/calendario', { feriados_desligados: [], jogos: true, percentuais: { grenal: 300 } }, 'PUT')).status, 400, 'acima de 200%');
  assert.equal((await chamar(env, '/api/previsao/calendario', { feriados_desligados: [], jogos: true, percentuais: { grenal: 30 } }, 'PUT')).status, 400, 'fora do passo de 25');
  assert.equal((await chamar(env, '/api/previsao/calendario', { feriados_desligados: [...todos, 'Inventado'], jogos: true, percentuais: { grenal: 200, vespera: -25 } }, 'PUT')).status, 200);
  assert.deepEqual((await chamar(env, '/api/previsao/calendario')).corpo.percentuais, { feriado: 25, vespera: -25, jogo: 25, grenal: 200 });
  c = (await chamar(env, '/api/previsao/calendario')).corpo;
  assert.ok(c.feriados.every((f) => !f.vale)); assert.ok(!c.feriados_desligados.includes('Inventado'));
  assert.deepEqual((await chamar(env, '/api/previsao/feriados')).corpo.feriados, [], 'todos desligados: lista vazia');
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const j = await chamar(env, '/api/previsao/jogos', { data: hoje, hora: '21:00', time: 'gremio', adversario: 'Santos', em_casa: true });
  assert.equal(j.status, 201);
  let av = (await chamar(env, '/api/previsao/avisos')).corpo.avisos;
  assert.equal(av[0].em_dias, 0); assert.match(av[0].marcas.at(-1).texto, /Grêmio x Santos/); assert.equal(av[0].marcas.at(-1).pct, 25);
  await chamar(env, '/api/previsao/calendario', { feriados_desligados: todos, jogos: false }, 'PUT');
  av = (await chamar(env, '/api/previsao/avisos')).corpo.avisos;
  assert.equal(av.length, 0, 'jogos desligados e nenhum feriado: sem aviso');
  assert.equal((await chamar(env, `/api/previsao/jogos/${j.corpo.id}`, null, 'DELETE')).status, 200);
  assert.equal((await chamar(env, '/api/previsao/calendario')).corpo.jogos.length, 0);
});

test('telas: Início mostra as marcas; Gestão tem a configuração; compras mostra o aviso', () => {
  const ler = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
  assert.match(ler('inicio.html'), /marcasHtml\(x\.marcas/); assert.match(ler('inicio.html'), /Não é feriado/);
  for (const t of ['Quais feriados contam', 'Jogos do Grêmio e do Inter', '/api/previsao/calendario', '/api/previsao/jogos', 'avisosCompra']) assert.ok(ler('gestao.html').includes(t), t);
  assert.match(ler('compras/index.html'), /\/api\/previsao\/avisos/);
  assert.ok(ler('gestao.html').includes('Quanto muda o movimento')); assert.match(ler('gestao.html'), /\[-100, -75, -50, -25, 0, 25, 50, 75, 100, 125, 150, 175, 200\]/);
});
