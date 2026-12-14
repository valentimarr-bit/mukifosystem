// Funcionários: cadastro (mesma equipe das Atividades), escala de folgas com horários e intervalo, férias e avisos da CLT.
// Rotas: /api/funcionarios, /api/escala, /api/ferias. Módulo "funcionarios" (src/dominio/modulos.js).
// Quando uma mudança cria um aviso de "fere a lei", a API não salva e devolve 409 com os avisos;
// a tela pergunta e reenvia com confirmar (salva mesmo assim) ou com ignorar_clt (desconsidera a CLT naquele dia/férias).
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { feriadoDe } from './dominio/feriados.js';
import { verificarEscala, errosNovos, minutos, somarDias, segundaDa, diasEntre, regrasNaData, MARCOS } from './dominio/clt.js';

const erro = (m, s = 400, extra = {}) => json({ erro: m, ...extra }, s);
const txt = (v, n = 60) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n); return t || null; };
const corpo = async (r) => { try { return (await r.json()) ?? {}; } catch { return null; } };
const ehData = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(s + 'T12:00:00Z'));
const hojeSp = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
const TIPOS = ['trabalho', 'folga', 'falta', 'atestado'];
const OLHAR_ANTES = 28;
/** Feriado que conta para a lei (nacional ou de Porto Alegre/RS). Ponto facultativo (Carnaval, Corpus Christi, vésperas) não conta. */
const feriadoLegal = (iso) => { const f = feriadoDe(iso); return f && f.tipo !== 'facultativo' ? f : null; };   // dias antes do período lidos para conferir dias seguidos, domingos e descanso entre jornadas

async function ignorarTudo(db) {
  const r = await db.prepare("SELECT valor FROM configuracao WHERE chave = 'escala_ignorar_clt'").first();
  return r?.valor === 'sim';
}

async function pessoas(db, todos = false) {
  const { results } = await db.prepare(`SELECT id, nome, ativo, funcao, contrato, admissao, domingo_quinzenal, entrada_padrao, saida_padrao, intervalo_padrao
    FROM equipe_pessoa ${todos ? '' : 'WHERE ativo = 1'} ORDER BY ativo DESC, nome COLLATE NOCASE`).all();
  return results.map((p) => ({ ...p, contrato: p.contrato === 'extra' ? 'extra' : 'clt', domingo_quinzenal: !!p.domingo_quinzenal, ativo: !!p.ativo }));
}

/** Tudo de um período: pessoas, dias (com folga para trás), férias que cruzam e os avisos. */
async function carregar(db, de, ate, apenasId = null) {
  const desde = somarDias(de, -OLHAR_ANTES);
  const [lista, { results: dias }, { results: ferias }, tudo] = await Promise.all([
    pessoas(db),
    db.prepare('SELECT pessoa_id AS funcionario_id, dia, tipo, entrada, saida, intervalo_min, ignorar_clt, obs FROM escala_dia WHERE dia BETWEEN ? AND ? ORDER BY dia').bind(desde, ate).all(),
    db.prepare('SELECT id, pessoa_id AS funcionario_id, inicio, fim, ignorar_clt, obs FROM ferias ORDER BY inicio').all(),
    ignorarTudo(db),
  ]);
  const funcionarios = apenasId ? lista.filter((f) => f.id === apenasId) : lista;
  const avisos = verificarEscala({ funcionarios, dias, ferias, de, ate, hoje: hojeSp(), feriado: feriadoLegal, ignorarTudo: tudo });
  return { lista, dias, ferias, avisos, ignorarTudo: tudo };
}

function periodo(url) {
  const de = ehData(url.searchParams.get('de')) ? url.searchParams.get('de') : segundaDa(hojeSp());
  let ate = ehData(url.searchParams.get('ate')) ? url.searchParams.get('ate') : somarDias(de, 6);
  if (ate < de) ate = de;
  if (diasEntre(de, ate) > 62) return { erro: 'Escolha no máximo 2 meses.' };
  return { de, ate };
}

/** Período que a mudança pode afetar (a semana inteira e as 3 semanas seguintes, por causa dos domingos e dias seguidos). */
function janela(dia) {
  const de = segundaDa(dia);
  return { de, ate: somarDias(de, 27) };
}

