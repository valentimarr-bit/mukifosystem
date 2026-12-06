// Relatórios: o relatório gerencial (atrasos no preparo contra o tempo padrão, quem fez, cancelamentos). Exige login com números.
import { json } from './api.js';
import { usuarioLogado } from './auth.js';
import { diaDoTurno } from './venda.js';
import { resumirAtrasos } from './dominio/atrasos.js';

const erro = (m, s = 400) => json({ erro: m }, s);
const somarDias = (iso, n) => new Date(new Date(iso + 'T12:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
const ms = (t) => (t ? Date.parse(String(t).replace(' ', 'T') + 'Z') : NaN);
export const podeVerRelatorios = (eu) => eu?.papel === 'superadmin' || ['desempenho', 'financeiro'].some((m) => eu?.modulos?.includes(m));

export async function relatorioGerencial(db, de, ate) {
  const cfg = await db.prepare("SELECT valor FROM configuracao WHERE chave = 'tempo_padrao_min'").first();
  const geral = Number(cfg?.valor) > 0 ? Number(cfg.valor) : 5;
  const { results } = await db.prepare(`SELECT ip.nome, pr.tempo_preparo_min AS padrao, p.preparo_em, COALESCE(ip.pronto_em, p.pronto_em) AS fim,
      COALESCE(ip.pronto_por, p.preparo_por) AS quem, p.dia
    FROM item_pedido ip JOIN pedido p ON p.id = ip.pedido_id LEFT JOIN produto pr ON pr.id = ip.produto_id
    WHERE p.dia BETWEEN ? AND ? AND p.status NOT IN ('cancelado', 'aberta', 'aguardando_pagamento') AND ip.pai_id IS NULL
      AND COALESCE(pr.pronta_entrega, 0) = 0 AND p.preparo_em IS NOT NULL AND COALESCE(ip.pronto_em, p.pronto_em) IS NOT NULL`).bind(de, ate).all();
  const semPadrao = new Set();
  const linhas = results.map((r) => {
    if (!(r.padrao > 0)) semPadrao.add(r.nome);
    const ini = ms(r.preparo_em);
    return { nome: r.nome, padrao: r.padrao > 0 ? r.padrao : geral, real: (ms(r.fim) - ini) / 60000, quem: r.quem, dia: r.dia,
      hora: Number.isFinite(ini) ? new Date(ini - 3 * 3600e3).getUTCHours() : null };   // horário de Porto Alegre
  });
  let canc = [];
  try { canc = (await db.prepare('SELECT motivo, COUNT(*) AS qtd, SUM(total) AS valor FROM cancelamento WHERE dia BETWEEN ? AND ? GROUP BY motivo ORDER BY qtd DESC').bind(de, ate).all()).results; } catch { canc = []; }
  return {
    de, ate, tempo_padrao_geral: geral, atrasos: resumirAtrasos(linhas), sem_tempo_padrao: [...semPadrao].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    cancelamentos: { qtd: canc.reduce((s, c) => s + c.qtd, 0), valor: Math.round(canc.reduce((s, c) => s + (c.valor ?? 0), 0) * 100) / 100, por_motivo: canc },
  };
}

export async function rotearRelatorios(request, env, url) {
  const eu = await usuarioLogado(request, env);
  if (!eu) return erro('Entre com seu nome e senha', 401);
  if (request.method !== 'GET' || url.pathname !== '/api/relatorios/gerencial') return null;
  if (!podeVerRelatorios(eu)) return erro('Seu acesso não inclui relatórios.', 403);
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '');
  let ate = ok(url.searchParams.get('ate')) ? url.searchParams.get('ate') : diaDoTurno();
  let de = ok(url.searchParams.get('de')) ? url.searchParams.get('de') : somarDias(ate, -6);
  if (de > ate) [de, ate] = [ate, de];
  if ((new Date(ate) - new Date(de)) / 864e5 > 366) return erro('Escolha no máximo 1 ano.');
  return json(await relatorioGerencial(env.DB, de, ate));
}
