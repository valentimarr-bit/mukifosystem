// Tela de produção: pedidos do app já pagos, com o número e a receita de cada item.
// Saem da tela quando o cliente mostra o QR no balcão (status "entregue").
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { diaDoTurno } from './venda.js';
import { avisarPedido, pushLigado } from './push.js';
import { textosPedido } from './textos.js';
import { avisarCanal } from './canais.js';
import { itensComPronta } from './cliente.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const r3 = (x) => Math.round(x * 1000) / 1000;

// Receitas (ficha técnica e itens de combo) mudam só quando alguém edita produto, ficha ou combo. A tela pede a cada 4 s,
// então o catálogo fica 60 s por isolate. Os handlers de escrita chamam limparCacheCatalogo(). Guarda o banco junto: outro banco não usa.
let cacheCatalogo = null;   // { db, ate, fichas: Map<produto_id, [linha]>, comps: Map<combo_id, [linha]> }
export function limparCacheCatalogo() { cacheCatalogo = null; }

async function lerCatalogo(db) {
  if (cacheCatalogo?.db === db && cacheCatalogo.ate > Date.now()) return cacheCatalogo;
  const [{ results: comps }, { results: fichas }] = await Promise.all([
    db.prepare('SELECT ci.combo_id, ci.produto_id, ci.quantidade, p.nome FROM combo_item ci JOIN produto p ON p.id = ci.produto_id ORDER BY ci.combo_id, ci.produto_id').all(),
    db.prepare('SELECT ft.produto_id, i.nome AS insumo, i.unidade_ficha AS unidade, ft.quantidade, ft.observacao FROM ficha_tecnica ft JOIN insumo i ON i.id = ft.insumo_id ORDER BY ft.id').all()]);
  const fichasPorProduto = new Map(); for (const f of fichas) { if (!fichasPorProduto.has(f.produto_id)) fichasPorProduto.set(f.produto_id, []); fichasPorProduto.get(f.produto_id).push(f); }
  const doCombo = new Map(); for (const c of comps) { if (!doCombo.has(c.combo_id)) doCombo.set(c.combo_id, []); doCombo.get(c.combo_id).push(c); }
  cacheCatalogo = { db, ate: Date.now() + 60000, fichas: fichasPorProduto, comps: doCombo };
  return cacheCatalogo;
}

export async function listarProducao(db) {
  // App: sai da tela quando o QR é lido (entregue). Balcão: a venda já nasce "entregue" (pagou, levou), então fica na produção
  // do dia até alguém marcar "pronto" — o status no banco não muda, só preparo_em/pronto_em.
  // Primeira ida ao banco: pedidos, entregues e catálogo de receitas (o catálogo vem do cache quando dá).
  const dia = diaDoTurno();
  const [{ results: brutos }, { results: ent }, cat] = await Promise.all([
    db.prepare(`SELECT id, numero, origem, nome_cliente, status, total, pago_em, preparo_em, pronto_em, remessa,
      CAST((julianday('now') - julianday(pago_em)) * 1440 AS INTEGER) AS minutos FROM pedido
      WHERE (origem = 'celular' AND status IN ('recebido', 'preparando', 'pronto'))
         OR (origem = 'balcao' AND status = 'entregue' AND pronto_em IS NULL AND dia = ?) ORDER BY pago_em, id`).bind(dia).all(),
    // coluna ENTREGUE do kanban: os últimos 30 entregues do dia (app: QR lido; balcão: marcado pronto), sem receita
    db.prepare(`SELECT id, numero, origem, nome_cliente, total, COALESCE(retirado_em, pronto_em, pago_em) AS entregue_em FROM pedido
      WHERE dia = ? AND ((origem = 'celular' AND status = 'entregue') OR (origem = 'balcao' AND status = 'entregue' AND pronto_em IS NOT NULL))
      ORDER BY COALESCE(retirado_em, pronto_em, pago_em) DESC, id DESC LIMIT 30`).bind(dia).all(),
    lerCatalogo(db)]);
  const pedidos = brutos.map((p) => (p.origem === 'balcao' ? { ...p, status: p.preparo_em ? 'preparando' : 'recebido' } : p));
  // Segunda ida ao banco: os itens dos pedidos abertos e os itens dos entregues, juntos.
  const [itensR, entR] = await Promise.all([
    pedidos.length ? db.prepare(`SELECT ip.id, ip.pedido_id, ip.produto_id, ip.nome, ip.pronto_em, COALESCE(pr.pronta_entrega, 0) AS pronta, ip.quantidade - ip.entregue_qtd AS quantidade FROM item_pedido ip LEFT JOIN produto pr ON pr.id = ip.produto_id WHERE ip.pedido_id IN (${pedidos.map(() => '?').join(',')}) AND ip.quantidade - ip.entregue_qtd > 0 ORDER BY ip.id`).bind(...pedidos.map((p) => p.id)).all() : null,
    ent.length ? db.prepare(`SELECT pedido_id, nome, quantidade FROM item_pedido WHERE pedido_id IN (${ent.map(() => '?').join(',')}) ORDER BY id`).bind(...ent.map((e) => e.id)).all() : null]);
  let entregues = [];
  if (ent.length) {
    const its = entR.results;
    entregues = ent.map((e) => ({ ...e, itens: its.filter((i) => i.pedido_id === e.id).map((i) => ({ nome: i.nome, quantidade: i.quantidade })) }));
  }
  if (!pedidos.length) return { pedidos: [], entregues };
  const itens = itensR.results;
  const receita = (pid, q) => (cat.fichas.get(pid) ?? []).map((f) => ({ insumo: f.insumo, quantidade: r3(f.quantidade * q), unidade: f.unidade, observacao: f.observacao }));
  return {
    entregues,
    pedidos: pedidos.map((p) => ({ ...p, itens: itens.filter((i) => i.pedido_id === p.id).map((i) => cat.comps.has(i.produto_id)
      ? { id: i.id, pronto: !!i.pronto_em, pronta: !!i.pronta, nome: i.nome, quantidade: i.quantidade, combo: cat.comps.get(i.produto_id).map((c) => ({ nome: c.nome, quantidade: c.quantidade * i.quantidade, receita: receita(c.produto_id, c.quantidade * i.quantidade) })) }
      : { id: i.id, pronto: !!i.pronto_em, pronta: !!i.pronta, nome: i.nome, quantidade: i.quantidade, receita: receita(i.produto_id, i.quantidade) }) })),
  };
}

