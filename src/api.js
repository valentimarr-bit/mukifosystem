// Rotas da API do Mukifo (Cloudflare D1 em env.DB).
import { usuarioLogado, rotearAuth, ROTAS_SEM_EMAIL } from './auth.js';
import { rotearFotos } from './fotos.js';
import { rotearProdutos } from './produtos.js';
import { rotearPromocoes, carregarPromocoes } from './promocao.js';
import { precoDaHora } from './dominio/promocao.js';
import { rotearVenda } from './venda.js';
import { rotearCliente } from './cliente.js';
import { rotearCombos } from './combos.js';
import { getDesempenho } from './desempenho.js';
import { rotearFinanceiro } from './financeiro.js';
import { rotearPlanilhas } from './planilhas.js';
import { rotearFornecedores } from './fornecedores.js';
import { rotearInsumos, lerFolgasConfianca } from './insumos.js';
import { rotearAtividades } from './atividades.js';
import { comandosProducao } from './producao_insumo.js';
import { rotearOpcionais } from './opcionais.js';
import { rotearImpressao } from './impressao.js';
import { rotearPrevisao, carregarFatores } from './previsao.js';
import { rotearInicio } from './inicio.js';
import { rotearSalao } from './salao.js';
import { rotearRelatorios } from './relatorios.js';
import { rotearTelao } from './telao.js';
import { rotearConta, rotearClientes, clienteLogado } from './clientes.js';
import { rotearWebhookWhats } from './whats_confirmar.js';
import { rotearCarteira } from './carteira.js';
import { rotearCampeonato } from './campeonato.js';
import { rotearSinuca } from './sinuca.js';
import { rotearFiscal } from './fiscal.js';
import { rotearCanais } from './canais.js';
import { rotearPagamentos } from './pagamentos/aviso.js';
import { rotearAuditoria } from './auditoria.js';
import { rotearEmail } from './email_rotas.js';
import { confirmarEmail } from './confirmar_email.js';
import { rotearProducao } from './producao.js';
import { rotearSinucaApp } from './diretor_sinuca.js';
import { rotearCancelamento } from './cancelamento.js';
import { rotearPerdas } from './perdas.js';
import { getAlertasEstoque } from './alertas_estoque.js';
import { getSistemaInfo } from './versao.js';
import { rotearIngredientes } from './ingredientes.js';
import { moduloDaRota } from './dominio/modulos.js';
import {
  normalizarNome, painelEstoque, consumoPorVendas, cmv, produtosSemFicha, sugestaoCompra,
} from './dominio/estoque.js';

