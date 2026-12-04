// Telão do bar: números dos pedidos que estão sendo preparados e os prontos para retirar.
// Público (sem login). Mostra SÓ o número do pedido: nunca nome, celular, itens ou valores.
import { json } from './api.js';
import { diaDoTurno } from './venda.js';

export async function rotearTelao(request, env, url) {
  if (request.method !== 'GET' || url.pathname !== '/api/telao') return null;
  const db = env.DB;
  const dia = diaDoTurno();

  const [prep, pronto] = await Promise.all([
    db.prepare(`SELECT numero FROM pedido
      WHERE dia = ? AND origem IN ('balcao', 'celular')
        AND pago_em IS NOT NULL AND pronto_em IS NULL
        AND ((origem = 'celular' AND status IN ('recebido', 'preparando'))
          OR (origem = 'balcao' AND status = 'entregue'))
      ORDER BY pago_em`).bind(dia).all(),
    db.prepare(`SELECT numero, pronto_em FROM pedido
      WHERE dia = ? AND origem = 'celular'
        AND (status = 'pronto'
          OR (status = 'entregue' AND retirado_em >= datetime('now', '-3 minutes') AND pronto_em IS NOT NULL))
      ORDER BY pronto_em`).bind(dia).all(),
  ]);

  const r = json({
    preparando: (prep?.results ?? []).map((x) => ({ numero: x.numero })),
    pronto: (pronto?.results ?? []).map((x) => ({ numero: x.numero, pronto_em: x.pronto_em })),
  });
  r.headers.set('cache-control', 'no-store');
  return r;
}