const AVISOS = {
  preparando: { titulo: 'Seu pedido começou a ser preparado! 🍹', corpo: (n) => `Pedido ${n}: já estamos preparando.`, vibrar: [300, 120, 300, 120, 600] },
  pronto: { titulo: 'Seu pedido está pronto! 🎉', corpo: (n) => `Pedido ${n}: retire no balcão mostrando o QR.`, vibrar: [600, 150, 600, 150, 600, 150, 900] },
};

/**
 * Avisos (push para o app e canal iFood/99Food) saem DEPOIS da resposta: a tela não espera a rede.
 * Com ctx (Cloudflare) vai para waitUntil; sem ctx (testes) espera aqui. A resposta não depende do resultado.
 */
function depoisDaResposta(ctx, tarefa) {
  const p = tarefa().catch((e) => console.error('aviso do pedido:', e?.message ?? e));
  if (ctx?.waitUntil) ctx.waitUntil(p); else return p;
  return null;
}

export async function rotearProducao(request, env, url, ctx) {
  if (!(await usuarioLogado(request, env))) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname;
  if (m === 'GET' && p === '/api/producao') return json({ ...(await listarProducao(db)), push: pushLigado(env) });
  const ki = p.match(/^\/api\/producao\/([\w-]+)\/item\/(\d+)\/pronto$/);
  if (m === 'POST' && ki) return itemPronto(env, db, ki[1], Number(ki[2]), request, ctx);
  const k = p.match(/^\/api\/producao\/([\w-]+)\/preparo$/);
  if (m === 'POST' && k) {
    let c = {}; try { c = await request.json(); } catch { /* vazio */ }
    const acao = c?.acao;
    if (!AVISOS[acao]) return erro('Escolha “preparando” ou “pronto”.');
    const orig = await db.prepare('SELECT origem FROM pedido WHERE id = ?').bind(k[1]).first();
    if (orig?.origem === 'balcao') {   // venda de balcão: só marca o andamento; não há cliente para avisar
      const sql = acao === 'preparando'
        ? "UPDATE pedido SET preparo_em = datetime('now') WHERE id = ? AND origem = 'balcao' AND status = 'entregue' AND preparo_em IS NULL AND pronto_em IS NULL"
        : "UPDATE pedido SET pronto_em = datetime('now'), preparo_em = COALESCE(preparo_em, datetime('now')) WHERE id = ? AND origem = 'balcao' AND status = 'entregue' AND pronto_em IS NULL";
      const r = await db.prepare(sql).bind(k[1]).run();
      if (!r?.meta?.changes) return erro('Esse pedido não está mais nessa etapa.', 409);
      if (acao === 'pronto') await db.prepare("UPDATE item_pedido SET pronto_em = COALESCE(pronto_em, datetime('now')) WHERE pedido_id = ?").bind(k[1]).run();
      return json({ ok: true });
    }
    const de = acao === 'preparando' ? "('recebido')" : "('recebido', 'preparando')";
    const col = acao === 'preparando' ? 'preparo_em' : 'pronto_em';
    const r = await db.prepare(`UPDATE pedido SET status = ?, ${col} = datetime('now') WHERE id = ? AND origem = 'celular' AND status IN ${de}`).bind(acao, k[1]).run();
    if (!r?.meta?.changes) return erro('Esse pedido não está mais nessa etapa (talvez já tenha sido retirado).', 409);
    if (acao === 'pronto') await db.prepare("UPDATE item_pedido SET pronto_em = COALESCE(pronto_em, datetime('now')) WHERE pedido_id = ?").bind(k[1]).run();
    await depoisDaResposta(ctx, async () => {   // avisos: canal (iFood/99Food, não faz nada em pedido do app) e push ao celular
      await avisarCanal(db, env, k[1], acao);
      const ped = await db.prepare('SELECT numero FROM pedido WHERE id = ?').bind(k[1]).first();
      const a = AVISOS[acao], tx = textosPedido(await itensComPronta(db, k[1]), ped.numero)[acao];
      await avisarPedido(env, k[1], { titulo: tx.titulo, corpo: tx.corpo, vibrar: a.vibrar, numero: ped.numero, etapa: acao });
    });
    return json({ ok: true });
  }
  return null;
}

