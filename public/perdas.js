// Gestão › Perdas: registrar o que quebrou/venceu/derramou e ver o que saiu a mais do que a venda explica, com o CMV.
window.Perdas = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const fmt = (n, d = 1) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: d }));
  const dBr = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
  const api = async (url, corpo) => {
    const r = await fetch(url, { method: corpo ? 'POST' : 'GET', body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + Mukifo.token() } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status); return j;
  };
  const MOTIVOS = ['quebrou', 'venceu', 'derramou', 'erro de preparo', 'cortesia', 'outro'];
  let insumos = [], periodo = 6;

  const cartao = (t, v, s = '') => `<div class="dp-card"><div class="mut">${t}</div><div style="font-size:24px;font-weight:700">${v}</div><div class="mut">${s}</div></div>`;
  const barras = (lista, rot, val, fm) => { const m = Math.max(...lista.map(val), 1); return lista.length ? lista.map((x) => `<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span>${rot(x)}</span><b>${fm(val(x))}</b></div><div style="height:6px;border-radius:3px;background:#f5a623;width:${Math.max(2, (val(x) / m) * 100)}%"></div></div>`).join('') : '<p class="mut">Nada neste período.</p>'; };

  function esqueleto() {
    $('#perdas').innerHTML = `
      <div class="forn"><h3 style="margin:0 0 6px">🗑️ Registrar perda</h3>
        <p class="mut">Quebrou, venceu, derramou? Registre aqui: sai do estoque e entra na conta das perdas.</p>
        <div class="bar">
          <input id="pdItem" list="pdItens" placeholder="Item (digite para buscar)" autocomplete="off" style="flex:2;min-width:180px">
          <datalist id="pdItens"></datalist>
          <input id="pdQtd" type="number" inputmode="decimal" min="0" step="0.5" placeholder="Quanto" style="width:100px" aria-label="Quanto se perdeu">
          <select id="pdMotivo" aria-label="Motivo">${MOTIVOS.map((m) => `<option>${m}</option>`).join('')}</select>
          <input id="pdObs" placeholder="Observação (opcional)" style="flex:2;min-width:140px">
          <button class="btn prim" id="pdSalvar">Registrar perda</button>
        </div><div id="pdMsg"></div></div>
      <div class="bar"><select id="pdPeriodo" aria-label="Período"><option value="6" selected>Últimos 7 dias</option><option value="13">Últimos 14 dias</option><option value="29">Últimos 30 dias</option><option value="89">Últimos 90 dias</option></select><span id="pdFaixa" class="mut"></span></div>
      <div id="pdCorpo"><p class="mut">Carregando…</p></div>`;
    $('#pdSalvar').onclick = salvar;
    $('#pdPeriodo').onchange = () => { periodo = Number($('#pdPeriodo').value); relatorio(); };
  }

  async function salvar() {
    const nome = $('#pdItem').value.trim(), i = insumos.find((x) => x.nome.toLowerCase() === nome.toLowerCase());
    const msg = (t, ruim) => { $('#pdMsg').innerHTML = `<p class="${ruim ? 'neg' : 'pos'}">${esc(t)}</p>`; };
    if (!i) return msg('Escolha um item da lista.', true);
    const q = Number($('#pdQtd').value); if (!(q > 0)) return msg('Diga quanto se perdeu.', true);
    $('#pdSalvar').disabled = true;
    try {
      const r = await api('/api/perdas', { insumo_id: i.id, quantidade: q, motivo: $('#pdMotivo').value, obs: $('#pdObs').value });
      msg(`Perda registrada: ${fmt(r.quantidade, 2)} ${i.embalagem ?? ''} de ${r.insumo}${r.custo != null ? ' (' + brl(r.custo) + ')' : ' (item sem preço: o valor não entra na conta)'}.`);
      $('#pdItem').value = ''; $('#pdQtd').value = ''; $('#pdObs').value = '';
      relatorio();
    } catch (e) { msg(e.message, true); } finally { $('#pdSalvar').disabled = false; }
  }

  async function relatorio() {
    const hoje = new Date(Date.now() - 9 * 3600e3).toISOString().slice(0, 10), de = new Date(Date.parse(hoje + 'T12:00:00Z') - periodo * 864e5).toISOString().slice(0, 10);
    let d; try { d = await api(`/api/perdas?de=${de}&ate=${hoje}`); } catch (e) { $('#pdCorpo').innerHTML = `<p class="neg">${esc(e.message)}</p>`; return; }
    $('#pdFaixa').textContent = `${dBr(d.de)} a ${dBr(d.ate)}`;
    const t = d.totais, c = d.cmv, ref = d.referencia_cmv_pct;
    const avisos = [];
    if (c.pct != null && c.pct > ref) avisos.push(`CMV de ${fmt(c.pct)}% está acima da referência de ${ref}%: ingrediente está pesando no preço.`);
    if (t.fora_pct != null && t.fora_pct > 5) avisos.push(`O que saiu além da venda é ${fmt(t.fora_pct)}% do consumo: vale olhar os itens da tabela.`);
    if (c.cobertura_ficha_pct != null && c.cobertura_ficha_pct < 90) avisos.push(`Só ${c.cobertura_ficha_pct}% do faturamento tem ficha técnica: o CMV está incompleto.`);
    $('#pdCorpo').innerHTML = `<div class="dp-grid">
        ${cartao('CMV', c.pct == null ? '—' : fmt(c.pct) + '%', c.pct == null ? 'sem ficha técnica no período' : `custo ${brl(c.total)} · referência ${ref}%`)}
        ${cartao('Perdas registradas', brl(t.perda_valor), `${d.motivos.reduce((s, m) => s + m.registros, 0)} registro(s)`)}
        ${cartao('Sumiu na contagem', brl(t.sumiu_valor), 'diferença negativa nas contagens')}
        ${cartao('Fora do esperado', t.fora_pct == null ? '—' : fmt(t.fora_pct) + '%', `${brl(t.fora_valor)} além do que a venda explica`)}</div>`
      + (avisos.length ? `<div class="faixa-alerta"><b>⚠ O que olhar</b>${avisos.map((a) => `<div>• ${esc(a)}</div>`).join('')}</div>` : '')
      + `<div class="forn"><h3 style="margin:0 0 6px">Por que se perde</h3>${barras(d.motivos, (x) => esc(x.motivo), (x) => x.valor, brl)}</div>`
      + `<div class="forn"><h3 style="margin:0 0 6px">Consumo teórico × real, por item</h3><p class="mut">Teórico = o que as vendas gastaram pela ficha técnica. Perda = registrada acima. Contagem = diferença achada ao contar (negativa = sumiu). “Fora” = perda + o que sumiu, em % do teórico.</p>
        <div style="overflow-x:auto"><table><thead><tr><th>Item</th><th>Teórico</th><th>Perda</th><th>Contagem</th><th>Fora (R$)</th><th>Fora %</th></tr></thead><tbody>${d.itens.length ? d.itens.map((x) => `<tr class="${x.fora_pct != null && x.fora_pct > 10 ? 'em-alerta' : ''}"><td>${esc(x.insumo)}</td><td data-l="Teórico">${fmt(x.teorico, 2)} ${esc(x.embalagem ?? '')}</td><td data-l="Perda">${fmt(x.perda, 2)}</td><td data-l="Contagem">${fmt(x.contagem, 2)}</td><td data-l="Fora (R$)">${brl(x.fora_valor)}</td><td data-l="Fora %">${x.fora_pct == null ? '—' : fmt(x.fora_pct) + '%'}</td></tr>`).join('') : '<tr><td colspan="6" class="mut">Sem movimento no período.</td></tr>'}</tbody></table></div></div>`
      + `<div class="forn"><h3 style="margin:0 0 6px">Produtos com CMV alto (acima de ${ref}%)</h3><p class="mut">Custo dos ingredientes ÷ preço de venda, com pelo menos 3 vendidos.</p>${barras(d.produtos_caros, (x) => `${esc(x.nome)} (${x.qtd}×)`, (x) => x.cmv_pct, (v) => fmt(v) + '%')}</div>`
      + `<div class="forn"><h3 style="margin:0 0 6px">Produtos com CMV mais baixo</h3>${barras(d.produtos_baratos, (x) => `${esc(x.nome)} (${x.qtd}×)`, (x) => x.cmv_pct, (v) => fmt(v) + '%')}</div>`
      + `<div class="forn"><h3 style="margin:0 0 6px">Últimas perdas</h3>${d.recentes.length ? d.recentes.map((r) => `<div>${dBr(r.criado_em)} · ${fmt(r.quantidade, 2)} ${esc(r.embalagem ?? '')} de <b>${esc(r.insumo)}</b> · ${esc(r.motivo ?? '')}${r.custo != null ? ' · ' + brl(r.custo) : ''}${r.usuario ? ' · ' + esc(r.usuario) : ''}</div>`).join('') : '<p class="mut">Nenhuma perda registrada neste período.</p>'}</div>`;
  }

  async function abrir() {
    if (!$('#pdItem')) esqueleto();
    try { insumos = await api('/api/insumos'); } catch { insumos = []; }
    if (!Array.isArray(insumos)) insumos = [];
    $('#pdItens').innerHTML = insumos.map((i) => `<option value="${esc(i.nome)}"></option>`).join('');
    relatorio();
  }
  return { abrir };
})();