export function json(dados, status = 200) {
  return new Response(JSON.stringify(dados), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
}
const erro = (msg, status = 400) => json({ erro: msg }, status);
const r2 = (x) => Math.round(x * 100) / 100;

// ---------------- leitura do banco ----------------

export async function carregarInsumos(db) {
  const { results } = await db.prepare(
    `SELECT i.*, f.nome AS fornecedor, COALESCE(i.confianca, f.confianca) AS confianca_efetiva, COALESCE(i.entrega_dias, f.entrega_dias) AS entrega_efetiva
     FROM insumo i LEFT JOIN fornecedor f ON f.id = i.fornecedor_id WHERE i.ativo = 1 ORDER BY i.id`).all();
  const lista = results.map((i) => ({ ...i, consumo_inteiro: !!i.consumo_inteiro, producao_propria: !!i.producao_propria }));
  await custoDosBeneficiados(db, lista);
  return lista;
}

/** Beneficiado (feito em casa) sem preço de compra: o custo por embalagem sai da ficha de produção (soma dos ingredientes ÷ rendimento).
 *  Vale em cadeia (um beneficiado dentro de outro): repete algumas vezes até estabilizar. */
async function custoDosBeneficiados(db, lista) {
  const proprios = lista.filter((i) => i.producao_propria && i.preco_unidade == null && i.preco_referencia == null);
  if (!proprios.length) return;
  let linhas = [];
  try { linhas = (await db.prepare('SELECT insumo_id, ingrediente_id, quantidade FROM ficha_producao').all()).results; } catch { return; }
  const porId = new Map(lista.map((i) => [i.id, i]));
  for (let volta = 0; volta < 4; volta++) {
    for (const i of proprios) {
      const ls = linhas.filter((l) => l.insumo_id === i.id); if (!ls.length) continue;
      let total = 0, completo = true;
      for (const l of ls) {
        const g = porId.get(l.ingrediente_id), preco = g ? precoDe(g) : null;
        if (preco == null) { completo = false; continue; }
        total += (l.quantidade / (g.conteudo || 1)) * preco;
      }
      if (completo && total > 0) i.preco_unidade = total / (Number(i.rendimento) || 1);
    }
  }
}

export async function carregarProdutos(db) {
  const [{ results: prods }, { results: linhas }] = await Promise.all([
    db.prepare('SELECT * FROM produto WHERE ativo = 1 ORDER BY id').all(),
    db.prepare('SELECT ft.produto_id, ft.quantidade, ft.observacao, ft.canal, i.nome AS insumo FROM ficha_tecnica ft JOIN insumo i ON i.id = ft.insumo_id').all(),
  ]);
  const porProduto = new Map(prods.map((p) => [p.id, { ...p, baixa_estoque: !!p.baixa_estoque, ficha: [], ficha_delivery: [] }]));
  // `ficha` = o que vale no salão (previsão de compras e estoque partem do salão); embalagem do delivery fica à parte.
  for (const l of linhas) porProduto.get(l.produto_id)?.[l.canal === 'delivery' ? 'ficha_delivery' : 'ficha'].push({ insumo: l.insumo, quantidade: l.quantidade, observacao: l.observacao, canal: l.canal });
  return [...porProduto.values()];
}

/** Vendas agrupadas por dia (todas as origens), no formato que mediasPorDia espera. */
export async function carregarHistorico(db) {
  const [{ results }, { results: fora }] = await Promise.all([
    db.prepare(`SELECT p.dia, ip.nome AS produto, SUM(ip.quantidade) AS quantidade
                FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id
                WHERE p.status NOT IN ('cancelado', 'aguardando_pagamento', 'aberta')
                GROUP BY p.dia, ip.nome ORDER BY p.dia`).all(),
    db.prepare('SELECT dia, motivo FROM dia_fora_da_media').all(),
  ]);
  const motivo = new Map(fora.map((f) => [f.dia, f.motivo]));
  const dias = new Map();
  for (const r of results) {
    if (!dias.has(r.dia)) dias.set(r.dia, { dia: r.dia, fora_da_media: motivo.get(r.dia) ?? null, itens: [] });
    dias.get(r.dia).itens.push({ produto: r.produto, quantidade: r.quantidade });
  }
  return [...dias.values()];
}

export async function estoqueAtual(db) {
  const { results } = await db.prepare(
    'SELECT i.nome, COALESCE(SUM(m.quantidade), 0) AS q FROM insumo i LEFT JOIN movimento_estoque m ON m.insumo_id = i.id GROUP BY i.id').all();
  return new Map(results.map((r) => [r.nome, r.q]));
}

export async function folga(db) {
  const r = await db.prepare("SELECT valor FROM configuracao WHERE chave = 'folga_minimo'").first();
  return r ? Number(r.valor) : 0.2;
}

const diaCompra = (url) => (url.searchParams.get('dia') === 'segunda' ? 'segunda' : 'quinta');
// 'estoque' = lista pelo que está faltando AGORA, sem depender do dia da semana.
const modoDaLista = (v) => (v === 'estoque' ? 'estoque' : v === 'segunda' ? 'segunda' : 'quinta');
const precoDe = (i) => i.preco_unidade ?? i.preco_referencia ?? null;

// ---------------- rotas de leitura ----------------

async function getEstoque(db, url) {
  const dia = diaCompra(url);
  const [insumos, produtos, historico, atual, f, fc] = await Promise.all([
    carregarInsumos(db), carregarProdutos(db), carregarHistorico(db), estoqueAtual(db), folga(db), lerFolgasConfianca(db)]);
  const painel = painelEstoque({ insumos, produtos, historico, atual, dia, folga: f, folgaConfianca: fc, fatores: await carregarFatores(db) });
  const porNome = new Map(insumos.map((i) => [i.nome, i]));
  return json({
    dia, folga: f, folga_confianca: fc,
    itens: painel.filter((l) => porNome.get(l.insumo)?.controla_estoque !== 0).map((l) => {
      const i = porNome.get(l.insumo);
      return {
        insumo_id: i.id, insumo: l.insumo, tipo: i.tipo, embalagem: i.embalagem, atual: r2(l.atual),
        minimo_alerta: i.minimo_alerta ?? null, alerta: i.minimo_alerta != null && r2(l.atual) <= i.minimo_alerta,
        minimo_segunda: l.minimo_segunda, minimo_quinta: l.minimo_quinta, auto_segunda: l.auto_segunda, auto_quinta: l.auto_quinta,
        estoque_recomendado_segunda: i.estoque_recomendado_segunda ?? null, estoque_recomendado_quinta: i.estoque_recomendado_quinta ?? null, sugestao: l.sugestao, situacao: l.situacao,
        fornecedor: i.fornecedor, producao_propria: i.producao_propria,
        confianca: l.confianca, entrega_dias: l.entrega_dias, antecedencia_segunda: l.antecedencia_segunda, antecedencia_quinta: l.antecedencia_quinta,
      };
    }),
  });
}

/** Calcula a lista de compras sugerida para o dia, agrupada por fornecedor. */
export async function calcularLista(db, dia) {
  const [insumos, produtos, historico, atual, f, fc] = await Promise.all([
    carregarInsumos(db), carregarProdutos(db), carregarHistorico(db), estoqueAtual(db), folga(db), lerFolgasConfianca(db)]);
  const porEstoque = dia === 'estoque';
  const painel = painelEstoque({ insumos, produtos, historico, atual, dia: porEstoque ? 'quinta' : dia, folga: f, folgaConfianca: fc, fatores: await carregarFatores(db) });
  const porNome = new Map(insumos.map((i) => [i.nome, i]));
  const grupos = new Map();
  const producao = [];
  for (const l of painel) {
    const i = porNome.get(l.insumo);
    if (i.controla_estoque === 0) continue;   // não controla estoque: fora da lista de compras
    // Pelo estoque: entra o que acabou, o que está no nível de alerta ou o que não cobre nem até a próxima compra (recomendado de segunda);
    // a quantidade leva o item até o maior recomendado (o de quinta, que cobre o fim de semana).
    const alvo = Math.max(l.minimo_segunda, l.minimo_quinta);
    const precisa = l.atual <= 0 || l.atual < l.minimo_segunda || (i.minimo_alerta != null && l.atual <= i.minimo_alerta);
    const qtd = porEstoque ? (precisa ? sugestaoCompra(i, alvo, l.atual) : 0) : l.sugestao;
    if (!(qtd > 0)) continue;
    if (i.producao_propria) { producao.push({ insumo_id: i.id, insumo: l.insumo, quantidade: qtd, embalagem: i.embalagem }); continue; }
    const fo = i.fornecedor ?? 'Sem fornecedor';
    if (!grupos.has(fo)) grupos.set(fo, { fornecedor: fo, itens: [], total_estimado: 0, tem_preco_estimado: false });
    const g = grupos.get(fo);
    const preco = precoDe(i);
    g.itens.push({ insumo_id: i.id, insumo: l.insumo, quantidade: qtd, embalagem: i.embalagem, preco_unidade: preco,
      tem: r2(l.atual), recomendado: porEstoque ? alvo : dia === 'segunda' ? l.minimo_segunda : l.minimo_quinta, recomendado_manual: l.recomendado_manual,
      antecedencia: porEstoque ? (l.entrega_dias > 0 ? Number(l.entrega_dias) : null) : l.antecedencia, confianca: l.confianca });
    if (preco != null) g.total_estimado = r2(g.total_estimado + preco * qtd);
    if (i.preco_unidade == null) g.tem_preco_estimado = true;
  }
  const { results: forn } = await db.prepare('SELECT nome, como_recebe FROM fornecedor').all();
  const como = new Map(forn.map((x) => [x.nome, x.como_recebe]));
  const lista = [...grupos.values()].map((g) => ({ ...g, como_recebe: como.get(g.fornecedor) ?? null })).sort(ordemFornecedor);
  return { dia, fornecedores: lista, producao, total_estimado: r2(lista.reduce((t, g) => t + g.total_estimado, 0)) };
}
// Hortifruti/Ceasa vai por último, como na planilha.
const ordemFornecedor = (a, b) => (a.fornecedor === 'Ceasa') - (b.fornecedor === 'Ceasa') || a.fornecedor.localeCompare(b.fornecedor, 'pt-BR');

async function getListaCompras(db, url) {
  return json({ ...(await calcularLista(db, modoDaLista(url.searchParams.get('dia')))), gerado_em: new Date().toISOString() });
}

async function getProdutos(db) {
  const [insumos, produtos, promos] = await Promise.all([carregarInsumos(db), carregarProdutos(db), carregarPromocoes(db)]);
  const porNome = new Map(insumos.map((i) => [i.nome, i]));
  const precos = new Map(insumos.map((i) => [i.nome, precoDe(i)]));
  const agora = new Date();
  return json(produtos.map((p) => {
    const c = cmv(p, porNome, precos);
    const lucro = p.preco_venda != null ? p.preco_venda - c : null;
    return {
      id: p.id, produto: p.nome, categoria: p.categoria ?? null, preco_venda: p.preco_venda, cmv: r2(c), cmv_delivery: r2(cmv(p, porNome, precos, 'delivery')), lucro: lucro == null ? null : r2(lucro),
      lucro_pct: lucro == null || !p.preco_venda ? null : Math.round((lucro / p.preco_venda) * 1000) / 10,
      tem_ficha: p.ficha.length > 0 || p.ficha_delivery.length > 0 || !p.baixa_estoque, ficha: p.ficha,
      promo_agora: precoDaHora(p, promos.get(p.id) ?? [], agora).promo,   // 🏷️ badge: tem promoção valendo agora
    };
  }));
}

// ---------------- rotas de escrita (exigem token) ----------------

const autorizado = async (request, env) => !!(await usuarioLogado(request, env));

/** Lê um relatório de vendas no formato do sistema: Produto,UN,Estoque,Qtd. vendida,Total vendas */
export function lerRelatorioCSV(texto) {
  const itens = [];
  for (const linha of texto.split(/\r?\n/).slice(1)) {
    if (!linha.trim()) continue;
    const campos = [];
    let atual = '', aspas = false;
    for (const ch of linha) {
      if (ch === '"') aspas = !aspas;
      else if (ch === ',' && !aspas) { campos.push(atual); atual = ''; } else atual += ch;
    }
    campos.push(atual);
    if (campos.length < 5 || !campos[0].trim()) continue;
    const quantidade = Number(campos[3].replace(/\./g, ''));
    const total = Number(campos[4].replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(quantidade)) continue;
    itens.push({ produto: campos[0].trim(), quantidade, total: Number.isFinite(total) ? total : 0 });
  }
  return itens;
}

/** POST /api/vendas/relatorio  { dia: 'YYYY-MM-DD', csv: '...' } — importa o relatório do dia e dá baixa no estoque. */
async function postRelatorio(db, body) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(body?.dia ?? '')) return erro('Informe o dia no formato AAAA-MM-DD');
  const itens = lerRelatorioCSV(body.csv ?? '');
  if (!itens.length) return erro('Não encontrei nenhuma linha de venda no relatório');
  const id = `rel-${body.dia}`;
  const doBalcao = await db.prepare("SELECT COUNT(*) AS n FROM pedido WHERE origem IN ('balcao', 'celular') AND dia = ? AND status NOT IN ('cancelado', 'aberta', 'aguardando_pagamento')").bind(body.dia).first();
  if (doBalcao.n && !body.forcar) return erro(`Esse dia já tem ${doBalcao.n} venda(s) lançadas na tela de venda do Mukifo. Importar o relatório também contaria tudo em dobro no estoque.`, 409);
  if (await db.prepare('SELECT 1 FROM pedido WHERE id = ?').bind(id).first()) return erro(`O relatório de ${body.dia} já foi importado`, 409);

  const [insumos, produtos] = await Promise.all([carregarInsumos(db), carregarProdutos(db)]);
  const idProduto = new Map(produtos.map((p) => [p.nome_normalizado, p.id]));
  const vendidos = new Map();
  for (const it of itens) vendidos.set(normalizarNome(it.produto), (vendidos.get(normalizarNome(it.produto)) ?? 0) + it.quantidade);
  const baixa = consumoPorVendas(insumos, produtos, vendidos);

  const stmts = [db.prepare(`INSERT INTO pedido (id, numero, dia, origem, status, total) VALUES (?, 'REL', ?, 'relatorio', 'entregue', ?)`)
    .bind(id, body.dia, r2(itens.reduce((s, i) => s + i.total, 0)))];
  for (const it of itens) {
    stmts.push(db.prepare('INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES (?, ?, ?, ?, ?)')
      .bind(id, idProduto.get(normalizarNome(it.produto)) ?? null, it.produto, it.quantidade, it.quantidade ? r2(it.total / it.quantidade) : null));
  }
  for (const i of insumos) {
    const q = baixa.get(i.nome);
    if (q > 0) stmts.push(db.prepare(`INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, motivo, referencia) VALUES (?, 'venda', ?, 'relatório do dia', ?)`).bind(i.id, -q, id));
  }
  await db.batch(stmts);
  return json({ ok: true, dia: body.dia, linhas: itens.length, sem_ficha: produtosSemFicha(produtos, vendidos) }, 201);
}

