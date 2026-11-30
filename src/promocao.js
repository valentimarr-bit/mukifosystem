// Promoções agendadas na API: preço promocional por produto e agenda ("só aparece em") do produto que é promoção.
// Rotas: GET/POST /api/produtos/:id/promocoes, PUT /api/produtos/:id/agenda, PUT/DELETE /api/promocoes/:id.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { precoDaHora, validarJanela, janelaVazia, lerJanela, diasDe, dentroDaJanela } from './dominio/promocao.js';

const erro = (msg, status = 400) => json({ erro: msg }, status);

/** Lê as promoções ATIVAS (ou todas dos ids pedidos) numa única consulta. Devolve Map produto_id → [promo]. */
export async function carregarPromocoes(db, ids = null) {
  const lista = ids ? [...new Set(ids)] : null;
  if (lista && !lista.length) return new Map();
  const sql = `SELECT id, produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo FROM promocao WHERE ativo = 1${lista ? ` AND produto_id IN (${lista.map(() => '?').join(',')})` : ''}`;
  const { results } = await db.prepare(sql).bind(...(lista ?? [])).all();
  const mapa = new Map();
  for (const r of results) {
    if (!mapa.has(r.produto_id)) mapa.set(r.produto_id, []);
    mapa.get(r.produto_id).push(r);
  }
  return mapa;
}

/** Forma que a tela recebe: dias como lista de números, ativo como booleano e se vale agora. */
function paraTela(r, agora = new Date()) {
  const janela = { dias: r.dias, hora_inicio: r.hora_inicio, hora_fim: r.hora_fim, data_inicio: r.data_inicio, data_fim: r.data_fim };
  return { id: r.id, preco: r.preco, dias: diasDe(r.dias), hora_inicio: r.hora_inicio, hora_fim: r.hora_fim,
    data_inicio: r.data_inicio, data_fim: r.data_fim, ativo: !!r.ativo, agora: !!r.ativo && dentroDaJanela(janela, agora) };
}

async function listarDoProduto(db, produtoId) {
  const { results } = await db.prepare('SELECT id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo FROM promocao WHERE produto_id = ? ORDER BY ativo DESC, id').bind(produtoId).all();
  const agora = new Date();
  return results.map((r) => paraTela(r, agora));
}

/** Confere o preço e a janela da promoção. Devolve { dados } ou { erro }. */
function validarPromo(corpo) {
  const preco = Number(corpo?.preco);
  if (corpo?.preco === '' || corpo?.preco == null || !Number.isFinite(preco) || preco <= 0 || preco >= 100000) return { erro: 'Digite o preço promocional (maior que zero).' };
  const j = validarJanela(corpo);
  if (j.erro) return { erro: j.erro };
  return { dados: { preco: Math.round(preco * 100) / 100, ...j.janela, ativo: corpo.ativo === false || corpo.ativo === 0 ? 0 : 1 } };
}

export async function rotearPromocoes(request, env, url) {
  const db = env.DB;
  const m = request.method;
  const doProduto = url.pathname.match(/^\/api\/produtos\/(\d+)\/(promocoes|agenda)$/);
  const dePromo = url.pathname.match(/^\/api\/promocoes\/(\d+)$/);
  if (!doProduto && !dePromo) return null;

  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);

  let corpo = {};
  if (m === 'POST' || m === 'PUT') {
    try { corpo = (await request.json()) ?? {}; } catch { return erro('Corpo da requisição não é JSON'); }
  }

  if (doProduto) {
    const produtoId = Number(doProduto[1]);
    const p = await db.prepare('SELECT id, nome, preco_venda FROM produto WHERE id = ?').bind(produtoId).first();
    if (!p) return erro('Produto não encontrado.', 404);

    if (doProduto[2] === 'agenda') {
      if (m !== 'PUT') return erro('Método não aceito.', 405);
      const j = validarJanela(corpo);
      if (j.erro) return erro(j.erro);
      const agenda = janelaVazia(j.janela) ? null : JSON.stringify(j.janela);
      await db.prepare('UPDATE produto SET agenda = ? WHERE id = ?').bind(agenda, produtoId).run();
      return json({ ok: true, agenda: lerJanela(agenda) });
    }

    if (m === 'GET') return json({ promocoes: await listarDoProduto(db, produtoId) });
    if (m === 'POST') {
      const v = validarPromo(corpo);
      if (v.erro) return erro(v.erro);
      const d = v.dados;
      await db.prepare('INSERT INTO promocao (produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(produtoId, d.preco, d.dias, d.hora_inicio, d.hora_fim, d.data_inicio, d.data_fim, d.ativo).run();
      return json({ ok: true, promocoes: await listarDoProduto(db, produtoId) }, 201);
    }
    return erro('Método não aceito.', 405);
  }

  // /api/promocoes/:id
  const id = Number(dePromo[1]);
  const atual = await db.prepare('SELECT id, produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo FROM promocao WHERE id = ?').bind(id).first();
  if (!atual) return erro('Promoção não encontrada.', 404);
  if (m === 'DELETE') {
    await db.prepare('DELETE FROM promocao WHERE id = ?').bind(id).run();
    return json({ apagado: true, promocoes: await listarDoProduto(db, atual.produto_id) });
  }
  if (m === 'PUT') {
    // Campos que não vierem no corpo ficam como estão (assim o botão Pausar/Ativar manda só { ativo }).
    const mesclado = { ...atual, ...Object.fromEntries(Object.entries(corpo).filter(([, v]) => v !== undefined)) };
    if (mesclado.preco == null) mesclado.preco = atual.preco;
    const v = validarPromo({ ...mesclado, ativo: mesclado.ativo ? 1 : 0 });
    if (v.erro) return erro(v.erro);
    const d = v.dados;
    await db.prepare('UPDATE promocao SET preco = ?, dias = ?, hora_inicio = ?, hora_fim = ?, data_inicio = ?, data_fim = ?, ativo = ? WHERE id = ?')
      .bind(d.preco, d.dias, d.hora_inicio, d.hora_fim, d.data_inicio, d.data_fim, d.ativo, id).run();
    return json({ ok: true, promocoes: await listarDoProduto(db, atual.produto_id) });
  }
  return erro('Método não aceito.', 405);
}

/** Preço de venda que vale agora para um lote de produtos (uma consulta só para as promoções). */
export async function precosAgora(db, produtos, agora = new Date()) {
  const mapa = await carregarPromocoes(db, produtos.map((p) => p.id));
  return new Map(produtos.map((p) => [p.id, precoDaHora(p, mapa.get(p.id) ?? [], agora)]));
}
