// Módulo de venda: cardápio por categoria, comandas, cobranças (com roteirização por maquininha) e baixa do estoque.
import { json } from './api.js';
import { creditarPontos } from './clientes.js';
import { usuarioLogado } from './auth.js';
import { CHAVE_DESLIGADOS, lerDesligados } from './dominio/modulos.js';
import { ordenarCategorias } from './dominio/categorias.js';
import { escolherMaquininha } from './pagamentos/roteador.js';
import { validarRetirada, listarRetiradas, lerPix, salvarPix } from './cliente.js';
import { conferirEstoque, disponibilidade, travaLigada, modoTeste } from './trava.js';
import { enviarCobranca, naviConfigurado } from './pagamentos/navi.js';
import { recargasPendentes, confirmarRecarga } from './carteira.js';
import { carregarPromocoes } from './promocao.js';
import { precoDaHora, dentroDaAgenda } from './dominio/promocao.js';
import { iniciarTap, retornoTap, tapLigado, MSG_DESLIGADA } from './infinitetap.js';
import { carregarGrupos, gruposDoCardapio, escolha } from './opcionais.js';
import '../public/espera.js';   // mesma conta de tempo do app e da venda (globalThis.Espera)
const Espera = globalThis.Espera;

const erro = (msg, status = 400) => json({ erro: msg }, status);
const r2 = (x) => Math.round(x * 100) / 100;
const FORMAS = ['pix', 'debito', 'credito', 'dinheiro'];
const ABERTAS = ['aberta', 'aguardando_pagamento'];
/** Mensagem quando o Dono desligou a venda: o app do cliente para de aceitar pedidos (quem já pagou continua recebendo). */
export const AVISO_DESLIGADO = 'Os pedidos pelo celular estão desligados agora. Peça no balcão.';
/** Combo com algum item que saiu do cardápio (arquivado). Usado como condição SQL, sobre o alias `p` do produto. */
export const COMBO_COM_ITEM_FORA = 'EXISTS (SELECT 1 FROM combo_item ci JOIN produto x ON x.id = ci.produto_id WHERE ci.combo_id = p.id AND x.ativo = 0)';

