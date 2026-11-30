// Menos idas ao banco na venda, produção e conta do cliente: estes testes seguram o comportamento que não pode mudar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const base = criarD1(['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0034_cancelamento', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap', '0045_desempenho'].map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql')));
const env = { DB: base, ADMIN_TOKEN: 'segredo-teste', PAGAMENTO_WEBHOOK_SECRET: 'whsec', ASSETS: { fetch: () => new Response('x') } };
const chamar = async (caminho, metodo = 'GET', corpo, { token = 'segredo-teste' } = {}) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '9.9.9.9', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), env);
  return { status: r.status, corpo: await r.json() };
};
const cardapio = async () => (await chamar('/api/venda/cardapio', 'GET', null, { token: null })).corpo.categorias.flatMap((c) => c.produtos);

test('+/- item: total certo a cada toque, e a comanda lida no fim reflete a mudança', async () => {
  const p = (await cardapio()).find((x) => x.preco > 0 && !x.tempo);   // produto simples, sem trava de estoque por ficha
  const c = (await chamar('/api/venda/comandas', 'POST', {})).corpo.comanda;
  let r = await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: p.id, delta: 3 });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.comanda.itens.length, 1);
  assert.equal(r.corpo.comanda.itens[0].quantidade, 3);
  assert.equal(r.corpo.comanda.total, Math.round(p.preco * 3 * 100) / 100);
  r = await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: p.id, delta: -1 });
  assert.equal(r.corpo.comanda.itens[0].quantidade, 2);
  assert.equal(r.corpo.comanda.total, Math.round(p.preco * 2 * 100) / 100);
  r = await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: p.id, delta: -2 });
  assert.equal(r.corpo.comanda.itens.length, 0);
  assert.equal(r.corpo.comanda.total, 0);
  const lida = (await chamar(`/api/venda/comandas/${c.id}`)).corpo.comanda;
  assert.deepEqual(lida.itens, []);
  assert.equal(lida.total, 0);
});

test('tirar item que já foi pago além do novo total responde 409 e não mexe em nada', async () => {
  const p = (await cardapio()).find((x) => x.preco > 0 && !x.tempo);
  const c = (await chamar('/api/venda/comandas', 'POST', {})).corpo.comanda;
  await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: p.id, delta: 3 });
  const parcial = await chamar(`/api/venda/comandas/${c.id}/cobrar`, 'POST', { forma: 'dinheiro', valor: p.preco });
  assert.equal(parcial.status, 201);
  assert.equal(parcial.corpo.comanda.status, 'aberta');   // pagou só uma unidade
  const r = await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: p.id, delta: -3 });
  assert.equal(r.status, 409);
  assert.match(r.corpo.erro, /já foi cobrado/);
  const lida = (await chamar(`/api/venda/comandas/${c.id}`)).corpo.comanda;
  assert.equal(lida.itens[0].quantidade, 3);   // o item continua lá (antes, a desfazer, podia sumir)
  assert.equal(lida.total, Math.round(p.preco * 3 * 100) / 100);
  // tirar só o que sobra acima do pago continua permitido
  const ok = await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: p.id, delta: -2 });
  assert.equal(ok.status, 200);
  assert.equal(ok.corpo.comanda.total, Math.round(p.preco * 1 * 100) / 100);
});

test('Pix: depois de salvar, a próxima leitura já mostra a chave nova (cache não segura valor velho)', async () => {
  await chamar('/api/venda/pix', 'PUT', { chave: 'primeira@mukifo.com' });
  assert.equal((await chamar('/api/venda/pix')).corpo.chave, 'primeira@mukifo.com');
  await chamar('/api/venda/pix', 'PUT', { chave: 'segunda@mukifo.com' });
  assert.equal((await chamar('/api/venda/pix')).corpo.chave, 'segunda@mukifo.com');
});

test('tempo padrão: a troca aparece na leitura seguinte, mesmo com a espera em cache', async () => {
  await chamar('/api/venda/tempo-padrao', 'PUT', { minutos: 7 });
  assert.equal((await chamar('/api/venda/tempo-padrao')).corpo.minutos, 7);
  await chamar('/api/venda/tempo-padrao', 'PUT', { minutos: 9 });
  assert.equal((await chamar('/api/venda/tempo-padrao')).corpo.minutos, 9);
});

