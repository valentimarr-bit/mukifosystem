// Sugestões de lucro no Início: junta os dados do banco para o motor (src/dominio/sugestoes.js) e aplica/desfaz
// a sugestão escolhida pelo botão "Implementar". O servidor recalcula a sugestão pelo id: a tela não manda preço nem janela.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { custoSql } from './desempenho.js';
import { normalizarNome } from './dominio/estoque.js';
import { gerarSugestoes } from './dominio/sugestoes.js';

const VENDA = "p.status NOT IN ('cancelado', 'aberta', 'aguardando_pagamento')";
const erro = (m, s = 400) => json({ erro: m }, s);
const r2 = (n) => Math.round(n * 100) / 100;

/** Lê do banco tudo o que o motor precisa (56 dias). `base` = resultado de periodo() já calculado no Início. */
export async function dadosSugestoes(db, de, ate, base) {
  const q = (sql, ...b) => db.prepare(sql).bind(...b).all().then((r) => r.results);
  const [cad, porNome, grade, diasProd, pares, porProd, totPed, extras, promos, combos, insumos, fichas] = await Promise.all([
    q(`SELECT p.id, p.nome, p.nome_normalizado AS norm, p.categoria, p.preco_venda AS preco, ${custoSql("'salao'")} AS custo,
         (SELECT COUNT(*) FROM combo_item WHERE combo_id = p.id) + (SELECT COUNT(*) FROM produto_componente WHERE produto_id = p.id) AS combo
       FROM produto p WHERE p.ativo = 1`),
    q(`SELECT ip.produto_id, ip.nome, SUM(ip.quantidade) AS qtd, SUM(ip.quantidade * ip.preco) AS fat FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id
       WHERE ${VENDA} AND p.dia BETWEEN ? AND ? GROUP BY ip.produto_id, ip.nome`, de, ate),
    q(`SELECT ip.produto_id, CAST(strftime('%w', p.dia) AS INTEGER) AS dow, CAST(strftime('%H', datetime(p.pago_em, '-3 hours')) AS INTEGER) AS hora,
         SUM(ip.quantidade) AS qtd, SUM(ip.quantidade * ip.preco) AS fat FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id
       WHERE ${VENDA} AND p.origem <> 'relatorio' AND p.pago_em IS NOT NULL AND ip.produto_id IS NOT NULL AND p.dia BETWEEN ? AND ? GROUP BY ip.produto_id, dow, hora`, de, ate),
    q(`SELECT ip.produto_id, ip.nome, p.dia, SUM(ip.quantidade) AS qtd, SUM(ip.quantidade * ip.preco) AS fat FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id
       WHERE ${VENDA} AND ip.preco > 0 AND p.dia BETWEEN ? AND ? GROUP BY ip.produto_id, ip.nome, p.dia`, de, ate),
    q(`SELECT a.produto_id AS a, b.produto_id AS b, COUNT(DISTINCT a.pedido_id) AS n FROM item_pedido a
       JOIN item_pedido b ON b.pedido_id = a.pedido_id AND b.produto_id > a.produto_id JOIN pedido p ON p.id = a.pedido_id
       WHERE ${VENDA} AND p.origem <> 'relatorio' AND p.dia BETWEEN ? AND ? GROUP BY a.produto_id, b.produto_id HAVING n >= 2 ORDER BY n DESC LIMIT 400`, de, ate),
    q(`SELECT ip.produto_id, COUNT(DISTINCT ip.pedido_id) AS n FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id
       WHERE ${VENDA} AND p.origem <> 'relatorio' AND ip.produto_id IS NOT NULL AND p.dia BETWEEN ? AND ? GROUP BY ip.produto_id`, de, ate),
    db.prepare(`SELECT COUNT(*) AS n FROM pedido p WHERE ${VENDA} AND p.origem NOT IN ('relatorio', 'caixa') AND p.dia BETWEEN ? AND ?`).bind(de, ate).first(),
    q(`SELECT ip.produto_id, AVG(p.total - ip.quantidade * ip.preco) AS extra FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id
       WHERE ${VENDA} AND p.origem <> 'relatorio' AND ip.produto_id IS NOT NULL AND p.dia BETWEEN ? AND ? GROUP BY ip.produto_id`, de, ate),
    q(`SELECT pr.id, pr.produto_id, pr.preco, pr.dias, pr.hora_inicio, pr.hora_fim, pr.data_inicio, pr.data_fim, pr.criado_em, pd.nome,
         (SELECT ganho_previsto FROM sugestao_aplicada s WHERE s.promocao_id = pr.id AND s.desfeito_em IS NULL ORDER BY s.id DESC LIMIT 1) AS previsto
       FROM promocao pr JOIN produto pd ON pd.id = pr.produto_id WHERE pr.ativo = 1 AND (pr.data_fim IS NULL OR pr.data_fim >= ?)`, ate),
    q('SELECT combo_id, produto_id FROM combo_item ci JOIN produto p ON p.id = ci.combo_id WHERE p.ativo = 1'),
    q(`SELECT i.id, i.nome, COALESCE(i.preco_unidade, i.preco_referencia, 0) AS preco, COALESCE(SUM(m.quantidade), 0) AS estoque,
         COALESCE(SUM(CASE WHEN m.tipo = 'venda' AND m.criado_em >= datetime(?, '-27 days') THEN -m.quantidade END), 0) AS consumo
       FROM insumo i LEFT JOIN movimento_estoque m ON m.insumo_id = i.id WHERE i.ativo = 1 AND i.producao_propria = 0 GROUP BY i.id`, ate),
    q('SELECT insumo_id, produto_id FROM ficha_tecnica'),
  ]);
  const ids = new Map(cad.map((p) => [p.norm, p.id])), idDe = (r) => r.produto_id ?? ids.get(normalizarNome(r.nome)) ?? null;
  const agg = new Map();
  for (const r of porNome) { const id = idDe(r); if (id == null) continue; const a = agg.get(id) ?? { qtd: 0, fat: 0 }; a.qtd += r.qtd; a.fat += r.fat ?? 0; agg.set(id, a); }
  const produtos = cad.filter((p) => agg.has(p.id)).map((p) => ({ id: p.id, nome: p.nome, categoria: p.categoria, preco: p.preco, custo: r2(p.custo ?? 0), combo: p.combo > 0, qtd: agg.get(p.id).qtd, fat: r2(agg.get(p.id).fat) }));
  const dp = new Map();
  for (const r of diasProd) { const id = idDe(r); if (id == null) continue; const k = id + '|' + r.dia, a = dp.get(k) ?? { produto_id: id, dia: r.dia, qtd: 0, fat: 0 }; a.qtd += r.qtd; a.fat += r.fat; dp.set(k, a); }
  // vendas por dia e hora dos produtos em promoção (para medir se a promoção está dando lucro)
  const emPromo = [...new Set(promos.map((x) => x.produto_id))];
  const vendasPromo = emPromo.length ? await q(`SELECT ip.produto_id, p.dia, CAST(strftime('%H', datetime(p.pago_em, '-3 hours')) AS INTEGER) AS hora, SUM(ip.quantidade) AS qtd, SUM(ip.quantidade * ip.preco) / SUM(ip.quantidade) AS preco
       FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id WHERE ${VENDA} AND p.origem <> 'relatorio' AND p.pago_em IS NOT NULL AND p.dia BETWEEN ? AND ?
       AND ip.produto_id IN (${emPromo.map(() => '?').join(',')}) GROUP BY ip.produto_id, p.dia, hora`, de, ate, ...emPromo) : [];
  const porInsumo = new Map(); for (const f of fichas) (porInsumo.get(f.insumo_id) ?? porInsumo.set(f.insumo_id, []).get(f.insumo_id)).push(f.produto_id);
  const nomeProd = new Map(cad.map((p) => [p.id, p.nome]));
  const parados = insumos.filter((i) => i.estoque > 0 && i.preco > 0 && i.consumo > 0).map((i) => ({ insumo: i.nome, valor: r2(i.estoque * i.preco), dias: Math.round(i.estoque / (i.consumo / 28)), produtos: porInsumo.get(i.id) ?? [] }))
    .filter((i) => i.dias > 45 && i.valor >= 100).sort((a, b) => b.valor - a.valor).slice(0, 5).map((i) => ({ ...i, nomes: i.produtos.map((id) => nomeProd.get(id)).filter(Boolean) }));
  const cmb = new Map(); for (const c of combos) (cmb.get(c.combo_id) ?? cmb.set(c.combo_id, []).get(c.combo_id)).push(c.produto_id);
  return {
    produtos, grade, diasProd: [...dp.values()].map((x) => ({ produto_id: x.produto_id, dia: x.dia, qtd: x.qtd, preco: x.qtd ? x.fat / x.qtd : 0 })),
    cesta: { pedidos: totPed?.n ?? 0, porProduto: Object.fromEntries(porProd.map((x) => [x.produto_id, x.n])), pares },
    extras: Object.fromEntries(extras.map((x) => [x.produto_id, Math.max(0, x.extra ?? 0)])),
    margemCasa: base?.margem_pct != null ? base.margem_pct / 100 : 0.6,
    promos, vendasPromo, combos: [...cmb.values()], parados,
    dias: base?.dias ?? [], cobertura_ficha_pct: base?.cobertura_ficha_pct ?? null, sem_ficha: base?.sem_ficha ?? [],
  };
}

