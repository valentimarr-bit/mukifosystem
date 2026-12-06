// Módulo Salão: mapa de mesas e conta por mesa. A conta é uma comanda do BALCÃO (origem 'balcao') com `mesa` = nome da mesa;
// o lançamento de itens e a cobrança continuam na tela BALCÃO (/venda.html?comanda=ID). Exige login.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { novaComanda, lerComanda, recalcular } from './venda.js';
import { dividirConta, lerGrade, validarMapa } from './dominio/salao.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const nomeLimpo = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);

/** Mesas com a conta aberta de cada uma (itens, total e há quanto tempo). */
export async function mapaDeMesas(db) {
  const [{ results: mesas }, { results: contas }] = await Promise.all([
    db.prepare('SELECT id, nome, ordem, pos_x, pos_y FROM mesa_salao WHERE ativa = 1 ORDER BY ordem, id').all(),
    db.prepare(`SELECT p.id, p.numero, p.mesa, p.total, p.criado_em, p.garcom, p.operador, (SELECT COALESCE(SUM(quantidade), 0) FROM item_pedido WHERE pedido_id = p.id) AS itens
                FROM pedido p WHERE p.origem = 'balcao' AND p.status = 'aberta' AND p.mesa IS NOT NULL ORDER BY p.criado_em`).all(),
  ]);
  const porMesa = new Map(contas.map((c) => [c.mesa, c]));
  return mesas.map((m) => {
    const c = porMesa.get(m.nome);
    return { id: m.id, nome: m.nome, x: m.pos_x ?? null, y: m.pos_y ?? null, ocupada: !!c, comanda: c ? { id: c.id, numero: c.numero, total: c.total, itens: c.itens, desde: c.criado_em, garcom: c.garcom ?? c.operador ?? null } : null };
  });
}