test('retiradas: devolve pedidos, aguardando e recargas numa resposta só', async () => {
  const r = await chamar('/api/venda/retiradas');
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.corpo.pedidos));
  assert.ok(Array.isArray(r.corpo.aguardando));
  assert.ok(Array.isArray(r.corpo.recargas));
});

test('produção: receita vem do catálogo em cache, e qualquer escrita em produtos limpa o cache', async () => {
  const ficha = base.prepare('SELECT produto_id, insumo_id, quantidade FROM ficha_tecnica LIMIT 1');
  const f = await ficha.first();
  assert.ok(f, 'o seed tem ao menos uma ficha técnica');
  const pedId = 'app-cache-prod';
  await base.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, nome_cliente, celular, token_hash, total, pago_em, expira_em)
    VALUES (?, 'C9', '2026-11-26', 'celular', 'recebido', 'Ana', '51977777777', 'x', 10, datetime('now'), datetime('now', '+15 minutes'))`).bind(pedId).run();
  await base.prepare("INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES (?, ?, 'Item', 1, 10)").bind(pedId, f.produto_id).run();
  const quantidadeNaTela = async () => {
    const corpo = (await chamar('/api/producao')).corpo;
    const pedido = corpo.pedidos.find((x) => x.id === pedId);
    return pedido.itens[0].receita.find((x) => x.insumo !== undefined && x.quantidade !== undefined)?.quantidade;
  };
  const antes = await quantidadeNaTela();
  assert.ok(antes > 0);
  await base.prepare('UPDATE ficha_tecnica SET quantidade = quantidade * 2 WHERE produto_id = ? AND insumo_id = ?').bind(f.produto_id, f.insumo_id).run();
  assert.equal(await quantidadeNaTela(), antes, 'sem escrita pela API, o catálogo em cache ainda é o antigo (até 60 s)');
  await chamar(`/api/produtos/${f.produto_id}`, 'PUT', {});   // qualquer escrita em produtos limpa o cache, mesmo que a edição seja recusada
  assert.ok(Math.abs((await quantidadeNaTela()) - antes * 2) < 0.01);
});

test('preparo: a resposta sai sem esperar o aviso (sem o campo de contagem de avisos)', async () => {
  await base.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, nome_cliente, celular, token_hash, total, pago_em, expira_em)
    VALUES ('app-preparo', 'C10', '2026-11-26', 'celular', 'recebido', 'Bia', '51966666666', 'x', 10, datetime('now'), datetime('now', '+15 minutes'))`).run();
  const r = await chamar('/api/producao/app-preparo/preparo', 'POST', { acao: 'pronto' });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.ok, true);
  assert.equal((await base.prepare("SELECT status FROM pedido WHERE id = 'app-preparo'").first()).status, 'pronto');
});

test('comanda esquecida de dia anterior fecha sozinha; com pagamento ou de hoje, não', async () => {
  const { fecharVencidas } = await import('../src/cancelamento.js');
  const p = (await cardapio()).find((x) => x.preco > 0 && !x.tempo);
  const nova = async () => { const c = (await chamar('/api/venda/comandas', 'POST', {})).corpo.comanda; await chamar(`/api/venda/comandas/${c.id}/itens`, 'POST', { produto_id: p.id, delta: 1 }); return c; };
  const velha = await nova(), paga = await nova(), hoje = await nova();
  await base.prepare("UPDATE pedido SET dia = '2026-01-01' WHERE id IN (?, ?)").bind(velha.id, paga.id).run();
  await base.prepare("INSERT INTO cobranca (pedido_id, forma, valor, status, operador) VALUES (?, 'dinheiro', 1, 'paga', 'x')").bind(paga.id).run();
  const n = await fecharVencidas(base, '2026-06-01');
  assert.ok(n >= 1);
  const st = async (id) => (await base.prepare('SELECT status FROM pedido WHERE id = ?').bind(id).first()).status;
  assert.equal(await st(velha.id), 'cancelado');
  assert.equal(await st(paga.id), 'aberta');
  assert.equal(await st(hoje.id), 'aberta');
  const reg = await base.prepare('SELECT operador, motivo, itens FROM cancelamento WHERE pedido_id = ?').bind(velha.id).first();
  assert.equal(reg.operador, 'sistema');
  assert.match(reg.motivo, /expirou/);
  assert.match(reg.itens, /1× /);
  assert.equal(await fecharVencidas(base, '2026-06-01'), 0);   // não registra duas vezes
});