/** O "dia" do bar vira às 6h (horário de Brasília): vendas da 1h da manhã de sábado contam para sexta. */
export { lerComanda, conferirQuitacao, getCardapio, r2, id8, erro };
export function diaDoTurno(agora = new Date()) {
  return new Date(agora.getTime() - (3 + 6) * 3600e3).toISOString().slice(0, 10);
}
const id8 = () => [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function lerComanda(db, id) {
  const p = await db.prepare('SELECT id, numero, dia, origem, mesa, nome_cliente, status, pagamento, total, operador, criado_em, pago_em, estimado_min FROM pedido WHERE id = ? AND origem IN (?, ?)').bind(id, 'balcao', 'celular').first();
  if (!p) return null;
  const [{ results: itens }, { results: cobrancas }] = await Promise.all([
    db.prepare('SELECT id, produto_id, nome, quantidade, preco, pai_id FROM item_pedido WHERE pedido_id = ? ORDER BY id').bind(id).all(),
    db.prepare(`SELECT c.id, c.forma, c.valor, c.status, c.maquininha_id, m.nome AS maquininha, c.via_celular, c.criada_em, c.paga_em
                FROM cobranca c LEFT JOIN maquininha m ON m.id = c.maquininha_id WHERE c.pedido_id = ? ORDER BY c.criada_em, c.id`).bind(id).all()]);
  const pago = r2(cobrancas.filter((c) => c.status === 'paga').reduce((s, c) => s + c.valor, 0));
  const pendente = r2(cobrancas.filter((c) => c.status === 'pendente').reduce((s, c) => s + c.valor, 0));
  return { ...p, itens, cobrancas, pago, pendente, restante: r2(Math.max(0, p.total - pago - pendente)) };
}

async function recalcular(db, pedidoId) {
  const t = await db.prepare('SELECT COALESCE(SUM(quantidade * preco), 0) AS total FROM item_pedido WHERE pedido_id = ?').bind(pedidoId).first();
  await db.prepare('UPDATE pedido SET total = ? WHERE id = ?').bind(r2(t.total), pedidoId).run();
  return r2(t.total);
}

/** Baixa do estoque pela ficha técnica dos itens da comanda (sem arredondar para cima: é uma venda só). */
export async function darBaixa(db, pedidoId) {
  if (await db.prepare("SELECT 1 AS ok FROM movimento_estoque WHERE tipo = 'venda' AND referencia = ?").bind(pedidoId).first()) return;
  // Produto comum baixa pela própria ficha; combo baixa pela ficha de cada produto que o compõe.
  const { results } = await db.prepare(
    `SELECT insumo_id, SUM(q) AS q FROM (
       SELECT ft.insumo_id, ft.quantidade * ip.quantidade / i.conteudo AS q
       FROM item_pedido ip JOIN ficha_tecnica ft ON ft.produto_id = ip.produto_id JOIN insumo i ON i.id = ft.insumo_id WHERE ip.pedido_id = ?
       UNION ALL
       SELECT ft.insumo_id, ft.quantidade * ip.quantidade * ci.quantidade / i.conteudo
       FROM item_pedido ip JOIN combo_item ci ON ci.combo_id = ip.produto_id JOIN ficha_tecnica ft ON ft.produto_id = ci.produto_id JOIN insumo i ON i.id = ft.insumo_id WHERE ip.pedido_id = ?
       UNION ALL   -- embalagem: 1 por item, a de delivery se o pedido veio do iFood/99, senão a de salão (sem embalagem escolhida, não baixa nada)
       SELECT CASE WHEN ext.id IS NOT NULL THEN pr.embalagem_delivery_id ELSE pr.embalagem_salao_id END, 1.0 * ip.quantidade / i.conteudo
       FROM item_pedido ip JOIN pedido pd ON pd.id = ip.pedido_id JOIN produto pr ON pr.id = ip.produto_id LEFT JOIN pedido_externo ext ON ext.id = ip.pedido_id
       JOIN insumo i ON i.id = CASE WHEN ext.id IS NOT NULL THEN pr.embalagem_delivery_id ELSE pr.embalagem_salao_id END WHERE ip.pedido_id = ? AND ip.pai_id IS NULL
     ) GROUP BY insumo_id`).bind(pedidoId, pedidoId, pedidoId).all();
  if (!results.length) return;
  await db.batch(results.filter((r) => r.q > 0).map((r) =>
    db.prepare(`INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, motivo, referencia) VALUES (?, 'venda', ?, 'venda no balcão', ?)`).bind(r.insumo_id, -r.q, pedidoId)));
}

/** Se o que foi pago cobre o total, fecha a venda (e dá baixa no estoque). */
async function conferirQuitacao(db, pedidoId, operador) {
  const c = await lerComanda(db, pedidoId);
  if (!c || !ABERTAS.includes(c.status)) return c;
  if (c.total > 0 && c.pago + 0.005 >= c.total) {
    const formas = [...new Set(c.cobrancas.filter((x) => x.status === 'paga').map((x) => x.forma))];
    const ultima = [...c.cobrancas].reverse().find((x) => x.status === 'paga' && x.maquininha);
    await db.prepare(`UPDATE pedido SET status = ?, pagamento = ?, pago_em = datetime('now'), terminal = ?, operador = COALESCE(operador, ?) WHERE id = ?`)
      .bind(c.origem === 'celular' ? 'recebido' : 'entregue', formas.length === 1 ? formas[0] : 'misto', ultima?.maquininha ?? null, operador, pedidoId).run();
    await darBaixa(db, pedidoId);
    await creditarPontos(db, pedidoId);
    await gravarEstimativa(db, pedidoId);   // "fica pronto em ~X min" no app e no comprovante do balcão
  } else if (c.status === 'aguardando_pagamento' && !c.cobrancas.some((x) => x.status === 'pendente')) {
    await db.prepare("UPDATE pedido SET status = 'aberta' WHERE id = ?").bind(pedidoId).run();
  }
  return lerComanda(db, pedidoId);
}

/** Espera média de HOJE: dos últimos 10 pedidos prontos do dia, quanto levou do pagamento até ficar pronto. Sem amostra, quem decide é o tempo padrão por produto. */
/** Fila do dia (lote D1): minutos de trabalho ainda não prontos (por pedido), pessoas preparando e o fator de correção. */
export async function filaDoDia(db, padrao = 5) {
  const dia = diaDoTurno();
  const [{ results: abertos }, { results: feitos }, cfg] = await Promise.all([
    db.prepare(`SELECT ip.pedido_id, p.pago_em, SUM((ip.quantidade - ip.entregue_qtd) * COALESCE(pr.tempo_preparo_min, ?)) AS min
      FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id LEFT JOIN produto pr ON pr.id = ip.produto_id
      WHERE p.dia = ? AND p.pago_em IS NOT NULL AND p.pronto_em IS NULL AND ip.pai_id IS NULL AND ip.pronto_em IS NULL AND COALESCE(pr.pronta_entrega, 0) = 0
        AND ((p.origem = 'celular' AND p.status IN ('recebido', 'preparando')) OR (p.origem = 'balcao' AND p.status = 'entregue'))
      GROUP BY ip.pedido_id, p.pago_em ORDER BY p.pago_em`).bind(padrao, dia).all(),
    db.prepare("SELECT pago_em, pronto_em, estimado_min FROM pedido WHERE dia = ? AND estimado_min > 0 AND pronto_em IS NOT NULL ORDER BY pronto_em DESC LIMIT 10").bind(dia).all(),
    db.prepare("SELECT valor FROM configuracao WHERE chave = 'preparo_pessoas'").first()]);
  const min = (a, b) => (Date.parse(String(b).replace(' ', 'T') + 'Z') - Date.parse(String(a).replace(' ', 'T') + 'Z')) / 60000;
  const fator = Espera.fator(feitos.map((f) => ({ real: min(f.pago_em, f.pronto_em), estimado: f.estimado_min })).filter((a) => a.real >= 0 && a.real <= 120));
  const pessoas = Number.isInteger(Number(cfg?.valor)) && Number(cfg?.valor) >= 1 ? Number(cfg.valor) : 1;
  return { pedidos: abertos.map((a) => ({ id: a.pedido_id, pago_em: a.pago_em, min: Number(a.min) || 0 })), pessoas, fator };
}

/** Grava o tempo estimado do pedido na hora do pagamento (os pagos antes dele estão na frente). */
async function gravarEstimativa(db, pedidoId) {
  try {
    const cfg = await db.prepare("SELECT valor FROM configuracao WHERE chave = 'tempo_padrao_min'").first(), padrao = Number(cfg?.valor) > 0 ? Number(cfg.valor) : 5;
    const f = await filaDoDia(db, padrao), meu = f.pedidos.find((x) => x.id === pedidoId); if (!meu) return null;
    const frente = f.pedidos.filter((x) => x.id !== pedidoId && x.pago_em <= meu.pago_em).reduce((s, x) => s + x.min, 0);
    const est = Espera.pelaFila({ frente_min: frente + meu.min, pessoas: f.pessoas, fator: f.fator, padrao });
    await db.prepare('UPDATE pedido SET estimado_min = ? WHERE id = ?').bind(est, pedidoId).run();
    return est;
  } catch { return null; }
}

export async function esperaDoDia(db, comFila = true) {
  const [{ results }, cfg] = await Promise.all([
    db.prepare("SELECT pago_em, pronto_em FROM pedido WHERE dia = ? AND origem IN ('balcao', 'celular') AND pago_em IS NOT NULL AND pronto_em IS NOT NULL ORDER BY pronto_em DESC LIMIT 10").bind(diaDoTurno()).all(),
    db.prepare("SELECT chave, valor FROM configuracao WHERE chave IN ('tempo_padrao_min', 'espera_margem_min')").all()]);
  const conf = Object.fromEntries((cfg?.results ?? []).map((x) => [x.chave, x.valor]));
  const mins = results.map((r) => (Date.parse(String(r.pronto_em).replace(' ', 'T') + 'Z') - Date.parse(String(r.pago_em).replace(' ', 'T') + 'Z')) / 60000).filter((x) => Number.isFinite(x) && x >= 0 && x <= 90);
  const padrao = Number(conf.tempo_padrao_min) > 0 ? Number(conf.tempo_padrao_min) : 5;
  const margem = [0, 5, 10, 15].includes(Number(conf.espera_margem_min)) ? Number(conf.espera_margem_min) : 0;   // o tempo vira faixa: "5 a 15 min"
  const fila = comFila ? await filaDoDia(db, padrao).catch(() => null) : null;
  return { media_min: mins.length ? Math.round((mins.reduce((a, b) => a + b, 0) / mins.length) * 10) / 10 : null, amostra: mins.length, padrao_min: padrao, margem_min: margem,
    ...(fila ? { fila_min: Math.round(fila.pedidos.reduce((s, x) => s + x.min, 0) * 10) / 10, pessoas: fila.pessoas, fator: fila.fator } : {}) };
}

// Micro-cache do cardápio por isolate, só no Cloudflare (fora dele, como nos testes, não guarda nada).
const NO_WORKER = typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';
let cacheCardapio = null;

async function getCardapio(db) {
  const [{ results }, disp, espera, promos, cfgDesl] = await Promise.all([
    db.prepare(`SELECT p.id, p.nome, p.categoria, p.preco_venda AS preco, p.tempo_preparo_min AS tempo, p.agenda FROM produto p
                WHERE p.ativo = 1 AND COALESCE(p.interno, 0) = 0 AND p.preco_venda IS NOT NULL AND NOT ${COMBO_COM_ITEM_FORA} ORDER BY p.nome`).all(),
    disponibilidade(db, null),
    esperaDoDia(db),
    carregarPromocoes(db),
    db.prepare('SELECT valor FROM configuracao WHERE chave = ?').bind(CHAVE_DESLIGADOS).first()]);
  const grupos = await carregarGrupos(db, disp);   // adicionais e opcionais de cada produto
  const fechado = lerDesligados(cfgDesl?.valor).includes('venda');   // venda desligada pelo Dono: o cardápio continua visível, mas sem pedir
  const porCat = new Map();
  const agora = new Date();
  for (const p of results) {
    if (!dentroDaAgenda(p.agenda, agora)) continue;   // produto que é promoção só aparece na janela dele
    const gs = gruposDoCardapio(grupos, p.id); if (gs === null) continue;   // opcional obrigatório sem nenhuma opção: o produto sai
    const c = p.categoria ?? 'Outros';
    if (!porCat.has(c)) porCat.set(c, []);
    const r = disp.get(p.id);   // quantas dá para vender; só informado quando é pouco (não expõe o estoque todo)
    const preco = precoDaHora({ preco_venda: p.preco }, promos.get(p.id) ?? [], agora);   // preço da hora (promoção, se valer agora)
    porCat.get(c).push({ id: p.id, nome: p.nome, preco: preco.preco, ...(preco.promo ? { preco_normal: preco.preco_normal } : {}),
      tempo: p.tempo, restam: r != null && r <= 20 ? r : null, ...(gs.length ? { grupos: gs } : {}) });
  }
  const r = json({ categorias: ordenarCategorias(porCat.keys()).map((nome) => ({ nome, produtos: porCat.get(nome) })), espera, fechado, aviso: fechado ? AVISO_DESLIGADO : null });
  r.headers.set('cache-control', 'public, max-age=5');   // o cardápio é lido por todo cliente; 5 s alivia o banco (a trava no servidor continua valendo)
  return r;
}

async function maquininhasEModo(db) {
  const [{ results }, cfg, celular] = await Promise.all([
    db.prepare('SELECT id, nome, serie, provedor, ativa, padrao FROM maquininha ORDER BY id').all(),
    db.prepare("SELECT valor FROM configuracao WHERE chave = 'roteamento'").first(),
    tapLigado(db)]);
  return { maquininhas: results.map((m) => ({ ...m, ativa: !!m.ativa, padrao: !!m.padrao })), modo: cfg?.valor === 'equilibrar' ? 'equilibrar' : 'padrao', celular };
}

async function novaComanda(db, corpo, operador) {
  const mesa = String(corpo?.mesa ?? '').trim().slice(0, 40) || null;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const dia = diaDoTurno();
    const r = await db.prepare("SELECT COALESCE(MAX(CAST(numero AS INTEGER)), 0) AS n FROM pedido WHERE dia = ? AND origem = 'balcao'").bind(dia).first();
    const numero = String(r.n + 1), id = `bal-${dia}-${numero}-${id8()}`;
    try {
      await db.prepare("INSERT INTO pedido (id, numero, dia, origem, status, mesa, operador, total) VALUES (?, ?, ?, 'balcao', 'aberta', ?, ?, 0)").bind(id, numero, dia, mesa, operador).run();
      return json({ comanda: await lerComanda(db, id) }, 201);
    } catch { /* número repetido por pedidos simultâneos: tenta de novo */ }
  }
  return erro('Não consegui abrir a comanda. Tente de novo.', 409);
}