/** Marca (ou desmarca) um item como pronto. Todos os itens de produção prontos → o pedido inteiro fica pronto (e o cliente é avisado). */
async function itemPronto(env, db, pedidoId, itemId, request, ctx) {
  let c = {}; try { c = await request.json(); } catch { /* vazio */ }
  const marcar = c?.pronto !== false;
  const ped = await db.prepare('SELECT id, numero, origem, status, preparo_em, pronto_em FROM pedido WHERE id = ?').bind(pedidoId).first();
  if (!ped) return erro('Pedido não encontrado.', 404);
  const aberto = ped.origem === 'celular' ? ['recebido', 'preparando'].includes(ped.status) : (ped.origem === 'balcao' && ped.status === 'entregue' && !ped.pronto_em);
  if (!aberto) return erro('Esse pedido não está mais em produção.', 409);
  const it = await db.prepare('SELECT i.id, i.nome, COALESCE(p.pronta_entrega, 0) AS pronta FROM item_pedido i LEFT JOIN produto p ON p.id = i.produto_id WHERE i.id = ? AND i.pedido_id = ?').bind(itemId, pedidoId).first();
  if (!it) return erro('Item não encontrado.', 404);
  await db.prepare(marcar ? "UPDATE item_pedido SET pronto_em = COALESCE(pronto_em, datetime('now')) WHERE id = ?" : 'UPDATE item_pedido SET pronto_em = NULL WHERE id = ?').bind(itemId).run();
  if (marcar) {   // mexer em um item já conta como começo do preparo
    if (ped.origem === 'celular') await db.prepare("UPDATE pedido SET status = 'preparando', preparo_em = COALESCE(preparo_em, datetime('now')) WHERE id = ? AND status = 'recebido'").bind(pedidoId).run();
    else await db.prepare("UPDATE pedido SET preparo_em = COALESCE(preparo_em, datetime('now')) WHERE id = ?").bind(pedidoId).run();
  }
  const falta = await db.prepare('SELECT COUNT(*) AS n FROM item_pedido i LEFT JOIN produto p ON p.id = i.produto_id WHERE i.pedido_id = ? AND i.quantidade - i.entregue_qtd > 0 AND COALESCE(p.pronta_entrega, 0) = 0 AND i.pronto_em IS NULL').bind(pedidoId).first();
  let todos = false;
  if (marcar && falta.n === 0) {
    todos = true;
    const col = ped.origem === 'celular' ? "UPDATE pedido SET status = 'pronto', pronto_em = datetime('now') WHERE id = ? AND origem = 'celular' AND status IN ('recebido', 'preparando')" : "UPDATE pedido SET pronto_em = datetime('now') WHERE id = ? AND origem = 'balcao' AND status = 'entregue' AND pronto_em IS NULL";
    const r = await db.prepare(col).bind(pedidoId).run();
    if (r?.meta?.changes) {
      await depoisDaResposta(ctx, async () => {
        await avisarCanal(db, env, pedidoId, 'pronto');
        if (ped.origem === 'celular') {
          const a = AVISOS.pronto, tx = textosPedido(await itensComPronta(db, pedidoId), ped.numero).pronto;
          await avisarPedido(env, pedidoId, { titulo: tx.titulo, corpo: tx.corpo, vibrar: a.vibrar, numero: ped.numero, etapa: 'pronto' });
        }
      });
    }
  } else if (marcar && ped.origem === 'celular' && !it.pronta) {   // ainda faltam itens: avisa só o que já ficou pronto
    await depoisDaResposta(ctx, () => avisarPedido(env, pedidoId, { titulo: `Seu ${it.nome} está pronto! 🎉`, corpo: `Pedido ${ped.numero}: pode buscar no balcão mostrando o QR. Os outros itens já vêm.`, vibrar: AVISOS.pronto.vibrar, numero: ped.numero, etapa: 'item' }));
  }
  return json({ ok: true, pedido_pronto: todos });
}
