// Importar o relatório de vendas do sistema de caixa (uma linha por venda, sem itens): faturamento e horários, sem estoque, sem contar em dobro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { periodo } from '../src/desempenho.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const env = {
  DB: criarD1(['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap', '0045_whats_aviso_pedido', '0046_fornecedor_confianca', '0047_atividades', '0048_cardapio_fichas', '0049_pedidos_telas', '0050_tarefa_foto_opcional', '0051_categoria_setor', '0052_previsao_ajuste', '0053_embalagem_canal', '0054_salao_mesas', '0055_salao_garcom', '0056_campeonato_chamada', '0057_salao_mapa', '0058_feriados_jogos', '0059_quem_preparou', '0060_sugestao_aplicada', '0061_insumo_cadastro'].map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql'))),
  ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') },
};
const chamar = async (caminho, metodo = 'GET', corpo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '9.9.9.9', authorization: 'Bearer segredo-teste' } }), env);
  return { status: r.status, corpo: await r.json() };
};
const L = (venda, data, total, cliente = '') => ({ Venda: venda, Data: data, Cliente: cliente, 'Total R$': total });
const ARQ = [
  L('010.0001', '14/11/2025 22:10', '20,00'), L('010.0002 (comanda 4)', '14/11/2025 23:40', '1.030,50', 'Fulano'),
  L('011.0003', '15/11/2025 01:30', '15,00'),          // madrugada: conta para o dia 14 (turno)
  L('011.0004', '16/11/2025 21:00', '40,00'),          // dia que já tem venda no Mukifo: pula
  { Venda: '', Data: '', Cliente: '', 'Total R$': '1.105,50' },   // linha do total no fim
];