export async function calcularSugestoes(db, { hoje, de, ate, base, tempo }) {
  const d = await dadosSugestoes(db, de, ate, base);
  const dias = (d.dias ?? []).filter((x) => x.fat > 0);
  return gerarSugestoes({ ...d, hoje, semanas: Math.max(1, dias.length / 6), previsao: tempo?.previsao ?? [], historico: tempo?.historico ?? {} });
}

const pode = (eu, mod) => eu.papel === 'superadmin' || eu.modulos?.includes(mod);
const moduloDa = (tipo) => (tipo === 'combo' ? 'combos' : 'produtos');

/** Aplica a ação de uma sugestão. Devolve { ok, aplicada, mensagem } ou { erro, status }. */
export async function aplicarSugestao(db, s, eu) {
  const a = s.acao;
  if (!a) return { erro: 'Esta sugestão é só um aviso: não tem o que implementar.', status: 400 };
  if (!pode(eu, moduloDa(a.tipo))) return { erro: 'Seu login não pode mudar ' + (a.tipo === 'combo' ? 'combos' : 'produtos e preços') + '. Peça ao dono.', status: 403 };
  const reg = { chave: s.id, tipo: a.tipo, titulo: s.titulo, produto_id: a.produto_id ?? null, promocao_id: null, combo_id: null, preco_antes: null, preco_depois: null, ganho: s.ganho_semana ?? null };
  if (a.tipo === 'promocao') {
    const p = await db.prepare('SELECT id, preco_venda FROM produto WHERE id = ? AND ativo = 1').bind(a.produto_id).first();
    if (!p) return { erro: 'Produto não encontrado ou desativado.', status: 404 };
    const r = await db.prepare('INSERT INTO promocao (produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo) VALUES (?, ?, ?, ?, ?, ?, ?, 1) RETURNING id')
      .bind(a.produto_id, a.preco, a.dias, a.hora_inicio, a.hora_fim, a.data_inicio, a.data_fim).first();
    Object.assign(reg, { promocao_id: r.id, preco_antes: p.preco_venda, preco_depois: a.preco });
  } else if (a.tipo === 'preco') {
    const p = await db.prepare('SELECT id, preco_venda FROM produto WHERE id = ? AND ativo = 1').bind(a.produto_id).first();
    if (!p) return { erro: 'Produto não encontrado ou desativado.', status: 404 };
    if (Math.abs((p.preco_venda ?? 0) - a.preco_de) > 0.009) return { erro: 'O preço deste produto mudou desde o cálculo. Atualize a tela.', status: 409 };
    await db.prepare('UPDATE produto SET preco_venda = ? WHERE id = ?').bind(a.preco, a.produto_id).run();
    Object.assign(reg, { preco_antes: p.preco_venda, preco_depois: a.preco });
  } else if (a.tipo === 'combo') {
    const nome = a.nome, norm = normalizarNome(nome);
    if (await db.prepare('SELECT id FROM produto WHERE nome_normalizado = ?').bind(norm).first()) return { erro: 'Já existe um produto com o nome "' + nome + '".', status: 409 };
    const novo = await db.prepare("INSERT INTO produto (nome, nome_normalizado, categoria, preco_venda, baixa_estoque, ativo) VALUES (?, ?, 'Promoções e kits', ?, 1, 1) RETURNING id").bind(nome, norm, a.preco).first();
    await db.batch(a.itens.map((i) => db.prepare('INSERT INTO combo_item (combo_id, produto_id, quantidade) VALUES (?, ?, ?)').bind(novo.id, i.produto_id, i.quantidade)));
    Object.assign(reg, { combo_id: novo.id, preco_depois: a.preco });
  } else if (a.tipo === 'pausar') {
    const pr = await db.prepare('SELECT id, produto_id FROM promocao WHERE id = ?').bind(a.promocao_id).first();
    if (!pr) return { erro: 'Promoção não encontrada.', status: 404 };
    await db.prepare('UPDATE promocao SET ativo = 0 WHERE id = ?').bind(a.promocao_id).run();
    Object.assign(reg, { promocao_id: pr.id, produto_id: pr.produto_id });
  } else return { erro: 'Ação desconhecida.', status: 400 };
  const r = await db.prepare(`INSERT INTO sugestao_aplicada (chave, tipo, titulo, produto_id, promocao_id, combo_id, preco_antes, preco_depois, ganho_previsto, aplicado_por)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`).bind(reg.chave, reg.tipo, reg.titulo, reg.produto_id, reg.promocao_id, reg.combo_id, reg.preco_antes, reg.preco_depois, reg.ganho, eu.nome ?? null).first();
  const msg = { promocao: 'Promoção criada e já valendo no balcão, no salão e no app.', preco: 'Preço novo já valendo.', combo: 'Combo criado em "Promoções e kits". Confira a foto em Produtos.', pausar: 'Promoção pausada.' }[a.tipo];
  return { ok: true, aplicada: r.id, mensagem: msg };
}