async function mudarItem(db, id, corpo) {
  const c = await lerComanda(db, id);
  if (!c) return erro('Comanda não encontrada.', 404);
  if (!ABERTAS.includes(c.status)) return erro('Essa comanda já foi fechada.', 409);
  const delta = Number(corpo?.delta);
  if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 99) return erro('Quantidade inválida.');
  if (corpo?.item_id != null || Array.isArray(corpo?.opcionais)) return mudarLinhaComOpcionais(db, c, id, corpo, delta);
  const p = await db.prepare(`SELECT p.id, p.nome, p.preco_venda, p.agenda, ${COMBO_COM_ITEM_FORA} AS fora FROM produto p WHERE p.id = ? AND p.ativo = 1`).bind(Number(corpo?.produto_id)).first();
  if (!p || p.preco_venda == null) return erro('Produto não encontrado ou sem preço.', 404);
  const agora = new Date();
  if (delta > 0 && p.fora) return erro('Este combo tem um item que saiu do cardápio.', 409);   // tirar do pedido continua permitido
  if (delta > 0 && !dentroDaAgenda(p.agenda, agora)) return erro('Fora do horário da promoção.', 409);
  if (delta > 0 && (await carregarGrupos(db)).get(p.id)?.length) return erro('Escolha as opções desse produto.', 409);
  const preco = precoDaHora(p, (await carregarPromocoes(db, [p.id])).get(p.id) ?? [], agora).preco;   // a venda guarda o preço da hora
  const linha = c.itens.find((i) => i.produto_id === p.id && !i.pai_id && !c.itens.some((f) => f.pai_id === i.id));
  if (delta > 0) {
    const demanda = somarDemanda(c.itens);
    demanda.set(p.id, (demanda.get(p.id) ?? 0) + delta);
    const falta = await conferirEstoque(db, demanda, { exceto: id, nomes: new Map([[p.id, p.nome]]) });
    if (falta) return erro(falta.erro, 409);
  }
  if (linha) {
    const q = linha.quantidade + delta;
    await (q > 0 ? db.prepare('UPDATE item_pedido SET quantidade = ? WHERE id = ?').bind(q, linha.id)
                 : db.prepare('DELETE FROM item_pedido WHERE id = ?').bind(linha.id)).run();
  } else if (delta > 0) {
    await db.prepare('INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES (?, ?, ?, ?, ?)').bind(id, p.id, p.nome, delta, preco).run();
  }
  const total = await recalcular(db, id);
  if (c.pago > total + 0.005 || (c.pago + c.pendente > total + 0.005 && c.pendente > 0)) {
    // desfaz: não deixa o total ficar abaixo do que já foi cobrado
    if (linha) await db.prepare('UPDATE item_pedido SET quantidade = ? WHERE id = ?').bind(linha.quantidade, linha.id).run();
    else await db.prepare('DELETE FROM item_pedido WHERE pedido_id = ? AND produto_id = ? AND pai_id IS NULL AND id NOT IN (SELECT pai_id FROM item_pedido WHERE pedido_id = ? AND pai_id IS NOT NULL)').bind(id, p.id, id).run();
    await recalcular(db, id);
    return erro('Esse valor já foi cobrado. Cancele a cobrança pendente antes de tirar itens.', 409);
  }
  return json({ comanda: await lerComanda(db, id) });
}