/** POST /api/contagem  { momento: 'fechamento'|'abertura', usuario, itens: [{insumo, contado}] } */
async function postContagem(db, body) {
  const itens = body?.itens ?? [];
  if (!itens.length) return erro('Nenhum item contado');
  const insumos = new Map((await carregarInsumos(db)).map((i) => [i.nome, i]));
  const atual = await estoqueAtual(db);
  const data = new Date().toISOString();
  const momento = body.momento === 'abertura' ? 'abertura' : 'fechamento';
  const stmts = [];
  const diferencas = [];
  for (const { insumo, contado } of itens) {
    const i = insumos.get(insumo);
    if (!i || !Number.isFinite(Number(contado))) return erro(`Item inválido: ${insumo}`);
    const esperado = atual.get(insumo) ?? 0;
    const dif = Number(contado) - esperado;
    stmts.push(db.prepare('INSERT INTO contagem (data, momento, insumo_id, esperado, contado, usuario) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(data, momento, i.id, esperado, Number(contado), body.usuario ?? null));
    if (Math.abs(dif) > 1e-9) {
      stmts.push(db.prepare(`INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, custo, motivo, usuario) VALUES (?, 'diferenca_contagem', ?, ?, ?, ?)`)
        .bind(i.id, dif, precoDe(i) == null ? null : r2(dif * precoDe(i)), `contagem de ${momento}`, body.usuario ?? null));
      diferencas.push({ insumo, esperado: r2(esperado), contado: Number(contado), diferenca: r2(dif), valor: precoDe(i) == null ? null : r2(dif * precoDe(i)) });
    }
  }
  await db.batch(stmts);
  return json({ ok: true, itens: itens.length, diferencas }, 201);
}

/** Registra uma compra: entrada no estoque e atualização do preço. Devolve {erro} ou {compra_id, total}. */
export async function registrarCompra(db, { fornecedor, data, usuario, itens }) {
  const insumos = new Map((await carregarInsumos(db)).map((i) => [i.nome, i]));
  for (const it of itens) if (!insumos.has(it.insumo) || !(Number(it.quantidade) > 0)) return { erro: `Item inválido: ${it.insumo}` };
  const forn = fornecedor ? await db.prepare('SELECT id FROM fornecedor WHERE nome = ?').bind(fornecedor).first() : null;
  const total = r2(itens.reduce((t, i) => t + (Number(i.valor_pago) || 0), 0));
  const compra = await db.prepare('INSERT INTO compra (fornecedor_id, data, total, registrado_por) VALUES (?, ?, ?, ?) RETURNING id')
    .bind(forn?.id ?? null, data ?? new Date().toISOString().slice(0, 10), total, usuario ?? null).first();
  const stmts = [];
  for (const it of itens) {
    const i = insumos.get(it.insumo);
    const q = Number(it.quantidade);
    const valor = Number(it.valor_pago) || null;
    stmts.push(db.prepare('INSERT INTO item_compra (compra_id, insumo_id, quantidade, valor_pago) VALUES (?, ?, ?, ?)').bind(compra.id, i.id, q, valor));
    if (i.producao_propria) stmts.push(...(await comandosProducao(db, i.id, q, `compra-${compra.id}`, usuario)));   // produção da casa: os ingredientes saem pela ficha de produção
    else stmts.push(db.prepare('INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, custo, referencia, usuario) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(i.id, 'compra', q, valor, `compra-${compra.id}`, usuario ?? null));
    if (valor) stmts.push(db.prepare('UPDATE insumo SET preco_unidade = ? WHERE id = ?').bind(r2(valor / q), i.id));
  }
  await db.batch(stmts);
  return { compra_id: compra.id, total };
}

/** POST /api/compras  { fornecedor, data?, itens: [{insumo, quantidade, valor_pago}] } */
async function postCompra(db, body) {
  const itens = body?.itens ?? [];
  if (!itens.length) return erro('Nenhum item na compra');
  const r = await registrarCompra(db, { ...body, itens });
  return r.erro ? erro(r.erro) : json({ ok: true, ...r }, 201);
}

// ---------------- lista de compras no celular ----------------

async function lerLista(db, id) {
  const lista = await db.prepare('SELECT * FROM lista_compras WHERE id = ?').bind(id).first();
  if (!lista) return null;
  const { results } = await db.prepare(
    `SELECT il.*, i.nome AS insumo, i.embalagem, COALESCE(i.preco_unidade, i.preco_referencia) AS preco_unidade
     FROM item_lista il JOIN insumo i ON i.id = il.insumo_id WHERE il.lista_id = ? ORDER BY il.ordem, il.id`).bind(id).all();
  const grupos = new Map();
  for (const it of results) {
    const f = it.fornecedor ?? 'Sem fornecedor';
    if (!grupos.has(f)) grupos.set(f, { fornecedor: f, itens: [] });
    grupos.get(f).itens.push({ ...it, comprado: !!it.comprado });
  }
  const itens = results.length;
  const comprados = results.filter((i) => i.comprado).length;
  return { ...lista, itens_total: itens, itens_comprados: comprados, fornecedores: [...grupos.values()].sort(ordemFornecedor) };
}

async function getListaAtual(db) {
  const r = await db.prepare("SELECT id FROM lista_compras WHERE status = 'aberta' ORDER BY id DESC LIMIT 1").first();
  return json({ lista: r ? await lerLista(db, r.id) : null });
}

/** POST /api/listas { dia, usuario? } — gera a lista a partir da sugestão (cancela a lista aberta anterior). */
async function postLista(db, body) {
  const dia = modoDaLista(body?.dia);
  const calc = await calcularLista(db, dia);
  await db.prepare("UPDATE lista_compras SET status = 'cancelada' WHERE status = 'aberta'").run();
  const l = await db.prepare('INSERT INTO lista_compras (dia_compra, usuario) VALUES (?, ?) RETURNING id').bind(dia, body?.usuario ?? null).first();
  const stmts = [];
  let ordem = 0;
  for (const g of calc.fornecedores) for (const it of g.itens) {
    stmts.push(db.prepare('INSERT INTO item_lista (lista_id, insumo_id, fornecedor, ordem, quantidade_sugerida) VALUES (?, ?, ?, ?, ?)')
      .bind(l.id, it.insumo_id, g.fornecedor, ordem++, it.quantidade));
  }
  if (stmts.length) await db.batch(stmts);
  return json({ lista: await lerLista(db, l.id) }, 201);
}

/** POST /api/listas/:id/itens { insumo, quantidade } — adiciona um item esquecido. */
async function postItemLista(db, id, body) {
  const lista = await db.prepare("SELECT status FROM lista_compras WHERE id = ?").bind(id).first();
  if (!lista) return erro('Lista não encontrada', 404);
  if (lista.status !== 'aberta') return erro('Esta lista já foi fechada', 409);
  const i = await db.prepare(
    'SELECT i.id, f.nome AS fornecedor FROM insumo i LEFT JOIN fornecedor f ON f.id = i.fornecedor_id WHERE i.nome = ?').bind(body?.insumo ?? '').first();
  const q = Number(body?.quantidade);
  if (!i || !(q > 0)) return erro('Escolha um item e a quantidade');
  await db.prepare(`INSERT INTO item_lista (lista_id, insumo_id, fornecedor, ordem, quantidade_sugerida) VALUES (?, ?, ?, 9999, ?)
                    ON CONFLICT (lista_id, insumo_id) DO UPDATE SET quantidade_sugerida = excluded.quantidade_sugerida`)
    .bind(id, i.id, i.fornecedor ?? 'Sem fornecedor', q).run();
  return json({ lista: await lerLista(db, id) }, 201);
}

/** PATCH /api/listas/:id/itens/:item { comprado?, quantidade_comprada?, valor_pago? } */
async function patchItemLista(db, id, itemId, body) {
  const it = await db.prepare(
    'SELECT il.*, l.status FROM item_lista il JOIN lista_compras l ON l.id = il.lista_id WHERE il.id = ? AND il.lista_id = ?').bind(itemId, id).first();
  if (!it) return erro('Item não encontrado', 404);
  if (it.status !== 'aberta') return erro('Esta lista já foi fechada', 409);
  const comprado = body.comprado === undefined ? !!it.comprado : !!body.comprado;
  const num = (v, atual) => (v === undefined ? atual : v === null || v === '' ? null : Number(v));
  const qc = num(body.quantidade_comprada, it.quantidade_comprada);
  const vp = num(body.valor_pago, it.valor_pago);
  if ((qc != null && !(qc >= 0)) || (vp != null && !(vp >= 0))) return erro('Número inválido');
  await db.prepare('UPDATE item_lista SET comprado = ?, comprado_em = ?, quantidade_comprada = ?, valor_pago = ? WHERE id = ?')
    .bind(comprado ? 1 : 0, comprado ? (it.comprado_em ?? new Date().toISOString()) : null, qc, vp, itemId).run();
  return json({ ok: true });
}

/** POST /api/listas/:id/limpar — descarta a lista aberta (nada entra no estoque). */
async function limparLista(db, id) {
  const r = await db.prepare("UPDATE lista_compras SET status = 'cancelada' WHERE id = ? AND status = 'aberta'").bind(id).run();
  if (!r?.meta?.changes) return erro('Essa lista não está mais aberta.', 409);
  return json({ ok: true });
}

/** POST /api/listas/:id/finalizar — o que foi marcado entra no estoque como compra (uma por fornecedor). */
async function finalizarLista(db, id, body) {
  const lista = await lerLista(db, id);
  if (!lista) return erro('Lista não encontrada', 404);
  if (lista.status !== 'aberta') return erro('Esta lista já foi fechada', 409);
  const compras = [];
  for (const g of lista.fornecedores) {
    const itens = g.itens.filter((i) => i.comprado && (i.quantidade_comprada ?? i.quantidade_sugerida) > 0)
      .map((i) => ({ insumo: i.insumo, quantidade: i.quantidade_comprada ?? i.quantidade_sugerida, valor_pago: i.valor_pago }));
    if (!itens.length) continue;
    const r = await registrarCompra(db, { fornecedor: g.fornecedor, usuario: body?.usuario, itens });
    if (r.erro) return erro(r.erro);
    compras.push({ fornecedor: g.fornecedor, itens: itens.length, ...r });
  }
  await db.prepare("UPDATE lista_compras SET status = 'finalizada', finalizada_em = datetime('now') WHERE id = ?").bind(id).run();
  const faltaram = lista.fornecedores.flatMap((g) => g.itens.filter((i) => !i.comprado).map((i) => i.insumo));
  return json({ ok: true, compras, faltaram });
}

/** PUT /api/alertas { itens: [{ insumo_id, minimo_alerta }] } — define (ou limpa, com null) o nível de alerta de cada item. */
async function putAlertas(db, body) {
  const itens = Array.isArray(body?.itens) ? body.itens : null;
  if (!itens?.length) return erro('Nenhum item para salvar.');
  const stmts = [];
  for (const it of itens) {
    const id = Number(it.insumo_id);
    let v = it.minimo_alerta;
    if (v === '' || v === undefined) v = null;
    if (v !== null) { v = Number(v); if (!Number.isFinite(v) || v < 0) return erro('O nível de alerta precisa ser um número maior ou igual a zero.'); }
    if (!Number.isInteger(id)) return erro('Item inválido.');
    stmts.push(db.prepare('UPDATE insumo SET minimo_alerta = ? WHERE id = ?').bind(v, id));
  }
  await db.batch(stmts);
  return json({ ok: true, salvos: stmts.length });
}

/** PUT /api/recomendados { itens: [{ insumo_id, segunda?, quinta?, estoque_recomendado? }] } — quanto o bar quer ter de cada item
 *  em cada dia de compra (null = automático). `estoque_recomendado` sozinho vale para os dois dias. */
async function putRecomendados(db, body) {
  const itens = Array.isArray(body?.itens) ? body.itens : null;
  if (!itens?.length) return erro('Nenhum item para salvar.');
  const stmts = [];
  const ler = (v) => { if (v === '' || v === undefined || v === null) return null; v = Number(v); return Number.isFinite(v) && v >= 0 && v <= 100000 ? v : NaN; };
  for (const it of itens) {
    const id = Number(it.insumo_id);
    if (!Number.isInteger(id)) return erro('Item inválido.');
    const set = [], b = [];
    for (const [campo, col] of [['segunda', 'estoque_recomendado_segunda'], ['quinta', 'estoque_recomendado_quinta']]) {
      const bruto = campo in it ? it[campo] : 'estoque_recomendado' in it ? it.estoque_recomendado : undefined;
      if (bruto === undefined) continue;
      const v = ler(bruto); if (Number.isNaN(v)) return erro('O estoque recomendado precisa ser um número maior ou igual a zero.');
      set.push(`${col} = ?`); b.push(v);
    }
    if (set.length) stmts.push(db.prepare(`UPDATE insumo SET ${set.join(', ')} WHERE id = ?`).bind(...b, id));
  }
  if (!stmts.length) return erro('Nenhum item para salvar.');
  await db.batch(stmts);
  return json({ ok: true, salvos: stmts.length });
}

import { modoTeste } from './trava.js';

// ---------------- visual da casa (cores e marca padrão para todos os aparelhos) ----------------
const TEMAS_OK = ['escuro', 'claro', 'vinho', 'chimarrao', 'oceano', 'grafite', 'areia', 'contraste'];
async function visualDaCasa(request, env, db) {
  if (request.method === 'GET') {
    const { results } = await db.prepare("SELECT chave, valor FROM configuracao WHERE chave IN ('visual', 'modo_teste')").all();
    const c = Object.fromEntries(results.map((r) => [r.chave, r.valor]));
    let v = null; try { v = c.visual ? JSON.parse(c.visual) : null; } catch { /* vazio */ }
    return json({ visual: v, teste: c.modo_teste === 'sim' });
  }
  if (request.method !== 'PUT') return erro('Método não permitido', 405);
  const eu = await usuarioLogado(request, env);
  if (!eu || eu.papel !== 'superadmin') return erro('Só o superadmin muda o visual da casa.', 403);
  let c; try { c = await request.json(); } catch { return erro('Corpo da requisição não é JSON'); }
  const v = {
    tema: TEMAS_OK.includes(c.tema) ? c.tema : null, acento: /^#[0-9a-fA-F]{6}$/.test(c.acento ?? '') ? c.acento : null,
    raio: ['0', '8', '14', '24'].includes(String(c.raio)) ? String(c.raio) : null, texto: ['0.9', '1', '1.15', '1.3'].includes(String(c.texto)) ? String(c.texto) : '1',
    botoes: ['normal', 'grande', 'extra'].includes(c.botoes) ? c.botoes : 'normal', fonte: ['sistema', 'redonda', 'serifa', 'mono'].includes(c.fonte) ? c.fonte : 'sistema',
    marca: { nome: String(c.marca?.nome ?? '').replace(/[<>]/g, '').trim().slice(0, 30), emoji: String(c.marca?.emoji ?? '').trim().slice(0, 4) },
  };
  await db.prepare("INSERT INTO configuracao (chave, valor) VALUES ('visual', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").bind(JSON.stringify(v)).run();
  return json({ ok: true, visual: v });
}

// ---------------- roteador ----------------

export async function rotearApi(request, env, url) {
  const db = env.DB;
  if (!db) return erro('Banco de dados ainda não configurado (fase 2: ver README)', 503);
  const m = request.method;
  const p = url.pathname;
  if (p === '/api/whatsapp/webhook') return rotearWebhookWhats(request, env);   // público: a Meta chama, sem login (a assinatura é conferida lá)
  // Sem e-mail cadastrado, a API recusa tudo menos o cadastro do e-mail e sair (a tela pede o e-mail).
  if (!ROTAS_SEM_EMAIL.includes(p)) {
    const quem = await usuarioLogado(request, env);
    if (quem?.faltaEmail) return json({ erro: 'Cadastre seu e-mail para continuar.', faltaEmail: true }, 403);
  }
  if (p.startsWith('/api/auth/') || p === '/api/usuarios' || p === '/api/modulos' || p.startsWith('/api/usuarios/')) return rotearAuth(request, env, url);
  if (p === '/api/auditoria') return rotearAuditoria(request, env, url);
  if (m === 'POST' && p === '/api/email/confirmar') return confirmarEmail(request, env);   // público: o link do e-mail
  if (p.startsWith('/api/email/')) return rotearEmail(request, env, url);
  if (p === '/api/visual') return visualDaCasa(request, env, db);
  if (p === '/api/teste') {
    if (request.method === 'PUT') {
      const eu = await usuarioLogado(request, env);
      if (!eu || eu.papel !== 'superadmin') return erro('Só o superadmin liga o modo teste.', 403);
      let c = {}; try { c = await request.json(); } catch { /* vazio */ }
      await db.prepare("INSERT INTO configuracao (chave, valor) VALUES ('modo_teste', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").bind(c.ativo ? 'sim' : 'nao').run();
    }
    return json({ ativo: await modoTeste(db) });
  }
  // Zerar testes (só superadmin): apaga pedidos, cobranças, carteira, caixa e pontos dos clientes. Mantém produtos, estoque, fotos, clientes, usuários e o histórico importado (relatórios e vendas do caixa).
  if (p === '/api/zerar-testes' && m === 'POST') {
    const eu = await usuarioLogado(request, env);
    if (!eu || eu.papel !== 'superadmin') return erro('Só o superadmin zera os testes.', 403);
    let c = {}; try { c = await request.json(); } catch { /* vazio */ }
    if (c.confirmar !== 'ZERAR') return erro('Confirmação ausente.');
    const meus = "(SELECT id FROM pedido WHERE origem NOT IN ('relatorio', 'caixa'))";
    const passos = [
      ["movimento_estoque", `DELETE FROM movimento_estoque WHERE tipo = 'venda' AND referencia IN ${meus}`],
      ["cobranca", `DELETE FROM cobranca WHERE pedido_id IN ${meus}`],
      ["nota_emitida", `DELETE FROM nota_emitida WHERE pedido_id IN ${meus}`],
      ["ponto_mov", 'DELETE FROM ponto_mov'],
      ["cliente_pontos", 'UPDATE cliente SET pontos = 0, pontos_total = 0 WHERE pontos <> 0 OR pontos_total <> 0'],
      ["push_assinatura", `DELETE FROM push_assinatura WHERE pedido_id IN ${meus}`],
      ["pedido_externo", `DELETE FROM pedido_externo WHERE id IN ${meus}`],
      ["carteira_mov", 'DELETE FROM carteira_mov'],
      ["recarga", 'DELETE FROM recarga'],
      ["caixa_mov", 'DELETE FROM caixa_mov'],
      ["caixa_fechamento", 'DELETE FROM caixa_fechamento'],
      ["item_pedido", `DELETE FROM item_pedido WHERE pedido_id IN ${meus}`],
      ["pedido", "DELETE FROM pedido WHERE origem NOT IN ('relatorio', 'caixa')"],
    ];
    const r = await db.batch(passos.map(([, sql]) => db.prepare(sql)));
    return json({ ok: true, apagado: Object.fromEntries(passos.map(([nome], i) => [nome, r[i]?.meta?.changes ?? 0])) });
  }
  const modulo = moduloDaRota(p, request.method);
  if (modulo) {   // painel de permissões: o servidor também barra, não só esconde o botão
    const eu = await usuarioLogado(request, env);
    if (eu) {
      const pedidos = [].concat(modulo);
      if (pedidos.every((x) => (eu.desligados ?? []).includes(x))) return erro('Este módulo está desligado pelo dono.', 403);
      if (!pedidos.some((x) => eu.modulos.includes(x))) return erro('Seu login não tem acesso a esta parte. Peça ao dono.', 403);
    // Sem login da equipe, só o Diretor da sinuca (cliente) passa, e só na gestão da sinuca: src/diretor_sinuca.js confere.
    } else if (!(modulo === 'campeonato' && (await clienteLogado(request, env)))) return erro('Entre com seu nome e senha', 401);
  }
  if (p.startsWith('/api/fotos')) return rotearFotos(request, env, url);
  if (p.startsWith('/api/venda/')) return rotearVenda(request, env, url);
  if (p.startsWith('/api/cliente/')) return rotearCliente(request, env, url);
  if (p === '/api/telao') { const r = await rotearTelao(request, env, url); if (r) return r; }   // telão da TV: público, só números
  if (p.startsWith('/api/relatorios/')) { const r = await rotearRelatorios(request, env, url); if (r) return r; }
  if (p.startsWith('/api/salao/')) { const r = await rotearSalao(request, env, url); if (r) return r; }
  if (p.startsWith('/api/inicio/')) { const r = await rotearInicio(request, env, url); if (r) return r; }
  if (p.startsWith('/api/previsao')) { const r = await rotearPrevisao(request, env, url); if (r) return r; }
  if (p.startsWith('/api/impressao')) { const r = await rotearImpressao(request, env, url); if (r) return r; }
  if (p.startsWith('/api/financeiro/')) return rotearFinanceiro(request, env, url);
  if (p.startsWith('/api/pagamentos/')) { const r = await rotearPagamentos(request, env, url); if (r) return r; }
  if (p.startsWith('/api/canais')) { const r = await rotearCanais(request, env, url); if (r) return r; }
  if (p.startsWith('/api/fiscal')) { const r = await rotearFiscal(request, env, url); if (r) return r; }
  if (p.startsWith('/api/sinuca-app/')) return rotearSinucaApp(request, env, url);   // app só da sinuca (Diretor e jogadores)
  if (p.startsWith('/api/sinuca')) { const r = await rotearSinuca(request, env, url); if (r) return r; }
  if (p === '/api/campeonato' || p.startsWith('/api/campeonato/')) { const r = await rotearCampeonato(request, env, url); if (r) return r; }
  if (p.startsWith('/api/conta/carteira')) return rotearCarteira(request, env, url);
  if (p.startsWith('/api/conta/')) return rotearConta(request, env, url);
  if (p === '/api/clientes' || p.startsWith('/api/clientes/')) return rotearClientes(request, env, url);
  if (p === '/api/producao' || p.startsWith('/api/producao/')) return rotearProducao(request, env, url);
  if (p === '/api/cancelamentos' || /^\/api\/pedidos\/[\w-]+\/cancelar$/.test(p)) return rotearCancelamento(request, env, url);
  if (p === '/api/fornecedores' || p.startsWith('/api/fornecedores/')) return rotearFornecedores(request, env, url);
  if (p === '/api/opcionais' || p.startsWith('/api/opcionais/')) { const r = await rotearOpcionais(request, env, url); if (r) return r; }
  if (p.startsWith('/api/atividades') || p.startsWith('/api/equipe')) { const r = await rotearAtividades(request, env, url); if (r) return r; }
  if (p === '/api/ingredientes' || p.startsWith('/api/ingredientes/')) { const r = await rotearIngredientes(request, env, url); if (r) return r; }
  if (p.startsWith('/api/insumos/') || p === '/api/estoque/folgas') { const r = await rotearInsumos(request, env, url); if (r) return r; }
  if (p === '/api/planilhas' || p.startsWith('/api/planilhas/')) return rotearPlanilhas(request, env, url);
  if (p === '/api/desempenho' && request.method === 'GET') return getDesempenho(request, env, url);
  if (p === '/api/combos' || p.startsWith('/api/combos/')) return rotearCombos(request, env, url);
  if (m === 'GET' && p === '/api/sistema/info') return getSistemaInfo(request, env);
  if (m === 'GET' && p === '/api/estoque/alertas') return getAlertasEstoque(env);
  if (p === '/api/perdas') return rotearPerdas(request, env, url);
  if (m === 'GET' && p === '/api/estoque') return getEstoque(db, url);
  if (m === 'GET' && p === '/api/lista-compras') return getListaCompras(db, url);
  if (m === 'GET' && p === '/api/produtos') return getProdutos(db);
  if (/^\/api\/(produtos\/\d+\/(promocoes|agenda)|promocoes\/\d+)$/.test(p)) return rotearPromocoes(request, env, url);
  if (p === '/api/produtos' || p.startsWith('/api/produtos/')) return rotearProdutos(request, env, url);
  if (m === 'GET' && p === '/api/insumos') {
    const { results } = await db.prepare('SELECT id, nome, embalagem, unidade_ficha FROM insumo WHERE ativo = 1 ORDER BY nome').all();
    return json(results);
  }

  if (p.startsWith('/api/listas')) {
    if (!(await autorizado(request, env))) return erro('Entre com seu nome e senha', 401);
    let body = {};
    if (m === 'POST' || m === 'PATCH') { try { body = await request.json(); } catch { body = {}; } }
    let k;
    if (m === 'GET' && p === '/api/listas/atual') return getListaAtual(db);
    if (m === 'POST' && p === '/api/listas') return postLista(db, body);
    if (m === 'POST' && (k = p.match(/^\/api\/listas\/(\d+)\/itens$/))) return postItemLista(db, Number(k[1]), body);
    if (m === 'PATCH' && (k = p.match(/^\/api\/listas\/(\d+)\/itens\/(\d+)$/))) return patchItemLista(db, Number(k[1]), Number(k[2]), body);
    if (m === 'POST' && (k = p.match(/^\/api\/listas\/(\d+)\/finalizar$/))) return finalizarLista(db, Number(k[1]), body);
    if (m === 'POST' && (k = p.match(/^\/api\/listas\/(\d+)\/limpar$/))) return limparLista(db, Number(k[1]));
    return null;
  }
  if (m === 'PUT' && p === '/api/alertas') {
    if (!(await autorizado(request, env))) return erro('Entre com seu nome e senha', 401);
    let body; try { body = await request.json(); } catch { return erro('Corpo da requisição não é JSON'); }
    return putAlertas(db, body);
  }
  if (request.method === 'PUT' && p === '/api/recomendados') {
    if (!(await autorizado(request, env))) return erro('Entre com seu nome e senha', 401);
    let body; try { body = await request.json(); } catch { return erro('Corpo da requisição não é JSON'); }
    return putRecomendados(db, body);
  }
  if (m === 'POST' && ['/api/vendas/relatorio', '/api/contagem', '/api/compras'].includes(p)) {
    if (!(await autorizado(request, env))) return erro('Entre com seu nome e senha', 401);
    let body;
    try { body = await request.json(); } catch { return erro('Corpo da requisição não é JSON'); }
    if (p === '/api/vendas/relatorio') return postRelatorio(db, body);
    if (p === '/api/contagem') return postContagem(db, body);
    return postCompra(db, body);
  }
  return null;
}