function lerPessoa(c) {
  const nome = txt(c.nome, 40); if (!nome) return { erro: 'Falta o nome.' };
  const contrato = c.contrato === 'extra' ? 'extra' : 'clt';
  const admissao = c.admissao ? String(c.admissao) : null;
  if (admissao && !ehData(admissao)) return { erro: 'Data de admissão inválida.' };
  const hora = (h) => (h ? (minutos(h) == null ? undefined : String(h).padStart(5, '0')) : null);
  const ent = hora(c.entrada_padrao), sai = hora(c.saida_padrao);
  if (ent === undefined || sai === undefined) return { erro: 'Horário padrão no formato HH:MM (ex.: 18:00).' };
  const iv = c.intervalo_padrao === '' || c.intervalo_padrao == null ? null : Number(c.intervalo_padrao);
  if (iv != null && !(Number.isInteger(iv) && iv >= 0 && iv <= 300)) return { erro: 'Intervalo padrão em minutos (0 a 300).' };
  return { d: { nome, funcao: txt(c.funcao, 40), contrato, admissao, domingo_quinzenal: c.domingo_quinzenal ? 1 : 0, entrada_padrao: ent, saida_padrao: sai, intervalo_padrao: iv, ativo: c.ativo === false ? 0 : 1 } };
}

function lerDia(c) {
  const id = Number(c.funcionario_id); if (!Number.isInteger(id) || id < 1) return { erro: 'Escolha a pessoa.' };
  if (!ehData(c.dia)) return { erro: 'Dia inválido.' };
  if (c.tipo === 'limpar') return { d: { id, dia: c.dia, limpar: true } };
  const tipo = TIPOS.includes(c.tipo) ? c.tipo : 'trabalho';
  let entrada = null, saida = null, intervalo = 0;
  if (tipo === 'trabalho') {
    if (minutos(c.entrada) == null || minutos(c.saida) == null) return { erro: 'Chegada e saída no formato HH:MM (ex.: 18:00 e 02:00).' };
    if (minutos(c.entrada) === minutos(c.saida)) return { erro: 'A chegada e a saída estão no mesmo horário.' };
    entrada = String(c.entrada).padStart(5, '0'); saida = String(c.saida).padStart(5, '0');
    intervalo = Number(c.intervalo_min ?? 0);
    if (!(Number.isInteger(intervalo) && intervalo >= 0 && intervalo <= 300)) return { erro: 'Intervalo em minutos (0 a 300).' };
  }
  return { d: { id, dia: c.dia, tipo, entrada, saida, intervalo, ignorar_clt: c.ignorar_clt ? 1 : 0, obs: txt(c.obs, 120) } };
}

/** Aplica a mudança, confere e, se criou "fere a lei" sem confirmação, desfaz e devolve 409. */
async function comConferencia(db, pessoaId, faixa, confirmar, aplicar, desfazer) {
  const antes = (await carregar(db, faixa.de, faixa.ate, pessoaId)).avisos;
  await aplicar();
  const depois = (await carregar(db, faixa.de, faixa.ate, pessoaId)).avisos;
  const novos = errosNovos(antes, depois);
  if (novos.length && !confirmar) {
    await desfazer();
    return erro('Essa mudança fere a CLT.', 409, { fere_clt: true, avisos: novos });
  }
  return json({ ok: true, avisos_novos: novos, atencao: depois.filter((a) => a.nivel === 'atencao' && !a.ignorado && !antes.some((x) => x.regra === a.regra && x.dia === a.dia)) });
}

async function salvarDia(db, eu, d, confirmar) {
  const existe = await db.prepare('SELECT id, contrato FROM equipe_pessoa WHERE id = ?').bind(d.id).first();
  if (!existe) return erro('Pessoa não encontrada.', 404);
  const velho = await db.prepare('SELECT * FROM escala_dia WHERE pessoa_id = ? AND dia = ?').bind(d.id, d.dia).first();
  const gravar = (x) => db.prepare(`INSERT INTO escala_dia (pessoa_id, dia, tipo, entrada, saida, intervalo_min, ignorar_clt, obs, alterado_por, alterado_em)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT (pessoa_id, dia) DO UPDATE SET tipo = excluded.tipo, entrada = excluded.entrada, saida = excluded.saida, intervalo_min = excluded.intervalo_min,
        ignorar_clt = excluded.ignorar_clt, obs = excluded.obs, alterado_por = excluded.alterado_por, alterado_em = excluded.alterado_em`)
    .bind(d.id, d.dia, x.tipo, x.entrada, x.saida, x.intervalo ?? x.intervalo_min ?? 0, x.ignorar_clt ?? 0, x.obs ?? null, x.alterado_por ?? eu.nome ?? null).run();
  const apagar = () => db.prepare('DELETE FROM escala_dia WHERE pessoa_id = ? AND dia = ?').bind(d.id, d.dia).run();
  const aplicar = () => (d.limpar ? apagar() : gravar(d));
  const desfazer = () => (velho ? gravar(velho) : apagar());
  if (d.limpar) { await aplicar(); return json({ ok: true, avisos_novos: [], atencao: [] }); }
  return comConferencia(db, d.id, janela(d.dia), confirmar, aplicar, desfazer);
}