/** produto → quantidade, somando as linhas (o mesmo produto pode estar em várias linhas e como opcional). */
export function somarDemanda(itens) {
  const m = new Map(); for (const i of itens) if (i.produto_id != null) m.set(i.produto_id, (m.get(i.produto_id) ?? 0) + i.quantidade); return m;
}

/** Comandos para gravar uma linha com opcionais: o item pai e um filho por opção (pai_id = o pai recém-criado). */
export function comandosLinha(db, pedidoId, p, q, preco, opcoes) {
  return [db.prepare('INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES (?, ?, ?, ?, ?)').bind(pedidoId, p.id, p.nome, q, preco),
    ...opcoes.map((o) => db.prepare(`INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco, pai_id)
      VALUES (?, ?, ?, ?, ?, (SELECT MAX(id) FROM item_pedido WHERE pedido_id = ? AND pai_id IS NULL))`).bind(pedidoId, o.produto_id, '+ ' + o.nome, q, o.preco, pedidoId))];
}

/** Linha com opcionais no balcão: nova (produto + opções) ou mexer na quantidade de uma linha (pai e filhos juntos). */
async function mudarLinhaComOpcionais(db, c, id, corpo, delta) {
  const valorCobrado = c.pago + c.pendente;
  if (corpo.item_id != null) {
    const linha = c.itens.find((i) => i.id === Number(corpo.item_id) && !i.pai_id); if (!linha) return erro('Item não encontrado na comanda.', 404);
    const filhos = c.itens.filter((f) => f.pai_id === linha.id), q = linha.quantidade + delta;
    const unit = linha.preco + filhos.reduce((s, f) => s + f.preco, 0);
    if (delta < 0 && c.total + unit * delta < valorCobrado - 0.005) return erro('Esse valor já foi cobrado. Cancele a cobrança pendente antes de tirar itens.', 409);
    if (delta > 0) {
      const demanda = somarDemanda(c.itens); for (const x of [linha, ...filhos]) demanda.set(x.produto_id, (demanda.get(x.produto_id) ?? 0) + delta);
      const falta = await conferirEstoque(db, demanda, { exceto: id, nomes: new Map([[linha.produto_id, linha.nome]]) }); if (falta) return erro(falta.erro, 409);
    }
    const ids = [linha.id, ...filhos.map((f) => f.id)];
    await db.batch(ids.map((x) => (q > 0 ? db.prepare('UPDATE item_pedido SET quantidade = ? WHERE id = ?').bind(q, x) : db.prepare('DELETE FROM item_pedido WHERE id = ?').bind(x))));
    await recalcular(db, id);
    return json({ comanda: await lerComanda(db, id) });
  }
  if (delta <= 0) return erro('Quantidade inválida.');
  const p = await db.prepare(`SELECT p.id, p.nome, p.preco_venda, p.agenda, ${COMBO_COM_ITEM_FORA} AS fora FROM produto p WHERE p.id = ? AND p.ativo = 1`).bind(Number(corpo?.produto_id)).first();
  if (!p || p.preco_venda == null) return erro('Produto não encontrado ou sem preço.', 404);
  const agora = new Date();
  if (p.fora) return erro('Este combo tem um item que saiu do cardápio.', 409);
  if (!dentroDaAgenda(p.agenda, agora)) return erro('Fora do horário da promoção.', 409);
  const e = await escolha(db, p.id, corpo.opcionais); if (e.erro) return erro(e.erro, 409);
  const preco = precoDaHora(p, (await carregarPromocoes(db, [p.id])).get(p.id) ?? [], agora).preco;
  const demanda = somarDemanda(c.itens); for (const x of [p.id, ...e.opcoes.map((o) => o.produto_id)]) demanda.set(x, (demanda.get(x) ?? 0) + delta);
  const falta = await conferirEstoque(db, demanda, { exceto: id, nomes: new Map([[p.id, p.nome], ...e.opcoes.map((o) => [o.produto_id, o.nome])]) }); if (falta) return erro(falta.erro, 409);
  await db.batch(comandosLinha(db, id, p, delta, preco, e.opcoes));
  await recalcular(db, id);
  return json({ comanda: await lerComanda(db, id) });
}

