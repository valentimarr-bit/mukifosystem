// insumo.saldo é um cache de SUM(movimento_estoque): a migração 0045 preenche e os gatilhos mantêm igual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { criarD1 } from './d1-falso.js';
import { comandosSql } from '../src/banco/dividir.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort();
const anteriores = migracoes.filter((f) => f < '0045');
const nova = arq('../migrations/0045_desempenho.sql');

// gerador determinístico (o teste repete sempre igual)
let semente = 20261130;
const sorteio = (n) => { semente = (Math.imul(semente, 1103515245) + 12345) & 0x7fffffff; return semente % n; };

async function conferir(db, msg) {
  const { results } = await db.prepare(`SELECT i.id, i.saldo AS s, COALESCE((SELECT SUM(quantidade) FROM movimento_estoque WHERE insumo_id = i.id), 0) AS soma FROM insumo i`).all();
  assert.ok(results.length > 0, 'há insumos no seed');
  for (const r of results) assert.ok(Math.abs(r.s - r.soma) < 1e-9, `${msg}: insumo ${r.id} saldo ${r.s} × soma ${r.soma}`);
}

test('o divisor de SQL mantém cada CREATE TRIGGER inteiro (ponto e vírgula dentro do BEGIN ... END)', () => {
  const cmds = comandosSql("CREATE TRIGGER t AFTER INSERT ON x BEGIN UPDATE a SET b = 1; UPDATE a SET c = CASE WHEN 1 THEN 2 ELSE 3 END; END;\nSELECT 'a;b' AS t;");
  assert.equal(cmds.length, 2);
  assert.match(cmds[0], /^CREATE TRIGGER t[\s\S]*END$/);
  assert.equal(cmds[1], "SELECT 'a;b' AS t");
  const trig = comandosSql(readFileSync(nova, 'utf-8')).filter((c) => /^CREATE TRIGGER/i.test(c));
  assert.equal(trig.length, 3);
  for (const c of trig) assert.match(c, /BEGIN[\s\S]*;[\s\S]*END$/);
});

test('a migração 0045 preenche o saldo do que já existia, e os gatilhos acompanham inserções, mudanças e apagamentos', async () => {
  const db = criarD1([...anteriores.map((f) => arq('../migrations/' + f)), arq('../seed/seed.sql')]);
  const ids = (await db.prepare('SELECT id FROM insumo').all()).results.map((r) => r.id);

  // movimentos já existentes antes da migração (a conta tem que bater depois do preenchimento)
  for (let k = 0; k < 300; k++) await db.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade) VALUES (?, 'compra', ?)").bind(ids[sorteio(ids.length)], Math.round((sorteio(2000) - 500) ) / 1000).run();

  for (const cmd of comandosSql(readFileSync(nova, 'utf-8'))) await db.prepare(cmd).run();
  await conferir(db, 'logo após a migração');

  // o banco continua o mesmo: movimentos não foram alterados nem perdidos
  const antes = (await db.prepare('SELECT COUNT(*) AS n FROM movimento_estoque').first()).n;
  assert.equal(antes, 300);

  for (let rodada = 0; rodada < 5; rodada++) {
    for (let k = 0; k < 60; k++) await db.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade) VALUES (?, 'venda', ?)").bind(ids[sorteio(ids.length)], -Math.round(sorteio(900)) / 1000 - 0.001).run();
    const linhas = (await db.prepare('SELECT id, insumo_id FROM movimento_estoque ORDER BY id').all()).results;
    for (let k = 0; k < 20; k++) await db.prepare('DELETE FROM movimento_estoque WHERE id = ?').bind(linhas[sorteio(linhas.length)].id).run();
    const vivos = (await db.prepare('SELECT id FROM movimento_estoque').all()).results;
    for (let k = 0; k < 20; k++) {
      const alvo = vivos[sorteio(vivos.length)].id;
      await db.prepare('UPDATE movimento_estoque SET quantidade = ? WHERE id = ?').bind(Math.round(sorteio(4000) - 2000) / 100, alvo).run();
      await db.prepare('UPDATE movimento_estoque SET insumo_id = ? WHERE id = ?').bind(ids[sorteio(ids.length)], alvo).run();
    }
    await conferir(db, `rodada ${rodada}`);
  }
});