export async function rotearSalao(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname; let k;
  let corpo = {};
  if (m !== 'GET' && m !== 'DELETE') { try { corpo = await request.json(); } catch { return erro('Corpo da requisição não é JSON'); } }

  const grade = async () => lerGrade((await db.prepare("SELECT valor FROM configuracao WHERE chave = 'salao_grade'").first())?.valor);
  if (m === 'GET' && p === '/api/salao/mesas') return json({ mesas: await mapaDeMesas(db), grade: await grade() });

  const cuidaDasMesas = ['superadmin', 'gerente'].includes(eu.papel);   // criar e tirar mesa: só gerente
  if (m === 'POST' && p === '/api/salao/mesas') {   // uma mesa ({ nome }) ou várias de uma vez ({ quantidade }): "Mesa 1" … "Mesa N"
    if (!cuidaDasMesas) return erro('Só o gerente cria mesas.', 403);
    const { results: atuais } = await db.prepare('SELECT nome FROM mesa_salao').all();
    const tem = new Set(atuais.map((x) => x.nome));
    const novas = [];
    if (corpo.quantidade != null) {
      const n = Number(corpo.quantidade);
      if (!Number.isInteger(n) || n < 1 || n > 100) return erro('Quantidade de mesas: de 1 a 100.');
      for (let i = 1; novas.length < n && i < 1000; i++) if (!tem.has(`Mesa ${i}`)) novas.push(`Mesa ${i}`);
    } else {
      const nome = nomeLimpo(corpo.nome);
      if (!nome) return erro('Dê um nome para a mesa.');
      if (tem.has(nome)) return erro('Já existe uma mesa com esse nome.', 409);
      novas.push(nome);
    }
    const ordem = (await db.prepare('SELECT COALESCE(MAX(ordem), 0) AS o FROM mesa_salao').first()).o;
    await db.batch(novas.map((n, i) => db.prepare('INSERT INTO mesa_salao (nome, ordem) VALUES (?, ?)').bind(n, ordem + i + 1)));
    return json({ ok: true, criadas: novas.length }, 201);
  }

  if (m === 'PUT' && p === '/api/salao/mapa') {   // desenho do salão: tamanho da grade e casa de cada mesa
    if (!cuidaDasMesas) return erro('Só o gerente arruma o mapa do salão.', 403);
    const { results: ativas } = await db.prepare('SELECT id, pos_x, pos_y FROM mesa_salao WHERE ativa = 1').all();
    // mesa que não veio no pedido fica onde está (e entra na conferência de casa repetida)
    const enviadas = new Set((Array.isArray(corpo.posicoes) ? corpo.posicoes : []).map((q) => Number(q?.id)));
    const resto = ativas.filter((a) => !enviadas.has(a.id)).map((a) => ({ id: a.id, x: a.pos_x, y: a.pos_y }));
    const v = validarMapa(Array.isArray(corpo.posicoes) ? { ...corpo, posicoes: [...corpo.posicoes, ...resto] } : corpo, ativas.map((x) => x.id));
    if (v.erro) return erro(v.erro);
    await db.batch([
      db.prepare("INSERT INTO configuracao (chave, valor) VALUES ('salao_grade', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").bind(JSON.stringify({ colunas: v.colunas, linhas: v.linhas })),
      ...v.posicoes.map((q) => db.prepare('UPDATE mesa_salao SET pos_x = ?, pos_y = ? WHERE id = ? AND ativa = 1').bind(q.x, q.y, q.id)),
    ]);
    return json({ ok: true, grade: { colunas: v.colunas, linhas: v.linhas } });
  }

  if (m === 'DELETE' && (k = p.match(/^\/api\/salao\/mesas\/(\d+)$/))) {   // só mesa livre
    if (!cuidaDasMesas) return erro('Só o gerente tira mesas.', 403);
    const mesa = await db.prepare('SELECT nome FROM mesa_salao WHERE id = ? AND ativa = 1').bind(Number(k[1])).first();
    if (!mesa) return erro('Mesa não encontrada.', 404);
    if (await db.prepare("SELECT 1 AS ok FROM pedido WHERE origem = 'balcao' AND status = 'aberta' AND mesa = ?").bind(mesa.nome).first()) return erro('Essa mesa tem conta aberta. Feche a conta antes de tirar a mesa.', 409);
    await db.prepare('UPDATE mesa_salao SET ativa = 0, pos_x = NULL, pos_y = NULL, nome = nome || ? WHERE id = ?').bind(' (removida ' + Date.now() + ')', Number(k[1])).run();
    return json({ ok: true });
  }

  if (m === 'POST' && (k = p.match(/^\/api\/salao\/mesas\/(\d+)\/abrir$/))) {   // abre a conta da mesa (ou devolve a que já está aberta)
    const mesa = await db.prepare('SELECT nome FROM mesa_salao WHERE id = ? AND ativa = 1').bind(Number(k[1])).first();
    if (!mesa) return erro('Mesa não encontrada.', 404);
    const aberta = await db.prepare("SELECT id FROM pedido WHERE origem = 'balcao' AND status = 'aberta' AND mesa = ? ORDER BY criado_em LIMIT 1").bind(mesa.nome).first();
    if (aberta) return json({ comanda_id: aberta.id, ja_aberta: true });
    const r = await novaComanda(db, { mesa: mesa.nome }, eu.nome);
    const j = await r.json();
    if (!j.comanda) return erro('Não consegui abrir a conta. Tente de novo.', 500);
    await db.prepare('UPDATE pedido SET garcom = ? WHERE id = ?').bind(eu.nome, j.comanda.id).run();
    return json({ comanda_id: j.comanda.id, ja_aberta: false }, 201);
  }

  // ── ações da mesa ocupada ──
  const contaAberta = async (id) => {
    const mesa = await db.prepare('SELECT id, nome FROM mesa_salao WHERE id = ? AND ativa = 1').bind(Number(id)).first();
    if (!mesa) return { erro: erro('Mesa não encontrada.', 404) };
    const c = await db.prepare("SELECT id FROM pedido WHERE origem = 'balcao' AND status = 'aberta' AND mesa = ? ORDER BY criado_em LIMIT 1").bind(mesa.nome).first();
    return { mesa, comandaId: c?.id ?? null };
  };

  if (m === 'GET' && p === '/api/salao/garcons') {   // quem pode ser o garçom da mesa
    const { results } = await db.prepare('SELECT nome FROM usuario WHERE ativo = 1 ORDER BY nome COLLATE NOCASE').all();
    return json({ garcons: results.map((x) => x.nome) });
  }

  if (m === 'POST' && (k = p.match(/^\/api\/salao\/mesas\/(\d+)\/garcom$/))) {
    const a = await contaAberta(k[1]); if (a.erro) return a.erro;
    if (!a.comandaId) return erro('Essa mesa está livre.', 409);
    const nome = nomeLimpo(corpo.nome); if (!nome) return erro('Escolha o garçom.');
    if (!(await db.prepare('SELECT 1 AS ok FROM usuario WHERE ativo = 1 AND nome = ?').bind(nome).first())) return erro('Esse garçom não está cadastrado.', 404);
    await db.prepare('UPDATE pedido SET garcom = ? WHERE id = ?').bind(nome, a.comandaId).run();
    return json({ ok: true });
  }

  if (m === 'POST' && (k = p.match(/^\/api\/salao\/mesas\/(\d+)\/transferir$/))) {   // muda a conta para uma mesa livre
    const a = await contaAberta(k[1]); if (a.erro) return a.erro;
    if (!a.comandaId) return erro('Essa mesa está livre.', 409);
    const b = await contaAberta(corpo.para_id); if (b.erro) return b.erro;
    if (b.mesa.id === a.mesa.id) return erro('Escolha outra mesa.');
    if (b.comandaId) return erro(`${b.mesa.nome} já tem conta aberta. Use “Juntar contas”.`, 409);
    await db.prepare('UPDATE pedido SET mesa = ? WHERE id = ?').bind(b.mesa.nome, a.comandaId).run();
    return json({ ok: true, comanda_id: a.comandaId });
  }

  if (m === 'POST' && (k = p.match(/^\/api\/salao\/mesas\/(\d+)\/juntar$/))) {   // passa os itens desta mesa para a conta de outra mesa ocupada
    const a = await contaAberta(k[1]); if (a.erro) return a.erro;
    if (!a.comandaId) return erro('Essa mesa está livre.', 409);
    const b = await contaAberta(corpo.com_id); if (b.erro) return b.erro;
    if (b.mesa.id === a.mesa.id) return erro('Escolha outra mesa.');
    if (!b.comandaId) return erro(`${b.mesa.nome} está livre. Use “Trocar de mesa”.`, 409);
    const cob = await db.prepare("SELECT 1 AS ok FROM cobranca WHERE pedido_id = ? AND status <> 'cancelada'").bind(a.comandaId).first();
    if (cob) return erro('Essa conta já tem cobrança. Termine de receber nela antes de juntar.', 409);
    await db.batch([
      db.prepare('UPDATE item_pedido SET pedido_id = ? WHERE pedido_id = ?').bind(b.comandaId, a.comandaId),
      db.prepare("DELETE FROM pedido WHERE id = ? AND status = 'aberta'").bind(a.comandaId),
    ]);
    await recalcular(db, b.comandaId);
    return json({ ok: true, comanda_id: b.comandaId });
  }

  if (m === 'GET' && (k = p.match(/^\/api\/salao\/mesas\/(\d+)\/conta$/))) {   // conta para imprimir e dividir (?pessoas=N)
    const a = await contaAberta(k[1]); if (a.erro) return a.erro;
    if (!a.comandaId) return erro('Essa mesa está livre.', 409);
    const c = await lerComanda(db, a.comandaId);
    const pessoas = Math.max(1, Number(url.searchParams.get('pessoas')) || 1);
    let partes;
    try { partes = dividirConta(c.restante, pessoas); } catch (e) { return erro(e.message); }
    return json({ mesa: a.mesa.nome, comanda_id: c.id, numero: c.numero, garcom: (await db.prepare('SELECT garcom FROM pedido WHERE id = ?').bind(c.id).first())?.garcom ?? c.operador,
      itens: c.itens.map((i) => ({ nome: i.nome, quantidade: i.quantidade, preco: i.preco })),
      total: c.total, pago: c.pago, restante: c.restante, pessoas, partes });
  }
  return null;
}