async function cobrar(db, env, id, corpo, eu) {
  const c = await lerComanda(db, id);
  if (!c) return erro('Comanda não encontrada.', 404);
  if (!ABERTAS.includes(c.status)) return erro('Essa comanda já foi fechada.', 409);
  const forma = String(corpo?.forma ?? '');
  if (!FORMAS.includes(forma)) return erro('Escolha a forma de pagamento.');
  if (c.total <= 0) return erro('A comanda está vazia.');
  const valor = corpo?.valor === undefined || corpo?.valor === null || corpo?.valor === '' ? c.restante : r2(Number(corpo.valor));
  if (!Number.isFinite(valor) || valor <= 0) return erro('Valor inválido.');
  if (valor > c.restante + 0.005) return erro(`O valor passa do que falta cobrar (R$ ${c.restante.toFixed(2).replace('.', ',')}).`);

  const teste = await modoTeste(db);   // no modo teste todo pagamento é dado como recebido, sem maquininha
  // Celular (InfiniteTap): cartão cobrado pelo app InfinitePay no celular de quem está logado. Sem maquininha; o link é criado em tap/iniciar.
  const celular = corpo?.celular === true && !teste;
  if (corpo?.celular === true && !['debito', 'credito'].includes(forma)) return erro('No celular só dá para cobrar em débito ou crédito.');
  if (celular && !(await tapLigado(db))) return erro(MSG_DESLIGADA, 409);
  let maquininha = null, motivo = null;
  if (forma !== 'dinheiro' && !teste && !celular) {
    const { maquininhas, modo } = await maquininhasEModo(db);
    const { results } = await db.prepare("SELECT maquininha_id, COUNT(*) AS n FROM cobranca WHERE status = 'pendente' AND maquininha_id IS NOT NULL GROUP BY maquininha_id").all();
    const e = escolherMaquininha({ explicita: corpo?.maquininha_id ?? null, modo, maquininhas, pendentes: new Map(results.map((r) => [r.maquininha_id, r.n])) });
    if (e.erro) return erro(e.erro, 409);
    maquininha = e.maquininha; motivo = e.motivo;
  }
  const cid = `cob-${id8()}${id8()}`;
  const paga = forma === 'dinheiro' || teste;
  await db.batch([
    db.prepare(`INSERT INTO cobranca (id, pedido_id, maquininha_id, forma, valor, status, operador, paga_em, via_celular) VALUES (?, ?, ?, ?, ?, ?, ?, ${paga ? "datetime('now')" : 'NULL'}, ?)`)
      .bind(cid, id, maquininha?.id ?? null, forma, valor, paga ? 'paga' : 'pendente', teste ? 'teste' : eu.nome, celular ? 1 : 0),
    db.prepare("UPDATE pedido SET status = 'aguardando_pagamento' WHERE id = ? AND status = 'aberta'").bind(id),
  ]);
  const envio = maquininha ? await enviarCobranca(env, { id: cid, forma, valor, pedido: id }, maquininha) : { modo: 'manual' };
  const comanda = await conferirQuitacao(db, id, eu.nome);
  return json({ ok: true, cobranca_id: cid, celular, maquininha: maquininha?.nome ?? null, motivo, envio, naviConfigurado: naviConfigurado(env), comanda }, 201);
}

