// O banco se monta sozinho no primeiro acesso (deploy só por cliques, sem terminal).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { MIGRACOES } from '../src/banco/sql.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));

test('src/banco/sql.js está em dia com migrations/ e seed/ (senão: npm run sql:embutir)', () => {
  const antes = readFileSync(arq('../src/banco/sql.js'), 'utf-8');
  execFileSync(process.execPath, [arq('../scripts/embutir_sql.mjs')]);
  assert.equal(readFileSync(arq('../src/banco/sql.js'), 'utf-8'), antes);
});

test('banco vazio: o primeiro acesso cria as tabelas e carrega a planilha', async () => {
  const env = { DB: criarD1(), ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') } };
  const r = await (await worker.fetch(new Request('https://x.test/api/saude'), env)).json();
  assert.match(r.banco, /conectado \(78 insumos\)/);
  const est = await (await worker.fetch(new Request('https://x.test/api/estoque?dia=quinta', { headers: { authorization: 'Bearer segredo-teste' } }), env)).json();
  assert.equal(est.itens.length, 78);
  const { results } = await env.DB.prepare('SELECT nome FROM _mukifo_migracao ORDER BY nome').all();
  assert.deepEqual(results.map((x) => x.nome), [...MIGRACOES.map((m) => m.nome), 'seed', 'categorias-v1'].sort());
});

test('banco já montado pelo terminal: não recarrega nem apaga nada', async () => {
  const db = criarD1([arq('../migrations/0001_inicial.sql'), arq('../migrations/0002_lista_compras.sql'), arq('../migrations/0003_usuarios.sql'), arq('../migrations/0004_fotos.sql'), arq('../migrations/0005_alerta_estoque.sql'), arq('../migrations/0006_venda.sql'), arq('../migrations/0007_cliente.sql'), arq('../migrations/0008_combos.sql'), arq('../migrations/0009_trava_estoque.sql'), arq('../migrations/0010_estoque_recomendado.sql'), arq('../migrations/0011_indices.sql'), arq('../migrations/0012_financeiro.sql'), arq('../migrations/0013_clientes_e_dias.sql'), arq('../migrations/0014_indices_estoque.sql'), arq('../migrations/0015_recuperar_senha.sql'), arq('../migrations/0016_auditoria.sql'), arq('../migrations/0017_tempo_preparo.sql'), arq('../migrations/0018_pronta_entrega.sql'), arq('../migrations/0019_entrega_parcial.sql'), arq('../migrations/0020_carteira.sql'), arq('../migrations/0021_item_pronto.sql'), arq('../migrations/0022_campeonato.sql'), arq('../migrations/0023_gateway.sql'), arq('../migrations/0024_sinuca.sql'), arq('../migrations/0025_nota_fiscal.sql'), arq('../migrations/0026_fiscal.sql'), arq('../migrations/0027_pix_monitor.sql'), arq('../migrations/0028_canais.sql'), arq('../migrations/0029_whatsapp.sql'), arq('../migrations/0030_consentimento_whats.sql'), arq('../migrations/0031_campeonato_nivel.sql'), arq('../migrations/0032_jogador_titulo.sql'), arq('../migrations/0033_sinuca_resultado.sql'), arq('../migrations/0035_seguranca.sql'), arq('../migrations/0037_promocao.sql'), arq('../migrations/0038_converter_promos.sql'), arq('../migrations/0039_foto_original.sql'), arq('../migrations/0040_promo_kit_guri.sql'), arq('../migrations/0041_email_usuario.sql'), arq('../migrations/0042_whats_confirmar.sql'), arq('../migrations/0043_email_confirmacao.sql'), arq('../migrations/0044_infinitetap.sql'), arq('../migrations/0045_whats_aviso_pedido.sql'), arq('../migrations/0046_fornecedor_confianca.sql'), arq('../migrations/0047_atividades.sql'), arq('../migrations/0048_cardapio_fichas.sql'), arq('../migrations/0049_pedidos_telas.sql'), arq('../migrations/0050_tarefa_foto_opcional.sql'), arq('../migrations/0051_categoria_setor.sql'), arq('../migrations/0052_previsao_ajuste.sql'), arq('../migrations/0053_embalagem_canal.sql'), arq('../migrations/0054_salao_mesas.sql'), arq('../migrations/0055_salao_garcom.sql'), arq('../migrations/0056_campeonato_chamada.sql'), arq('../migrations/0057_salao_mapa.sql'), arq('../migrations/0058_feriados_jogos.sql'), arq('../migrations/0059_quem_preparou.sql'), arq('../seed/seed.sql')]);
  await db.prepare("UPDATE insumo SET nome = 'MARCA' WHERE id = 1").run(); // se o seed rodasse de novo, a marca sumiria
  const env = { DB: db, ASSETS: { fetch: () => new Response('x') } };
  const r = await (await worker.fetch(new Request('https://x.test/api/saude'), env)).json();
  assert.match(r.banco, /78 insumos/);
  assert.equal((await db.prepare('SELECT nome FROM insumo WHERE id = 1').first()).nome, 'MARCA');
});

test('cópia zerada (SEM_DADOS=1): cria tabelas e padrões, mas nenhum insumo, produto, ficha, fornecedor ou venda', async () => {
  const env = { DB: criarD1(), SEM_DADOS: '1', ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') } };
  const r = await (await worker.fetch(new Request('https://x.test/api/saude'), env)).json();
  assert.match(r.banco, /conectado \(0 insumos\)/);
  for (const t of ['insumo', 'produto', 'fornecedor', 'ficha_tecnica', 'venda', 'pedido', 'cliente', 'movimento_estoque', 'promocao']) {
    const ok = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?").bind(t).first();
    if (!ok) continue; // tabela com outro nome: só confere as que existem
    const n = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first();
    assert.equal(n.n, 0, `${t} deveria estar vazia`);
  }
  const { results } = await env.DB.prepare('SELECT nome FROM _mukifo_migracao').all();
  assert.ok(results.some((x) => x.nome === 'seed'), 'a carga fica marcada como feita, para nunca rodar depois');
});
