// Atividades da casa (lote B): cadastro, lista do dia com ✅ FEITO e horário de chegada da equipe.
import { json, calcularLista } from './api.js';
import { usuarioLogado } from './auth.js';
import { diaDoTurno } from './venda.js';
import { diaDaSemana, partesSp } from './dominio/promocao.js';
import { horarioDeChegada, minutosDoDia, valeNoDia, minutos, duracao } from './dominio/atividades.js';
import { comandosProducao, comandosDesfazer } from './producao_insumo.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const txt = (v, n = 80) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n); return t || null; };
const corpo = async (r) => { try { return (await r.json()) ?? {}; } catch { return null; } };
const proximoDia = (d) => { const [y, m, x] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, x + 1)).toISOString().slice(0, 10); };
const podeCadastrar = (eu) => eu.papel === 'superadmin' || eu.modulos?.includes('atividades');

function ler(c) {
  const nome = txt(c.nome); if (!nome) return { erro: 'Falta o nome da atividade.' };
  const tipo = c.tipo === 'producao' ? 'producao' : 'tarefa';
  const limite = String(c.horario_limite ?? '').trim();
  if (limite && !/^([01]\d|2[0-3]):[0-5]\d$/.test(limite)) return { erro: 'Horário limite no formato HH:MM (ex.: 18:00), ou deixe em branco.' };   // opcional: '' = sem horário limite
  const prio = Number(c.prioridade ?? 5); if (!Number.isInteger(prio) || prio < 1 || prio > 9) return { erro: 'Prioridade de 1 (primeiro) a 9.' };
  let min = null, insumo = null, porUn = null;
  if (tipo === 'tarefa') { min = Number(c.minutos); if (!Number.isInteger(min) || min < 1 || min > 600) return { erro: 'Tempo da tarefa: minutos de 1 a 600.' }; }
  else {
    insumo = Number(c.insumo_id); if (!Number.isInteger(insumo) || insumo < 1) return { erro: 'Escolha o item produzido.' };
    porUn = Number(String(c.minutos_por_unidade ?? '').replace(',', '.')); if (!(porUn > 0 && porUn <= 600)) return { erro: 'Minutos por unidade: de 0,1 a 600.' };
  }
  const dias = Array.isArray(c.dias) ? [...new Set(c.dias.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort().join(',') : null;
  const pessoas = Array.isArray(c.pessoas) ? [...new Set(c.pessoas.map(Number).filter((n) => Number.isInteger(n) && n > 0))] : [];
  const foto = ['nao', 'opcional', 'obrigatoria'].includes(c.foto_modo) ? c.foto_modo : 'nao';
  return { d: { nome, tipo, minutos: min, insumo_id: insumo, minutos_por_unidade: porUn, horario_limite: limite, prioridade: prio, dias: dias || null, ativo: c.ativo === false ? 0 : 1, opcional: c.opcional ? 1 : 0, foto_modo: foto, pessoas } };
}

async function equipe(db, todos = false) {
  const { results } = await db.prepare(`SELECT id, nome, ativo FROM equipe_pessoa ${todos ? '' : 'WHERE ativo = 1'} ORDER BY nome COLLATE NOCASE`).all();
  return results;
}

async function carregar(db, todas = false) {
  const [{ results: ats }, { results: ap }] = await Promise.all([
    db.prepare(`SELECT a.*, i.nome AS insumo, i.embalagem FROM atividade a LEFT JOIN insumo i ON i.id = a.insumo_id ${todas ? '' : 'WHERE a.ativo = 1'} ORDER BY a.prioridade, a.horario_limite, a.nome`).all(),
    db.prepare('SELECT atividade_id, pessoa_id FROM atividade_pessoa').all()]);
  const por = new Map(); for (const r of ap) { if (!por.has(r.atividade_id)) por.set(r.atividade_id, []); por.get(r.atividade_id).push(r.pessoa_id); }
  return ats.map((a) => ({ ...a, pessoas: por.get(a.id) ?? [] }));
}

/** Quantidade sugerida de cada produção: a mesma da lista de produção (o que falta agora no estoque). */
async function sugestoes(db) {
  try { const l = await calcularLista(db, 'estoque'); return new Map(l.producao.map((p) => [p.insumo_id, p.quantidade])); } catch { return new Map(); }
}

/** Atividades do dia com minutos, quantidade sugerida, quem pode e o FEITO. */
async function doDia(db, dia) {
  const [ats, eq, sug, { results: feitas }] = await Promise.all([carregar(db), equipe(db), sugestoes(db),
    db.prepare('SELECT f.id, f.atividade_id, f.dia, f.quantidade, f.feito_por, f.marcado_por, f.feito_em, f.foto_b64 IS NOT NULL AS tem_foto, p.nome AS feito_por_nome FROM atividade_feita f LEFT JOIN equipe_pessoa p ON p.id = f.feito_por WHERE f.dia = ?').bind(dia).all()]);
  const nomes = new Map(eq.map((p) => [p.id, p.nome])), feitaDe = new Map(feitas.map((f) => [f.atividade_id, f]));
  const ds = diaDaSemana(dia), agora = partesSp();
  const lista = ats.filter((a) => valeNoDia(a, ds)).map((a) => {
    const qtd = a.tipo === 'producao' ? (sug.get(a.insumo_id) ?? 0) : null, f = feitaDe.get(a.id) ?? null;
    const atrasada = !a.opcional && !f && agora.data === dia && agora.min > (minutos(a.horario_limite) ?? 1440);
    return { id: a.id, nome: a.nome, tipo: a.tipo, insumo_id: a.insumo_id, insumo: a.insumo, embalagem: a.embalagem, horario_limite: a.horario_limite, prioridade: a.prioridade, opcional: !!a.opcional, foto_modo: a.foto_modo ?? 'nao',
      quantidade_sugerida: qtd, minutos_dia: minutosDoDia(a, qtd), pessoas: a.pessoas.filter((id) => nomes.has(id)).map((id) => ({ id, nome: nomes.get(id) })),
      feita: f ? { tem_foto: !!f.tem_foto, quantidade: f.quantidade, feito_por: f.feito_por_nome, marcado_por: f.marcado_por, feito_em: f.feito_em } : null, atrasada };
  });
  return { dia, atividades: lista, equipe: eq };
}

/** Horário de chegada de cada pessoa para o dia (normalmente amanhã). */
export async function chegada(db, dia) {
  const d = await doDia(db, dia);
  const plano = horarioDeChegada(d.atividades.filter((a) => !a.opcional).map((a) => ({ id: a.id, nome: a.nome, minutos: a.minutos_dia, limite: a.horario_limite, prioridade: a.prioridade, pessoas: a.pessoas.map((p) => p.id) })), d.equipe);
  const texto = plano.pessoas.length ? `${plano.pessoas.map((p) => `${p.nome} ${p.chegada}`).join(', ')} (${duracao(plano.total_min)} de pré-produção)` : 'Nenhuma atividade cadastrada para esse dia.';
  return { dia, ...plano, texto };
}

async function marcarFeito(db, eu, id, c) {
  const a = await db.prepare('SELECT id, tipo, insumo_id, foto_modo FROM atividade WHERE id = ?').bind(id).first(); if (!a) return erro('Atividade não encontrada.', 404);
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(c.dia ?? '') ? c.dia : diaDoTurno();
  const quem = c.feito_por ? await db.prepare('SELECT id FROM equipe_pessoa WHERE id = ?').bind(Number(c.feito_por)).first() : null;
  if (c.feito_por && !quem) return erro('Pessoa não encontrada.', 404);
  let q = null;
  if (a.tipo === 'producao') { q = Number(String(c.quantidade ?? '').replace(',', '.')); if (!(q > 0 && q < 10000)) return erro('Quanto foi produzido? Digite a quantidade.'); }
  let foto = null;
  if (c.foto) {   // JPEG em base64 (a tela reduz para ~800 px); aceita com ou sem o prefixo data:
    foto = String(c.foto).replace(/^data:image\/jpeg;base64,/, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(foto) || foto.length > 400000) return erro('Foto inválida ou grande demais. Tire de novo.');
  }
  if (a.foto_modo === 'obrigatoria' && !foto) return erro('Esta tarefa só termina com foto. Tire a foto e tente de novo.');
  const r = await db.prepare('INSERT OR IGNORE INTO atividade_feita (atividade_id, dia, quantidade, feito_por, marcado_por, foto_b64) VALUES (?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(id, dia, q, quem?.id ?? null, eu.nome ?? null, foto).first();
  if (!r) return erro('Essa atividade já foi marcada como feita hoje.', 409);   // FEITO de novo não duplica o estoque
  if (a.tipo === 'producao' && a.insumo_id) { const ops = await comandosProducao(db, a.insumo_id, q, `atividade-${r.id}`, eu.nome); if (ops.length) await db.batch(ops); }
  return json({ ok: true, ...(await doDia(db, dia)) });
}

async function desfazer(db, eu, id, c) {
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(c.dia ?? '') ? c.dia : diaDoTurno();
  const f = await db.prepare('SELECT id FROM atividade_feita WHERE atividade_id = ? AND dia = ?').bind(id, dia).first();
  if (!f) return erro('Essa atividade não está marcada como feita.', 409);
  const ops = await comandosDesfazer(db, `atividade-${f.id}`, eu.nome);
  await db.batch([...ops, db.prepare('DELETE FROM atividade_feita WHERE id = ?').bind(f.id)]);
  return json({ ok: true, ...(await doDia(db, dia)) });
}

async function salvar(db, id, c) {
  const r = ler(c); if (r.erro) return erro(r.erro); const d = r.d;
  if (d.insumo_id && !(await db.prepare('SELECT 1 AS x FROM insumo WHERE id = ?').bind(d.insumo_id).first())) return erro('Item produzido não encontrado.', 404);
  let aid = id;
  if (id) await db.prepare('UPDATE atividade SET nome = ?, tipo = ?, minutos = ?, insumo_id = ?, minutos_por_unidade = ?, horario_limite = ?, prioridade = ?, dias = ?, ativo = ?, opcional = ?, foto_modo = ? WHERE id = ?')
    .bind(d.nome, d.tipo, d.minutos, d.insumo_id, d.minutos_por_unidade, d.horario_limite, d.prioridade, d.dias, d.ativo, d.opcional, d.foto_modo, id).run();
  else aid = (await db.prepare('INSERT INTO atividade (nome, tipo, minutos, insumo_id, minutos_por_unidade, horario_limite, prioridade, dias, ativo, opcional, foto_modo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(d.nome, d.tipo, d.minutos, d.insumo_id, d.minutos_por_unidade, d.horario_limite, d.prioridade, d.dias, d.ativo, d.opcional, d.foto_modo).first()).id;
  await db.batch([db.prepare('DELETE FROM atividade_pessoa WHERE atividade_id = ?').bind(aid),
    ...d.pessoas.map((p) => db.prepare('INSERT OR IGNORE INTO atividade_pessoa (atividade_id, pessoa_id) SELECT ?, id FROM equipe_pessoa WHERE id = ?').bind(aid, p))]);
  return json({ ok: true, id: aid }, id ? 200 : 201);
}

/** Comida da equipe (lote C3): baixa o estoque pela ficha do prato, sem faturamento; o custo entra como consumo interno. */
async function comidaEquipe(db, eu, m, request) {
  if (m === 'GET') {
    const { results } = await db.prepare(`SELECT p.id, p.nome, p.interno FROM produto p WHERE p.ativo = 1 AND EXISTS (SELECT 1 FROM ficha_tecnica ft WHERE ft.produto_id = p.id)
      ORDER BY p.interno DESC, p.nome`).all();
    return json({ pratos: results.map((r) => ({ ...r, interno: !!r.interno })) });
  }
  if (m !== 'POST') return erro('Método não aceito.', 405);
  const c = await corpo(request); if (!c) return erro('Corpo da requisição não é JSON');
  const q = Number(c.quantidade ?? 1); if (!Number.isInteger(q) || q < 1 || q > 50) return erro('Quantidade de 1 a 50.');
  const p = await db.prepare('SELECT id, nome FROM produto WHERE id = ? AND ativo = 1').bind(Number(c.produto_id)).first(); if (!p) return erro('Prato não encontrado.', 404);
  const { results: ficha } = await db.prepare(`SELECT ft.insumo_id, ft.quantidade * ? / i.conteudo AS q, COALESCE(i.preco_unidade, i.preco_referencia, 0) AS preco
    FROM ficha_tecnica ft JOIN insumo i ON i.id = ft.insumo_id WHERE ft.produto_id = ?`).bind(q, p.id).all();
  if (!ficha.length) return erro('Esse prato não tem ficha técnica: não dá para baixar o estoque.', 409);
  const ref = `interno-${Date.now().toString(36)}`, motivo = `comida da equipe: ${q}× ${p.nome}`.slice(0, 120);
  await db.batch(ficha.filter((f) => f.q > 0).map((f) => db.prepare("INSERT INTO movimento_estoque (insumo_id, tipo, quantidade, custo, motivo, referencia, usuario) VALUES (?, 'interno', ?, ?, ?, ?, ?)")
    .bind(f.insumo_id, -f.q, Math.round(f.q * f.preco * 100) / 100, motivo, ref, eu.nome ?? null)));
  return json({ ok: true, custo: Math.round(ficha.reduce((s, f) => s + f.q * f.preco, 0) * 100) / 100 });
}

export async function rotearAtividades(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname; let k;
  const diaPedido = url.searchParams.get('dia');
  const hoje = diaDoTurno(), dia = diaPedido === 'amanha' ? proximoDia(hoje) : /^\d{4}-\d{2}-\d{2}$/.test(diaPedido ?? '') ? diaPedido : hoje;
  if (m === 'GET' && p === '/api/atividades') return json(await doDia(db, dia));
  if (m === 'GET' && p === '/api/atividades/chegada') return json(await chegada(db, diaPedido ? dia : proximoDia(hoje)));
  if (m === 'POST' && (k = p.match(/^\/api\/atividades\/(\d+)\/(feito|desfazer)$/))) {
    const c = await corpo(request); if (!c) return erro('Corpo da requisição não é JSON');
    return k[2] === 'feito' ? marcarFeito(db, eu, Number(k[1]), c) : desfazer(db, eu, Number(k[1]), c);
  }
  if (m === 'GET' && (k = p.match(/^\/api\/atividades\/(\d+)\/foto$/))) {   // foto do FEITO do dia
    const f = await db.prepare('SELECT foto_b64 FROM atividade_feita WHERE atividade_id = ? AND dia = ?').bind(Number(k[1]), dia).first();
    if (!f?.foto_b64) return erro('Sem foto.', 404);
    const bin = Uint8Array.from(atob(f.foto_b64), (ch) => ch.charCodeAt(0));
    return new Response(bin, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=300' } });
  }
  if (p === '/api/atividades/comida') return comidaEquipe(db, eu, m, request);
  // cadastro: só quem tem o módulo Atividades (o Dono sempre)
  if (!podeCadastrar(eu)) return erro('Seu login não pode mudar o cadastro de atividades. Peça ao dono.', 403);
  if (m === 'GET' && p === '/api/atividades/cadastro') {
    const { results: ins } = await db.prepare('SELECT id, nome, embalagem FROM insumo WHERE ativo = 1 ORDER BY producao_propria DESC, nome').all();
    return json({ atividades: await carregar(db, true), equipe: await equipe(db, true), insumos: ins });
  }
  if (m === 'POST' && p === '/api/atividades') { const c = await corpo(request); return c ? salvar(db, null, c) : erro('Corpo da requisição não é JSON'); }
  if ((k = p.match(/^\/api\/atividades\/(\d+)$/))) {
    const id = Number(k[1]); if (!(await db.prepare('SELECT 1 AS x FROM atividade WHERE id = ?').bind(id).first())) return erro('Atividade não encontrada.', 404);
    if (m === 'PUT') { const c = await corpo(request); return c ? salvar(db, id, c) : erro('Corpo da requisição não é JSON'); }
    if (m === 'DELETE') { await db.prepare('UPDATE atividade SET ativo = 0 WHERE id = ?').bind(id).run(); return json({ ok: true }); }
  }
  if (m === 'POST' && p === '/api/equipe') {
    const c = await corpo(request); const nome = txt(c?.nome, 40); if (!nome) return erro('Falta o nome.');
    const r = await db.prepare('INSERT INTO equipe_pessoa (nome) VALUES (?) RETURNING id').bind(nome).first(); return json({ ok: true, id: r.id }, 201);
  }
  if ((k = p.match(/^\/api\/equipe\/(\d+)$/)) && m === 'PUT') {
    const c = await corpo(request); const nome = txt(c?.nome, 40); if (!nome) return erro('Falta o nome.');
    await db.prepare('UPDATE equipe_pessoa SET nome = ?, ativo = ? WHERE id = ?').bind(nome, c.ativo === false ? 0 : 1, Number(k[1])).run(); return json({ ok: true });
  }
  return null;
}
