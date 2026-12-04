// Previsão de compras: feriados e dias de chuva (ajuste em % de 25 em 25) que mudam o recomendado.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { partesSp } from './dominio/promocao.js';
import { fatoresDaSemana, percentualValido } from './dominio/previsao.js';
import { proximosFeriados } from './dominio/feriados.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const TIPOS = ['feriado', 'chuva', 'outro'];

/** Multiplicadores [terça … domingo] com os ajustes de hoje em diante; sem tabela ou sem ajuste = tudo 1 (nada muda). */
export async function carregarFatores(db) {
  try {
    const hoje = partesSp().data;
    const { results } = await db.prepare('SELECT data, percentual FROM previsao_ajuste WHERE data >= ?').bind(hoje).all();
    return results.length ? fatoresDaSemana(results, hoje) : null;
  } catch { return null; }
}

export async function rotearPrevisao(request, env, url) {
  if (!(await usuarioLogado(request, env))) return erro('Entre com seu nome e senha', 401);
  const db = env.DB, m = request.method, p = url.pathname; let k;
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
    const hoje = partesSp().data, lista = proximosFeriados(hoje, 10);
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