/** Desfaz uma sugestão aplicada (só a mais recente de cada coisa; preço volta se ninguém mexeu depois). */
export async function desfazerSugestao(db, id, eu) {
  const s = await db.prepare('SELECT * FROM sugestao_aplicada WHERE id = ? AND desfeito_em IS NULL').bind(id).first();
  if (!s) return { erro: 'Nada para desfazer.', status: 404 };
  if (!pode(eu, moduloDa(s.tipo))) return { erro: 'Seu login não pode desfazer isto.', status: 403 };
  if (s.tipo === 'promocao') await db.prepare('UPDATE promocao SET ativo = 0 WHERE id = ?').bind(s.promocao_id).run();
  else if (s.tipo === 'pausar') await db.prepare('UPDATE promocao SET ativo = 1 WHERE id = ?').bind(s.promocao_id).run();
  else if (s.tipo === 'combo') await db.prepare('UPDATE produto SET ativo = 0 WHERE id = ?').bind(s.combo_id).run();
  else if (s.tipo === 'preco') {
    const p = await db.prepare('SELECT preco_venda FROM produto WHERE id = ?').bind(s.produto_id).first();
    if (p && Math.abs(p.preco_venda - s.preco_depois) > 0.009) return { erro: 'O preço já foi mudado de novo depois; ajuste em Produtos.', status: 409 };
    await db.prepare('UPDATE produto SET preco_venda = ? WHERE id = ?').bind(s.preco_antes, s.produto_id).run();
  }
  await db.prepare("UPDATE sugestao_aplicada SET desfeito_em = datetime('now') WHERE id = ?").bind(id).run();
  return { ok: true, mensagem: 'Desfeito.' };
}

/** Rotas: POST /api/inicio/sugestoes/aplicar { id }  e  POST /api/inicio/sugestoes/desfazer { aplicada }. */
export async function rotearSugestoes(request, env, url, obterSugestoes, limparCache) {
  if (request.method !== 'POST') return null;
  const m = url.pathname.match(/^\/api\/inicio\/sugestoes\/(aplicar|desfazer)$/);
  if (!m) return null;
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  let corpo = {}; try { corpo = (await request.json()) ?? {}; } catch { return erro('Corpo da requisição não é JSON'); }
  let r;
  if (m[1] === 'aplicar') {
    const lista = await obterSugestoes(eu);
    if (!lista) return erro('Seu login não vê as sugestões.', 403);
    const s = lista.find((x) => x.id === corpo.id);
    if (!s) return erro('Essa sugestão mudou com as vendas novas. Atualize a tela e veja a versão nova.', 409);
    r = await aplicarSugestao(env.DB, s, eu);
  } else r = await desfazerSugestao(env.DB, Number(corpo.aplicada), eu);
  if (r.erro) return erro(r.erro, r.status);
  limparCache();
  return json(r);
}
