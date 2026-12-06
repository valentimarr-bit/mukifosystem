// Previsão de compras: feriados e dias de chuva (ajuste em % de 25 em 25) que mudam o recomendado.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { partesSp } from './dominio/promocao.js';
import { fatoresDaSemana, percentualValido } from './dominio/previsao.js';
import { proximosFeriados } from './dominio/feriados.js';
import { lerCalendario, nomesDeFeriados, validarJogo, avisosDeCompra, ajustesAutomaticos, PERCENTUAIS_PADRAO, pctOk } from './dominio/calendario.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const TIPOS = ['feriado', 'chuva', 'outro'];

/** Multiplicadores [terça … domingo] com os ajustes de hoje em diante; sem tabela ou sem ajuste = tudo 1 (nada muda). */
export async function carregarFatores(db) {
  try {
    const hoje = partesSp().data;
    const { results } = await db.prepare('SELECT data, tipo, percentual FROM previsao_ajuste WHERE data >= ?').bind(hoje).all();
    // feriado, véspera de feriado e jogo aumentam a compra sozinhos, com o percentual que o gestor configurou
    const { cfg, jogos } = await carregarCalendario(db, hoje, somaDias(hoje, 8));
    const auto = ajustesAutomaticos(hoje, cfg, jogos, new Set(results.filter((r) => r.tipo === 'feriado').map((r) => r.data)));
    const todos = [...results, ...auto];
    return todos.length ? fatoresDaSemana(todos, hoje) : null;
  } catch { return null; }
}

const somaDias = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

/** Configuração do calendário e os jogos entre `de` e `ate` (AAAA-MM-DD). Sem tabela (banco antigo) = só o padrão, sem jogos. */
export async function carregarCalendario(db, de, ate) {
  let cfg = lerCalendario(null), jogos = [];
  try { cfg = lerCalendario((await db.prepare("SELECT valor FROM configuracao WHERE chave = 'calendario'").first())?.valor); } catch { /* padrão */ }
  try { jogos = (await db.prepare('SELECT id, data, hora, time, adversario, em_casa FROM jogo_time WHERE data BETWEEN ? AND ? ORDER BY data, hora').bind(de, ate).all()).results; } catch { jogos = []; }
  return { cfg, jogos };
}