async function mudarCobranca(db, cid, acao, eu) {
  const c = await db.prepare('SELECT id, pedido_id, status FROM cobranca WHERE id = ?').bind(cid).first();
  if (!c) return erro('Cobrança não encontrada.', 404);
  if (c.status !== 'pendente') return erro(c.status === 'paga' ? 'Essa cobrança já foi paga.' : 'Essa cobrança já foi cancelada.', 409);
  if (acao === 'confirmar') await db.prepare("UPDATE cobranca SET status = 'paga', paga_em = datetime('now'), operador = ? WHERE id = ?").bind(eu.nome, cid).run();
  else await db.prepare("UPDATE cobranca SET status = 'cancelada' WHERE id = ?").bind(cid).run();
  return json({ ok: true, comanda: await conferirQuitacao(db, c.pedido_id, eu.nome) });
}

async function cancelarComanda(db, id) {
  const c = await lerComanda(db, id);
  if (!c) return erro('Comanda não encontrada.', 404);
  if (!ABERTAS.includes(c.status)) return erro('Essa comanda já foi fechada.', 409);
  if (c.pago > 0) return erro('Já houve pagamento nessa comanda; não dá para cancelar.', 409);
  await db.batch([
    db.prepare("UPDATE cobranca SET status = 'cancelada' WHERE pedido_id = ? AND status = 'pendente'").bind(id),
    db.prepare("UPDATE pedido SET status = 'cancelado' WHERE id = ?").bind(id),
  ]);
  return json({ ok: true });
}