async function salvarFerias(db, eu, c, id = null) {
  const pid = Number(c.funcionario_id);
  if (!(await db.prepare('SELECT 1 AS x FROM equipe_pessoa WHERE id = ?').bind(pid).first())) return erro('Escolha a pessoa.');
  if (!ehData(c.inicio) || !ehData(c.fim)) return erro('Escolha o primeiro e o último dia das férias.');
  if (c.fim < c.inicio) return erro('O último dia vem antes do primeiro.');
  if (diasEntre(c.inicio, c.fim) + 1 > 60) return erro('Férias de no máximo 60 dias num lançamento.');
  const ign = c.ignorar_clt ? 1 : 0, obs = txt(c.obs, 120);
  const choque = await db.prepare('SELECT 1 AS x FROM ferias WHERE pessoa_id = ? AND id <> ? AND inicio <= ? AND fim >= ?').bind(pid, id ?? 0, c.fim, c.inicio).first();
  if (choque) return erro('Já tem férias marcadas nesses dias para essa pessoa.');
  const velho = id ? await db.prepare('SELECT * FROM ferias WHERE id = ?').bind(id).first() : null;
  if (id && !velho) return erro('Férias não encontradas.', 404);
  let novoId = id;
  const aplicar = async () => {
    if (id) await db.prepare('UPDATE ferias SET pessoa_id = ?, inicio = ?, fim = ?, ignorar_clt = ?, obs = ? WHERE id = ?').bind(pid, c.inicio, c.fim, ign, obs, id).run();
    else novoId = (await db.prepare('INSERT INTO ferias (pessoa_id, inicio, fim, ignorar_clt, obs, criado_por) VALUES (?, ?, ?, ?, ?, ?) RETURNING id').bind(pid, c.inicio, c.fim, ign, obs, eu.nome ?? null).first()).id;
  };
  const desfazer = async () => {
    if (velho) await db.prepare('UPDATE ferias SET pessoa_id = ?, inicio = ?, fim = ?, ignorar_clt = ?, obs = ? WHERE id = ?').bind(velho.pessoa_id, velho.inicio, velho.fim, velho.ignorar_clt, velho.obs, id).run();
    else await db.prepare('DELETE FROM ferias WHERE id = ?').bind(novoId).run();
  };
  const faixa = { de: segundaDa(c.inicio), ate: somarDias(c.fim, 7) };
  const r = await comConferencia(db, pid, faixa, !!c.confirmar, aplicar, desfazer);
  if (r.status === 200) { const j = await r.json(); return json({ ...j, id: novoId }, id ? 200 : 201); }
  return r;
}