test('vendas do caixa: confere, grava sem estoque, pula dia já lançado, não duplica e desfaz', async () => {
  const mov0 = (await env.DB.prepare('SELECT COUNT(*) AS n FROM movimento_estoque').first()).n;
  await env.DB.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, total, pago_em) VALUES ('bal-1', 'A1', '2025-11-16', 'balcao', 'entregue', 30, '2025-11-17 00:00:00')`).run();
  const sim = await chamar('/api/planilhas/vendas_caixa?simular=1', 'POST', { linhas: ARQ });
  assert.equal(sim.status, 200); assert.equal(sim.corpo.ok, true); assert.equal(sim.corpo.simulado, true);
  assert.equal(sim.corpo.criados, 3);
  assert.equal(sim.corpo.resumo.vendas, 4); assert.equal(sim.corpo.resumo.soma, 1105.5); assert.equal(sim.corpo.resumo.rodape, 1105.5);
  assert.deepEqual([...sim.corpo.resumo.pulados], ['2025-11-16']); assert.equal(sim.corpo.resumo.puladas, 1);
  assert.ok(sim.corpo.avisos.some((a) => /conferido/.test(a)));
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM pedido WHERE origem = 'caixa'").first()).n, 0, 'simular não grava');

  const ok = await chamar('/api/planilhas/vendas_caixa', 'POST', { linhas: ARQ });
  assert.equal(ok.corpo.ok, true); assert.equal(ok.corpo.criados, 3);
  const ps = (await env.DB.prepare("SELECT id, numero, dia, total, pago_em, terminal, nome_cliente FROM pedido WHERE origem = 'caixa' ORDER BY pago_em").all()).results;
  assert.equal(ps.length, 3);
  assert.equal(ps[0].id, 'cx-010.0001'); assert.equal(ps[0].pago_em, '2025-11-15 01:10:00'); assert.equal(ps[0].dia, '2025-11-14'); assert.equal(ps[0].terminal, '010');
  assert.equal(ps[1].total, 1030.5); assert.equal(ps[1].numero, '010.0002 (comanda 4)'); assert.equal(ps[1].nome_cliente, 'Fulano');
  assert.equal(ps[2].dia, '2025-11-14', '01h30 do dia 15 é do turno do dia 14');
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM movimento_estoque').first()).n, mov0, 'não mexe no estoque');

  const de2 = await chamar('/api/planilhas/vendas_caixa', 'POST', { linhas: ARQ });
  assert.equal(de2.corpo.criados, 0); assert.equal(de2.corpo.atualizados, 3);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM pedido WHERE origem = 'caixa'").first()).n, 3, 'importar de novo não duplica');

  const per = await periodo(env.DB, '2025-11-14', '2025-11-14');
  assert.equal(per.fat, 1065.5); assert.equal(per.vendas, 3);
  assert.ok(per.hora.some((h) => h.hora === 22) && per.hora.some((h) => h.hora === 1), 'horários entram na análise');

  const ex = await chamar('/api/planilhas/vendas_caixa');
  assert.equal(ex.corpo.linhas.length, 3); assert.equal(ex.corpo.linhas.at(-1).data, '14/11/2025 22:10');

  const zerar = await chamar('/api/zerar-testes', 'POST', { confirmar: 'ZERAR' });
  assert.equal(zerar.status, 200);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM pedido WHERE origem = 'caixa'").first()).n, 3, 'Zerar testes não apaga o histórico do caixa');

  const des = await chamar('/api/planilhas/vendas_caixa', 'DELETE');
  assert.equal(des.status, 200); assert.equal(des.corpo.apagados, 3);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM pedido WHERE origem = 'caixa'").first()).n, 0);
});

test('vendas do caixa: em modo teste, as vendas de teste do app não bloqueiam o dia; o relatório importado bloqueia', async () => {
  await env.DB.prepare("INSERT INTO configuracao (chave, valor) VALUES ('modo_teste', 'sim') ON CONFLICT (chave) DO UPDATE SET valor = 'sim'").run();
  await env.DB.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, total, pago_em) VALUES ('bal-t', 'T1', '2025-11-20', 'balcao', 'entregue', 15, '2025-11-21 00:00:00')`).run();
  await env.DB.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, total) VALUES ('rel-2025-11-21', 'R', '2025-11-21', 'relatorio', 'entregue', 500)`).run();
  const r = await chamar('/api/planilhas/vendas_caixa?simular=1', 'POST', { linhas: [L('030.0001', '20/11/2025 22:00', '50,00'), L('030.0002', '21/11/2025 22:00', '60,00')] });
  assert.equal(r.corpo.criados, 1); assert.deepEqual([...r.corpo.resumo.pulados], ['2025-11-21']);
  await env.DB.prepare("UPDATE configuracao SET valor = 'nao' WHERE chave = 'modo_teste'").run();
  const r2 = await chamar('/api/planilhas/vendas_caixa?simular=1', 'POST', { linhas: [L('030.0001', '20/11/2025 22:00', '50,00')] });
  assert.equal(r2.corpo.criados, 0, 'fora do modo teste, venda do app bloqueia o dia');
});

test('vendas do caixa: erro em qualquer linha não grava nada; limite por parte', async () => {
  const r = await chamar('/api/planilhas/vendas_caixa', 'POST', { linhas: [L('010.0009', '14/11/2025 22:10', '10,00'), L('010.0010', '2025-11-14', '10,00'), L('010.0011', '14/11/2025 22:12', 'abc')] });
  assert.equal(r.corpo.ok, false); assert.equal(r.corpo.total_erros, 2); assert.equal(r.corpo.erros[0].linha, 3);
  assert.equal((await env.DB.prepare("SELECT COUNT(*) AS n FROM pedido WHERE id = 'cx-010.0009'").first()).n, 0);
  const muitas = Array.from({ length: 1001 }, (_, i) => L('001.' + i, '14/11/2025 22:10', '1,00'));
  assert.equal((await chamar('/api/planilhas/vendas_caixa', 'POST', { linhas: muitas })).status, 400);
});

test('tela: CSV lido como texto, envio em partes, desfazer, e a planilha aparece na lista', () => {
  const p = readFileSync(arq('../public/planilhas.js'), 'utf8'), f = readFileSync(arq('../public/financeiro.js'), 'utf8');
  assert.match(p, /type: 'string', raw: true/); assert.match(p, /D\.lote/); assert.match(p, /Desfazer importação/);
  assert.match(f, /'vendas_caixa', 'fornecedores'/);
});