export async function rotearPrevisao(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname; let k;
  const gestor = ['superadmin', 'gerente'].includes(eu.papel);
  const lerCorpo = async () => { try { return await request.json(); } catch { return null; } };

  if (p === '/api/previsao/calendario' && m === 'GET') {   // quais feriados contam, se os jogos contam e os jogos cadastrados
    const hoje = partesSp().data, { cfg, jogos } = await carregarCalendario(db, somaDias(hoje, -120), somaDias(hoje, 400));
    return json({ feriados_desligados: cfg.feriados_desligados, jogos_ligados: cfg.jogos, percentuais: cfg.percentuais, feriados: nomesDeFeriados().map((f) => ({ ...f, vale: !cfg.feriados_desligados.includes(f.nome) })), jogos, pode_mudar: gestor });
  }
  if (p === '/api/previsao/calendario' && m === 'PUT') {
    if (!gestor) return erro('Só o gestor muda o calendário.', 403);
    const c = await lerCorpo(); if (!c) return erro('Corpo da requisição não é JSON');
    const nomes = new Set(nomesDeFeriados().map((f) => f.nome));
    const desl = Array.isArray(c.feriados_desligados) ? [...new Set(c.feriados_desligados.filter((n) => nomes.has(n)))] : [];
    const atual = (await carregarCalendario(db, '0000-00-00', '0000-00-00')).cfg, percentuais = { ...atual.percentuais };
    for (const k of Object.keys(PERCENTUAIS_PADRAO)) if (c.percentuais?.[k] != null) {
      const n = Number(c.percentuais[k]); if (!pctOk(n)) return erro('Escolha de 25 em 25: até 100% a menos ou até 200% a mais.'); percentuais[k] = n;
    }
    const valor = JSON.stringify({ feriados_desligados: desl, jogos: c.jogos !== false, percentuais });
    await db.prepare("INSERT INTO configuracao (chave, valor) VALUES ('calendario', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor").bind(valor).run();
    return json({ ok: true, ...lerCalendario(valor) });
  }
  if (p === '/api/previsao/jogos' && m === 'POST') {
    if (!gestor) return erro('Só o gestor cadastra jogos.', 403);
    const v = validarJogo(await lerCorpo(), partesSp().data); if (v.erro) return erro(v.erro);
    const r = await db.prepare('INSERT INTO jogo_time (data, hora, time, adversario, em_casa) VALUES (?, ?, ?, ?, ?) RETURNING id').bind(v.data, v.hora, v.time, v.adversario, v.em_casa).first();
    return json({ ok: true, id: r.id }, 201);
  }
  if (m === 'DELETE' && (k = p.match(/^\/api\/previsao\/jogos\/(\d+)$/))) {
    if (!gestor) return erro('Só o gestor tira jogos.', 403);
    await db.prepare('DELETE FROM jogo_time WHERE id = ?').bind(Number(k[1])).run();
    return json({ ok: true });
  }
  if (p === '/api/previsao/avisos' && m === 'GET') {   // feriado, véspera e jogo nos próximos 7 dias, para a compra
    const hoje = partesSp().data, { cfg, jogos } = await carregarCalendario(db, hoje, somaDias(hoje, 8));
    return json({ avisos: avisosDeCompra(hoje, cfg, jogos, 7) });
  }
  if (p === '/api/previsao/ajustes') {
    if (m === 'GET') {
      const { results } = await db.prepare('SELECT id, data, tipo, percentual, motivo FROM previsao_ajuste WHERE data >= ? ORDER BY data, id').bind(partesSp().data).all();
      return json({ ajustes: results, passo: 25 });
    }
    if (m === 'POST') {
      let c; try { c = await request.json(); } catch { return erro('Corpo da requisição não é JSON'); }
      const data = String(c?.data ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(data))) return erro('Escolha a data.');
      if (data < partesSp().data) return erro('Essa data já passou.');
      const pct = Number(c.percentual); if (!percentualValido(pct)) return erro('Escolha um ajuste em passos de 25% (de −100% a +300%).');
      const tipo = TIPOS.includes(c.tipo) ? c.tipo : 'outro';
      const motivo = String(c.motivo ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || null;
      const r = await db.prepare('INSERT INTO previsao_ajuste (data, tipo, percentual, motivo) VALUES (?, ?, ?, ?) RETURNING id').bind(data, tipo, pct, motivo).first();
      return json({ ok: true, id: r.id }, 201);
    }
  }
  if (p === '/api/previsao/feriados' && m === 'GET') {   // próximos feriados do calendário, marcando os que já têm ajuste anotado
    const hoje = partesSp().data, { cfg } = await carregarCalendario(db, hoje, hoje);
    const lista = proximosFeriados(hoje, 30).filter((f) => !cfg.feriados_desligados.includes(f.nome)).slice(0, 10);   // só os feriados que o gestor marcou como válidos
    const { results } = await db.prepare("SELECT data FROM previsao_ajuste WHERE tipo = 'feriado' AND data >= ?").bind(hoje).all();
    const anotados = new Set(results.map((r) => r.data));
    return json({ feriados: lista.map((f) => ({ ...f, anotado: anotados.has(f.data) })) });
  }
  if (m === 'DELETE' && (k = p.match(/^\/api\/previsao\/ajustes\/(\d+)$/))) {
    await db.prepare('DELETE FROM previsao_ajuste WHERE id = ?').bind(Number(k[1])).run();
    return json({ ok: true });
  }
  return null;
}
