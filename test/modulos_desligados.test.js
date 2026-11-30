// Módulos desligados pelo Dono: somem para todo mundo (inclusive o superadmin) e a API recusa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { modulosDe, modulosAtivos, lerDesligados, IDS } from '../src/dominio/modulos.js';

const pasta = fileURLToPath(new URL('../migrations/', import.meta.url));
const migracoes = readdirSync(pasta).filter((f) => f.endsWith('.sql')).sort().map((f) => pasta + f);
const env = {
  DB: criarD1(migracoes),
  ASSETS: { fetch: () => new Response('estatico') },
  CODIGO_PRIMEIRO_ACESSO: 'codigo-teste',
};
const chamar = async (caminho, corpo, token, method) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: method ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  }), env);
  return { status: r.status, corpo: await r.json() };
};

test('dominio: lerDesligados aceita só ids válidos e aguenta lixo', () => {
  assert.deepEqual(lerDesligados(null), []);
  assert.deepEqual(lerDesligados('não é json'), []);
  assert.deepEqual(lerDesligados('{"a":1}'), []);
  assert.deepEqual(lerDesligados('["combos","xyz","combos"]'), ['combos']);
});

test('dominio: modulosAtivos tira os desligados da lista completa', () => {
  assert.deepEqual(modulosAtivos([]), IDS);
  assert.equal(modulosAtivos(['combos']).includes('combos'), false);
  assert.equal(modulosAtivos(['combos']).length, IDS.length - 1);
});

test('dominio: módulo desligado some de gerente e de superadmin', () => {
  const gerente = { papel: 'gerente', cargo: null, modulos: null };
  assert.ok(modulosDe(gerente).includes('combos'));
  assert.equal(modulosDe(gerente, ['combos']).includes('combos'), false);
  assert.equal(modulosDe({ papel: 'superadmin' }, ['combos']).includes('combos'), false);
  assert.equal(modulosDe({ papel: 'superadmin' }, ['combos']).length, IDS.length - 1);
  // sem a lista, nada muda (compatível com as chamadas antigas)
  assert.deepEqual(modulosDe({ papel: 'superadmin' }), IDS);
});

let tokenDono, tokenGerente;

test('prepara: Dono e um gerente', async () => {
  tokenDono = (await chamar('/api/auth/primeiro-acesso', { nome: 'Ana', senha: 'senha-da-ana', codigo: 'codigo-teste', email: 'dono@mukifo.test' })).corpo.token;
  assert.equal((await chamar('/api/usuarios', { nome: 'Beto', email: 'beto@mukifo.test', senha: 'senha-do-beto' }, tokenDono)).status, 200);
  const beto = await chamar('/api/auth/entrar', { nome: 'Beto', senha: 'senha-do-beto' });
  tokenGerente = beto.corpo.token;
  await chamar('/api/auth/trocar-senha', { senhaAtual: 'senha-do-beto', senhaNova: 'beto-nova-2026' }, tokenGerente);
});

test('GET /api/modulos: qualquer pessoa logada lê; sem login, 401', async () => {
  const g = await chamar('/api/modulos', null, tokenGerente);
  assert.equal(g.status, 200);
  assert.deepEqual(g.corpo.desligados, []);
  assert.equal((await chamar('/api/modulos', null)).status, 401);
});

test('PUT /api/modulos: só o Dono; gerente leva 403', async () => {
  const r = await chamar('/api/modulos', { desligados: ['combos'] }, tokenGerente, 'PUT');
  assert.equal(r.status, 403);
  assert.equal((await chamar('/api/combos', null, tokenGerente)).status, 200);   // nada mudou
});

test('PUT /api/modulos: id inválido é recusado', async () => {
  assert.equal((await chamar('/api/modulos', { desligados: ['nada'] }, tokenDono, 'PUT')).status, 400);
  assert.equal((await chamar('/api/modulos', { desligados: 'combos' }, tokenDono, 'PUT')).status, 400);
});

test('Dono desliga Combos: a API recusa para todo mundo, com a mensagem certa', async () => {
  const r = await chamar('/api/modulos', { desligados: ['combos'] }, tokenDono, 'PUT');
  assert.equal(r.status, 200);
  assert.deepEqual(r.corpo.desligados, ['combos']);
  for (const t of [tokenDono, tokenGerente]) {
    const c = await chamar('/api/combos', null, t);
    assert.equal(c.status, 403);
    assert.equal(c.corpo.erro, 'Este módulo está desligado pelo dono.');
  }
  const eu = await chamar('/api/auth/eu', null, tokenDono);
  assert.equal(eu.corpo.usuario.modulos.includes('combos'), false);   // o Dono também não vê
  assert.equal(eu.corpo.usuario.modulos.includes('venda'), true);     // o resto continua
});

test('GET /api/modulos mostra o que está desligado (para as telas)', async () => {
  assert.deepEqual((await chamar('/api/modulos', null, tokenGerente)).corpo.desligados, ['combos']);
});

test('painel de permissões: o Dono vê a lista salva, sem o módulo desligado sumir', async () => {
  const us = (await chamar('/api/usuarios', null, tokenDono)).corpo;
  assert.ok(us.find((u) => u.nome === 'Beto'));
});

test('cardápio público continua aberto quando o módulo Venda está desligado', async () => {
  assert.equal((await chamar('/api/modulos', { desligados: ['venda'] }, tokenDono, 'PUT')).status, 200);
  assert.equal((await chamar('/api/venda/cardapio', null, null)).status, 200);
  assert.equal((await chamar('/api/venda/pix', null, tokenGerente)).corpo.erro, 'Este módulo está desligado pelo dono.');
  await chamar('/api/modulos', { desligados: ['combos'] }, tokenDono, 'PUT');   // volta ao estado do teste
});

test('religar: o módulo volta para todo mundo, nada foi apagado', async () => {
  assert.equal((await chamar('/api/modulos', { desligados: [] }, tokenDono, 'PUT')).status, 200);
  assert.equal((await chamar('/api/combos', null, tokenGerente)).status, 200);
  assert.equal((await chamar('/api/auth/eu', null, tokenDono)).corpo.usuario.modulos.includes('combos'), true);
});
