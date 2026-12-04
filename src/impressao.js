// Impressão por setor (lote D3). Cada setor tem um celular/tablet Android com o app gratuito RawBT pareado na impressora
// Bluetooth; a página /impressao.html?setor=drinks fica aberta nele, busca os itens novos e manda cada cupom ao RawBT.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { diaDoTurno } from './venda.js';

const erro = (m, s = 400) => json({ erro: m }, s);
export const SETORES = [
  { id: 'drinks', nome: 'Drinks' }, { id: 'bebidas', nome: 'Bebidas (cerveja, refri)' }, { id: 'cozinha', nome: 'Cozinha' }, { id: 'balcao', nome: 'Balcão (o resto)' }];

/** Setor do produto: o escolhido no produto; senão o da categoria (tela Impressora); senão a regra automática pelo nome da categoria. */
export function setorDe(setor, categoria, mapa) {
  if (setor && SETORES.some((s) => s.id === setor)) return setor;
  const doMapa = mapa?.get(String(categoria ?? ''));
  if (doMapa && SETORES.some((s) => s.id === doMapa)) return doMapa;
  const c = String(categoria ?? '').toLowerCase();
  if (/drink|dose|caipi/.test(c)) return 'drinks';
  if (/cerveja|long neck|refrigerante|água|agua|energ/.test(c)) return 'bebidas';
  if (/porç|porc|prato|lanche|comida/.test(c)) return 'cozinha';
  return 'balcao';
}

/** Itens pagos de hoje, ainda não impressos, do setor, agrupados em cupons por pedido (opcionais junto do item). */
export async function pendentes(db, setor) {
  const mapa = new Map((await db.prepare('SELECT categoria, setor FROM categoria_setor').all()).results.map((r) => [r.categoria, r.setor]));
  const { results } = await db.prepare(`SELECT ip.id, ip.pedido_id, ip.nome, ip.quantidade, ip.pai_id, pr.setor, pr.categoria, p.numero, p.origem, p.mesa, p.nome_cliente, p.pago_em, p.estimado_min
    FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id LEFT JOIN produto pr ON pr.id = ip.produto_id
    WHERE p.dia = ? AND p.pago_em IS NOT NULL AND p.status <> 'cancelado' AND p.origem IN ('balcao', 'celular') AND ip.impresso_em IS NULL
    ORDER BY p.pago_em, ip.id`).bind(diaDoTurno()).all();
  const filhos = new Map(); for (const r of results) if (r.pai_id) { if (!filhos.has(r.pai_id)) filhos.set(r.pai_id, []); filhos.get(r.pai_id).push(r); }
  const cupons = new Map();
  for (const r of results) {
    if (r.pai_id || setorDe(r.setor, r.categoria, mapa) !== setor) continue;
    if (!cupons.has(r.pedido_id)) cupons.set(r.pedido_id, { pedido_id: r.pedido_id, numero: r.numero, origem: r.origem, mesa: r.mesa, cliente: r.nome_cliente, pago_em: r.pago_em, estimado_min: r.estimado_min, itens: [] });
    cupons.get(r.pedido_id).itens.push({ id: r.id, nome: r.nome, quantidade: r.quantidade, opcionais: (filhos.get(r.id) ?? []).map((f) => ({ id: f.id, nome: f.nome })) });
  }
  return [...cupons.values()];
}

export async function rotearImpressao(request, env, url) {
  if (!(await usuarioLogado(request, env))) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname;
  if (m === 'GET' && p === '/api/impressao/setores') return json({ setores: SETORES });
  if (m === 'GET' && p === '/api/impressao/categorias') {   // todas as categorias do cardápio e o setor de cada uma
    const { results } = await db.prepare("SELECT DISTINCT categoria FROM produto WHERE categoria IS NOT NULL AND categoria <> '' AND ativo = 1 ORDER BY categoria").all();
    const mapa = new Map((await db.prepare('SELECT categoria, setor FROM categoria_setor').all()).results.map((r) => [r.categoria, r.setor]));
    return json({ setores: SETORES, categorias: results.map((r) => ({ categoria: r.categoria, setor: setorDe(null, r.categoria, mapa), definido: mapa.has(r.categoria) })) });
  }
  if (m === 'PUT' && p === '/api/impressao/categorias') {   // { categoria, setor }
    const eu = await usuarioLogado(request, env);
    if (eu.papel !== 'superadmin' && eu.papel !== 'gerente') return erro('Só o dono ou o gerente muda o setor das categorias.', 403);
    let c = {}; try { c = await request.json(); } catch { return erro('Corpo da requisição não é JSON'); }
    const categoria = String(c.categoria ?? '').trim();
    if (!categoria || !SETORES.some((s) => s.id === c.setor)) return erro('Escolha a categoria e o setor.');
    await db.prepare('INSERT INTO categoria_setor (categoria, setor) VALUES (?, ?) ON CONFLICT(categoria) DO UPDATE SET setor = excluded.setor').bind(categoria, c.setor).run();
    return json({ ok: true });
  }
  if (m === 'GET' && p === '/api/impressao') {
    const setor = url.searchParams.get('setor');
    if (!SETORES.some((s) => s.id === setor)) return erro('Setor inválido.');
    return json({ setor, cupons: await pendentes(db, setor) });
  }
  if (m === 'POST' && p === '/api/impressao/marcar') {   // impresso: o item e os opcionais dele não saem de novo
    let c = {}; try { c = await request.json(); } catch { return erro('Corpo da requisição não é JSON'); }
    const ids = Array.isArray(c.itens) ? c.itens.map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 200) : [];
    if (!ids.length) return erro('Nenhum item.');
    await db.batch(ids.map((id) => db.prepare("UPDATE item_pedido SET impresso_em = COALESCE(impresso_em, datetime('now')) WHERE id = ?1 OR pai_id = ?1").bind(id)));
    return json({ ok: true });
  }
  return null;
}