async function resumo(db, url) {
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('dia') ?? '') ? url.searchParams.get('dia') : diaDoTurno();
  const [vendas, formas, maqs] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS total FROM pedido WHERE origem IN ('balcao','celular') AND dia = ? AND status IN ('entregue','recebido','preparando','pronto')").bind(dia).first(),
    db.prepare(`SELECT c.forma, COUNT(*) AS n, SUM(c.valor) AS total FROM cobranca c JOIN pedido p ON p.id = c.pedido_id
                WHERE p.origem IN ('balcao','celular') AND p.dia = ? AND c.status = 'paga' GROUP BY c.forma ORDER BY total DESC`).bind(dia).all(),
    db.prepare(`SELECT COALESCE(m.nome, 'Dinheiro (sem maquininha)') AS maquininha, COUNT(*) AS n, SUM(c.valor) AS total
                FROM cobranca c JOIN pedido p ON p.id = c.pedido_id LEFT JOIN maquininha m ON m.id = c.maquininha_id
                WHERE p.origem IN ('balcao','celular') AND p.dia = ? AND c.status = 'paga' GROUP BY m.id ORDER BY total DESC`).bind(dia).all()]);
  return json({ dia, vendas: vendas.n, total: r2(vendas.total), por_forma: formas.results, por_maquininha: maqs.results });
}

/** GET /api/venda/historico?dia=AAAA-MM-DD — todos os pedidos do dia (balcão e app), do mais novo ao mais antigo, com itens e pagamento. */
async function historico(db, url) {
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('dia') ?? '') ? url.searchParams.get('dia') : diaDoTurno();
  const [{ results: peds }, { results: itens }, { results: pags }] = await Promise.all([
    db.prepare(`SELECT id, numero, origem, status, nome_cliente, total, criado_em, pago_em, preparo_em, pronto_em, retirado_em FROM pedido
                WHERE origem IN ('balcao','celular') AND dia = ? AND status <> 'aberta' ORDER BY criado_em DESC, id DESC LIMIT 500`).bind(dia).all(),
    db.prepare(`SELECT ip.pedido_id, ip.nome, ip.quantidade FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id
                WHERE p.origem IN ('balcao','celular') AND p.dia = ? ORDER BY ip.id`).bind(dia).all(),
    db.prepare(`SELECT c.pedido_id, c.forma, c.valor, c.operador FROM cobranca c JOIN pedido p ON p.id = c.pedido_id
                WHERE p.origem IN ('balcao','celular') AND p.dia = ? AND c.status = 'paga'`).bind(dia).all()]);
  const agrupa = (lista) => { const m = new Map(); for (const x of lista) { if (!m.has(x.pedido_id)) m.set(x.pedido_id, []); m.get(x.pedido_id).push(x); } return m; };
  const it = agrupa(itens), pg = agrupa(pags);
  return json({ dia, pedidos: peds.map((p) => ({ ...p, itens: (it.get(p.id) ?? []).map((i) => ({ nome: i.nome, quantidade: i.quantidade })), pagamentos: (pg.get(p.id) ?? []).map((c) => ({ forma: c.forma, valor: c.valor })) })) });
}

async function configurarMaquininha(db, id, corpo) {
  const m = await db.prepare('SELECT id FROM maquininha WHERE id = ?').bind(id).first();
  if (!m) return erro('Maquininha não encontrada.', 404);
  const nome = String(corpo?.nome ?? '').trim();
  if (nome.length < 2) return erro('Digite o nome da maquininha.');
  const stmts = [];
  if (corpo.padrao) stmts.push(db.prepare('UPDATE maquininha SET padrao = 0').bind());
  stmts.push(db.prepare('UPDATE maquininha SET nome = ?, serie = ?, ativa = ?, padrao = ? WHERE id = ?')
    .bind(nome, String(corpo?.serie ?? '').trim() || null, corpo.ativa === false ? 0 : 1, corpo.padrao ? 1 : 0, id));
  try { await db.batch(stmts); } catch { return erro('Já existe uma maquininha com esse nome.', 409); }
  return json({ ok: true, ...(await maquininhasEModo(db)) });
}

