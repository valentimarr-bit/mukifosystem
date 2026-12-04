// Estimativa de espera mostrada na hora de pedir. Usada pelo app do cliente, pela venda e pelos testes.
// 1) Se hoje já saíram pedidos (>= 3), vale a média do dia (pago → pronto, últimos pedidos).
// 2) Senão, usa o tempo padrão de cada produto: o mais demorado + 1 min por drink a mais.
(function (g) {
  const MIN_AMOSTRA = 3;
  /** Fator de correção do dia: real ÷ estimado dos últimos pedidos prontos (entre 0,5 e 2). Sem amostra = 1. */
  function fator(amostras) {
    const ok = (amostras || []).filter((a) => a && a.estimado > 0 && a.real >= 0);
    if (!ok.length) return 1;
    const f = ok.reduce((s, a) => s + a.real, 0) / ok.reduce((s, a) => s + a.estimado, 0);
    return Math.min(2, Math.max(0.5, Math.round(f * 100) / 100));
  }
  /** Trabalho de uma lista de itens em minutos (tempo de cada um × quantidade; vazio = padrão). */
  const trabalho = (itens, padrao) => (itens || []).reduce((s, i) => s + (Number(i.q) || 0) * (Number(i.tempo) > 0 ? Number(i.tempo) : padrao), 0);
  /** Estimativa pela fila: (trabalho à frente + o do pedido) ÷ pessoas preparando × fator do dia. */
  function pelaFila({ frente_min = 0, itens = [], pessoas = 1, fator: f = 1, padrao = 5 } = {}) {
    const total = (Number(frente_min) || 0) + trabalho(itens, padrao);
    return Math.max(1, Math.ceil((total / Math.max(1, Number(pessoas) || 1)) * (Number(f) || 1)));
  }
  function estimar(espera, itens) {   // itens: [{ tempo, q }]; tempo vazio = padrão geral
    const e = espera || {}, padrao = Number(e.padrao_min) > 0 ? Number(e.padrao_min) : 5;
    if (e.fila_min != null && (itens || []).some((i) => i.q > 0)) {   // lote D1: com a fila do dia, a estimativa olha quem está na frente
      const margem = Number(e.margem_min) > 0 ? Number(e.margem_min) : 0;
      return { minutos: pelaFila({ frente_min: e.fila_min, itens, pessoas: e.pessoas, fator: e.fator, padrao }), origem: 'fila', ...(margem ? { margem } : {}) };
    }
    const margem = Number(e.margem_min) > 0 ? Number(e.margem_min) : 0;
    if (e.media_min != null && (e.amostra || 0) >= MIN_AMOSTRA) return { minutos: Math.max(1, Math.round(e.media_min)), origem: 'media_do_dia', ...(margem ? { margem } : {}) };
    const lista = (itens || []).filter((i) => i.q > 0); if (!lista.length) return null;
    const maior = Math.max(...lista.map((i) => (Number(i.tempo) > 0 ? Number(i.tempo) : padrao))), unidades = lista.reduce((s, i) => s + i.q, 0);
    return { minutos: Math.max(1, Math.round(maior + (unidades - 1))), origem: 'padrao_produto', ...(margem ? { margem } : {}) };
  }
  // margem de erro (0/5/10/15 min, escolhida na Produção): o tempo aparece como faixa, ex.: "5 a 15 min"
  const faixa = (r) => (r.margem > 0 ? `${r.minutos} a ${r.minutos + r.margem} min` : `~${r.minutos} min`);
  const texto = (r) => (!r ? '' : r.origem === 'media_do_dia' ? `⏱ Espera média hoje: ${faixa(r)}` : r.origem === 'fila' ? `⏱ Fica pronto em ${faixa(r)}` : `⏱ Tempo estimado: ${faixa(r)}`);
  const api = { estimar, texto, faixa, fator, pelaFila, trabalho, MIN_AMOSTRA };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.Espera = api;
})(typeof window !== 'undefined' ? window : globalThis);