/** Copia a semana (segunda `de`) para a semana que começa em `para`. Não mexe em quem já tem dia marcado na semana de destino, a não ser com substituir. */
async function copiarSemana(db, eu, c) {
  if (!ehData(c.de) || !ehData(c.para)) return erro('Escolha as semanas.');
  const de = segundaDa(c.de), para = segundaDa(c.para);
  if (de === para) return erro('Escolha uma semana diferente.');
  const { results } = await db.prepare('SELECT * FROM escala_dia WHERE dia BETWEEN ? AND ?').bind(de, somarDias(de, 6)).all();
  if (!results.length) return erro('A semana de origem está vazia.');
  const desloc = diasEntre(de, para), cmds = [];
  if (c.substituir) cmds.push(db.prepare('DELETE FROM escala_dia WHERE dia BETWEEN ? AND ?').bind(para, somarDias(para, 6)));
  for (const r of results) {
    cmds.push(db.prepare(`INSERT ${c.substituir ? 'OR REPLACE' : 'OR IGNORE'} INTO escala_dia (pessoa_id, dia, tipo, entrada, saida, intervalo_min, ignorar_clt, obs, alterado_por)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(r.pessoa_id, somarDias(r.dia, desloc), r.tipo, r.entrada, r.saida, r.intervalo_min, r.ignorar_clt, r.obs, eu.nome ?? null));
  }
  await db.batch(cmds);
  const v = await carregar(db, para, somarDias(para, 6));
  return json({ ok: true, copiados: results.length, avisos: v.avisos.filter((a) => a.nivel === 'erro' && !a.ignorado) });
}

export async function rotearFuncionarios(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname; let k;

  if (m === 'GET' && p === '/api/escala') {
    const per = periodo(url); if (per.erro) return erro(per.erro);
    const v = await carregar(db, per.de, per.ate);
    return json({ de: per.de, ate: per.ate, hoje: hojeSp(), funcionarios: v.lista, dias: v.dias.filter((d) => d.dia >= per.de && d.dia <= per.ate),
      ferias: v.ferias.filter((x) => x.fim >= somarDias(per.de, -60) && x.inicio <= somarDias(per.ate, 400)), avisos: v.avisos, ignorar_clt: v.ignorarTudo,
      regras: { ...regrasNaData(per.ate), marcos: MARCOS }, feriados: listaFeriados(per.de, per.ate) });
  }
  if (m === 'POST' && p === '/api/escala/dia') {
    const c = await corpo(request); if (!c) return erro('Corpo da requisição não é JSON');
    const r = lerDia(c); if (r.erro) return erro(r.erro);
    return salvarDia(db, eu, r.d, !!c.confirmar);
  }
  if (m === 'POST' && p === '/api/escala/copiar') { const c = await corpo(request); return c ? copiarSemana(db, eu, c) : erro('Corpo da requisição não é JSON'); }
  if (m === 'POST' && p === '/api/escala/clt') {   // liga/desliga as regras da CLT na tela inteira
    const c = await corpo(request); if (!c) return erro('Corpo da requisição não é JSON');
    await db.prepare("INSERT INTO configuracao (chave, valor) VALUES ('escala_ignorar_clt', ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor").bind(c.ignorar ? 'sim' : 'nao').run();
    return json({ ok: true, ignorar_clt: !!c.ignorar });
  }

  if (m === 'GET' && p === '/api/funcionarios') return json({ funcionarios: await pessoas(db, true) });
  if (m === 'POST' && p === '/api/funcionarios') {
    const c = await corpo(request); if (!c) return erro('Corpo da requisição não é JSON');
    const r = lerPessoa(c); if (r.erro) return erro(r.erro); const d = r.d;
    const novo = await db.prepare(`INSERT INTO equipe_pessoa (nome, funcao, contrato, admissao, domingo_quinzenal, entrada_padrao, saida_padrao, intervalo_padrao, ativo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`).bind(d.nome, d.funcao, d.contrato, d.admissao, d.domingo_quinzenal, d.entrada_padrao, d.saida_padrao, d.intervalo_padrao, d.ativo).first();
    return json({ ok: true, id: novo.id }, 201);
  }
  if ((k = p.match(/^\/api\/funcionarios\/(\d+)$/)) && m === 'PUT') {
    const id = Number(k[1]);
    if (!(await db.prepare('SELECT 1 AS x FROM equipe_pessoa WHERE id = ?').bind(id).first())) return erro('Pessoa não encontrada.', 404);
    const c = await corpo(request); if (!c) return erro('Corpo da requisição não é JSON');
    const r = lerPessoa(c); if (r.erro) return erro(r.erro); const d = r.d;
    await db.prepare(`UPDATE equipe_pessoa SET nome = ?, funcao = ?, contrato = ?, admissao = ?, domingo_quinzenal = ?, entrada_padrao = ?, saida_padrao = ?, intervalo_padrao = ?, ativo = ? WHERE id = ?`)
      .bind(d.nome, d.funcao, d.contrato, d.admissao, d.domingo_quinzenal, d.entrada_padrao, d.saida_padrao, d.intervalo_padrao, d.ativo, id).run();
    return json({ ok: true });
  }

  if (m === 'GET' && p === '/api/ferias') {   // todas as férias de 1 ano para trás até 1 ano e meio para frente, com os avisos
    const hoje = hojeSp(), de = somarDias(hoje, -365), ate = somarDias(hoje, 550);
    const v = await carregar(db, de, ate);
    return json({ hoje, funcionarios: v.lista, ferias: v.ferias.filter((x) => x.fim >= de), ignorar_clt: v.ignorarTudo,
      avisos: v.avisos.filter((a) => a.regra.startsWith('ferias')) });
  }
  if (m === 'POST' && p === '/api/ferias') { const c = await corpo(request); return c ? salvarFerias(db, eu, c) : erro('Corpo da requisição não é JSON'); }
  if ((k = p.match(/^\/api\/ferias\/(\d+)$/))) {
    const id = Number(k[1]);
    if (m === 'PUT') { const c = await corpo(request); return c ? salvarFerias(db, eu, c, id) : erro('Corpo da requisição não é JSON'); }
    if (m === 'DELETE') { await db.prepare('DELETE FROM ferias WHERE id = ?').bind(id).run(); return json({ ok: true }); }
  }
  return null;
}

function listaFeriados(de, ate) {
  const out = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) { const f = feriadoDe(d); if (f) out.push({ data: d, nome: f.nome, tipo: f.tipo }); }
  return out;
}