export async function rotearVenda(request, env, url) {
  const db = env.DB, m = request.method, p = url.pathname;
  if (m === 'GET' && p === '/api/venda/cardapio') {
    if (NO_WORKER && cacheCardapio && cacheCardapio.ate > Date.now()) return new Response(cacheCardapio.corpo, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=5' } });
    const r = await getCardapio(db);
    if (NO_WORKER && r.ok) cacheCardapio = { ate: Date.now() + 5000, corpo: await r.clone().text() };
    return r;
  }
  if (m === 'POST' && p === '/api/venda/tap/retorno') {   // público: o app InfinitePay devolve o pagamento pelo navegador do celular (o token de uso único autoriza)
    let c0 = {}; try { c0 = await request.json(); } catch { /* vazio */ }
    return retornoTap(db, c0);
  }
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  let corpo = {};
  if (m === 'POST' || m === 'PUT' || m === 'PATCH') { try { corpo = await request.json(); } catch { corpo = {}; } }
  let k;

  if (m === 'GET' && p === '/api/venda/maquininhas') return json(await maquininhasEModo(db));
  if (m === 'GET' && p === '/api/venda/resumo') return resumo(db, url);
  if (m === 'PUT' && p === '/api/venda/roteamento') {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin muda o roteamento.', 403);
    if (!['padrao', 'equilibrar'].includes(corpo?.modo)) return erro('Modo inválido.');
    await db.prepare("INSERT INTO configuracao (chave, valor) VALUES ('roteamento', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").bind(corpo.modo).run();
    return json({ ok: true, ...(await maquininhasEModo(db)) });
  }
  if (m === 'PUT' && (k = p.match(/^\/api\/venda\/maquininhas\/(\d+)$/))) {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin muda as maquininhas.', 403);
    return configurarMaquininha(db, Number(k[1]), corpo);
  }

  if (m === 'GET' && p === '/api/venda/tempo-padrao') return json({ minutos: (await esperaDoDia(db)).padrao_min });
  if (m === 'PUT' && p === '/api/venda/tempo-padrao') {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin muda o tempo padrão.', 403);
    const t = Number(corpo?.minutos); if (!Number.isFinite(t) || t <= 0 || t > 120) return erro('Digite um tempo de 1 a 120 minutos.');
    await db.prepare("INSERT INTO configuracao (chave, valor) VALUES ('tempo_padrao_min', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").bind(String(t)).run();
    return json({ ok: true, minutos: t });
  }
  if (m === 'GET' && p === '/api/venda/trava') return json({ ativa: await travaLigada(db) });
  if (m === 'PUT' && p === '/api/venda/trava') {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin liga ou desliga a trava de estoque.', 403);
    await db.prepare("INSERT INTO configuracao (chave, valor) VALUES ('travar_estoque', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").bind(corpo?.ativa === false ? 'nao' : 'sim').run();
    return json({ ok: true, ativa: await travaLigada(db) });
  }
  if (m === 'GET' && p === '/api/venda/historico') return historico(db, url);
  if (m === 'GET' && p === '/api/venda/retiradas') { const r = await (await listarRetiradas(db)).json(); return json({ ...r, recargas: await recargasPendentes(db) }); }
  const rc = p.match(/^\/api\/venda\/recargas\/([\w-]+)\/confirmar$/);
  if (m === 'POST' && rc) { const r = await confirmarRecarga(db, rc[1], eu.nome); return r.erro ? erro(r.erro, r.status) : json(r); }
  if (m === 'POST' && p === '/api/venda/retirada') return validarRetirada(db, corpo, eu);
  if (m === 'PUT' && p === '/api/venda/pix') {
    if (eu.papel !== 'superadmin') return erro('Só o superadmin muda os dados do Pix.', 403);
    return salvarPix(db, corpo);
  }
  if (m === 'GET' && p === '/api/venda/pix') return json(await lerPix(db));
  if (m === 'GET' && p === '/api/venda/comandas') {
    const { results } = await db.prepare(
      `SELECT p.id, p.numero, p.mesa, p.status, p.total, p.criado_em, (SELECT COUNT(*) FROM item_pedido WHERE pedido_id = p.id) AS itens
       FROM pedido p WHERE p.origem = 'balcao' AND p.status IN ('aberta', 'aguardando_pagamento') ORDER BY p.criado_em, p.id`).all();
    return json({ comandas: results });
  }
  if (m === 'POST' && (k = p.match(/^\/api\/venda\/comandas\/([\w-]+)\/cliente$/))) {   // balcão: ligar a venda a um cliente (celular) para ele ganhar pontos
    const cel = String(corpo?.celular ?? '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    const cli = await db.prepare('SELECT id, nome FROM cliente WHERE celular = ? AND ativo = 1').bind(cel).first();
    if (!cli) return erro('Não achei cliente com esse celular. Peça para ele criar a conta no app.', 404);
    const r = await db.prepare("UPDATE pedido SET cliente_id = ?, nome_cliente = COALESCE(nome_cliente, ?) WHERE id = ? AND origem = 'balcao' AND status IN ('aberta', 'aguardando_pagamento')").bind(cli.id, cli.nome, k[1]).run();
    if (!r?.meta?.changes) return erro('Essa comanda já foi fechada.', 409);
    return json({ ok: true, cliente: cli.nome });
  }
  if (m === 'POST' && p === '/api/venda/comandas') return novaComanda(db, corpo, eu.nome);
  if (m === 'GET' && (k = p.match(/^\/api\/venda\/comandas\/([\w-]+)$/))) {
    const c = await lerComanda(db, k[1]);
    return c ? json({ comanda: c }) : erro('Comanda não encontrada.', 404);
  }
  if (m === 'POST' && (k = p.match(/^\/api\/venda\/comandas\/([\w-]+)\/(itens|cobrar|cancelar)$/))) {
    if (k[2] === 'itens') return mudarItem(db, k[1], corpo);
    if (k[2] === 'cobrar') return cobrar(db, env, k[1], corpo, eu);
    return cancelarComanda(db, k[1]);
  }
  if (m === 'POST' && (k = p.match(/^\/api\/venda\/cobrancas\/([\w-]+)\/tap\/iniciar$/))) return iniciarTap(db, url, k[1], eu);
  if (m === 'POST' && (k = p.match(/^\/api\/venda\/cobrancas\/([\w-]+)\/(confirmar|cancelar)$/))) return mudarCobranca(db, k[1], k[2], eu);
  return null;
}
