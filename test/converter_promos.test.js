// Migração 0038: os 6 PROMO viram promoção pausada no produto normal e o PROMO é arquivado (ativo = 0).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { criarD1 } from './d1-falso.js';
import { comandosSql } from '../src/banco/dividir.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const MIGRACOES_ANTES = ['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0034_cancelamento', '0035_seguranca', '0037_promocao'];
// Os pares da migração: [PROMO, normal].
const PARES = [
  ['MUKIFO PROMO', 'MUKIFO'],
  ['JAGERBOMB PROMO JAGERDAY', 'JAGERBOMB 700ML'],
  ["KURTZ N COKE PROMO JAGERDAY", "KURTZ N' COKE 700ML"],
  ['KIT DOS GURI PROMO', 'KIT DOS GURI'],
  ['LITRÃO BRAHMA PROMO', 'BRAHMA CHOPP LITRAO 1L'],
  ['LITRÃO ORIGINAL PROMO', 'ORIGINAL GARRAFA 1L'],
];
const PRECO_PROMO = { 'MUKIFO PROMO': 22, 'JAGERBOMB PROMO JAGERDAY': 35, "KURTZ N COKE PROMO JAGERDAY": 30, 'KIT DOS GURI PROMO': 22, 'LITRÃO BRAHMA PROMO': 14, 'LITRÃO ORIGINAL PROMO': 18 };

const base = () => criarD1(MIGRACOES_ANTES.map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql')));
// Roda o arquivo da migração como o Worker faz: um comando por vez, num lote.
const migrar = (db) => db.batch(comandosSql(readFileSync(arq('../migrations/0038_converter_promos.sql'), 'utf-8')).map((c) => db.prepare(c)));
const linhas = async (db, sql, ...p) => (await db.prepare(sql).bind(...p).all()).results;
const produto = async (db, nome) => db.prepare('SELECT id, ativo FROM produto WHERE nome_normalizado = ?').bind(nome).first();

test('migração cria promoção pausada no produto normal e arquiva o PROMO', async () => {
  const db = base();
  await migrar(db);
  for (const [promo, normal] of PARES) {
    const p = await produto(db, normal);
    const rows = await linhas(db, 'SELECT preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo FROM promocao WHERE produto_id = ?', p.id);
    assert.equal(rows.length, 1, `${normal} deve ter 1 promoção`);
    assert.equal(rows[0].preco, PRECO_PROMO[promo], `preço de ${normal}`);
    assert.equal(rows[0].ativo, 0, `${normal} deve vir pausada`);
    assert.equal(rows[0].dias, null);
    assert.equal(rows[0].hora_inicio, null);
    assert.equal(rows[0].data_inicio, null);
    const pr = await produto(db, promo.normalize('NFC'));
    assert.equal(pr.ativo, 0, `${promo} deve ficar arquivado`);
  }
});

test('rodar a migração duas vezes não duplica promoções', async () => {
  const db = base();
  await migrar(db);
  await migrar(db);
  for (const [, normal] of PARES) {
    const p = await produto(db, normal);
    const n = await db.prepare('SELECT COUNT(*) AS n FROM promocao WHERE produto_id = ?').bind(p.id).first();
    assert.equal(n.n, 1, `${normal} não pode ter promoção repetida`);
  }
});

test('produto que não existe no banco não faz nada', async () => {
  const db = base();
  // Simula um banco sem o MUKIFO normal (nome diferente): nada deve dar erro nem criar promoção.
  await db.prepare("UPDATE produto SET nome_normalizado = 'MUKIFO RENOMEADO' WHERE nome_normalizado = 'MUKIFO'").run();
  await migrar(db);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM promocao p JOIN produto q ON q.id = p.produto_id WHERE q.nome_normalizado = 'MUKIFO RENOMEADO'").first();
  assert.equal(n.n, 0, 'não cria promoção sem o produto normal');
  const promo = await produto(db, 'MUKIFO PROMO');
  assert.equal(promo.ativo, 1, 'sem o normal, o PROMO continua ativo');
  // Os outros pares continuam sendo convertidos.
  const jag = await produto(db, 'JAGERBOMB 700ML');
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM promocao WHERE produto_id = ?').bind(jag.id).first()).n, 1);
});

test('nada é apagado: os produtos PROMO continuam no banco', async () => {
  const db = base();
  const antes = (await db.prepare('SELECT COUNT(*) AS n FROM produto').first()).n;
  await migrar(db);
  const depois = (await db.prepare('SELECT COUNT(*) AS n FROM produto').first()).n;
  assert.equal(depois, antes);
});
