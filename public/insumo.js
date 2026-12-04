// Gestão: janela do insumo (lote A). Confiança e prazo de entrega, fornecedores com ⭐ principal e 📈 histórico de compras.
// Abre por Insumo.abrir(id) — na aba Estoque (toque no item) e na aba Fornecedores (lista de itens do fornecedor).
window.Insumo = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
  const dBr = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
  const mesBr = (m) => { const [a, b] = String(m).split('-'); return `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(b) - 1]}/${a.slice(2)}`; };
  const api = async (url, corpo, metodo) => {
    const m = metodo || (corpo ? 'POST' : 'GET');
    const r = await fetch(url, { method: m, body: ['POST', 'PUT'].includes(m) ? JSON.stringify(corpo || {}) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + Mukifo.token() } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status); return j;
  };
  const CONF = { muito: '🟢 Muito confiável', razoavel: '🟡 Razoável', pouco: '🔴 Pouco confiável' };
  const selo = (c) => ({ muito: '🟢', razoavel: '🟡', pouco: '🔴' })[c] ?? '🟡';
  const pp = (x) => Math.round(Number(x || 0) * 1000) / 10;   // 0,15 → 15
  const var$ = (v) => (v == null ? '' : `<b style="color:${v > 0 ? 'var(--bad,#c33)' : v < 0 ? 'var(--ok,#2a2)' : 'inherit'}">${v > 0 ? '▲' : v < 0 ? '▼' : '='} ${Math.abs(v).toLocaleString('pt-BR')}%</b>`);
  const css = 'max-width:96vw;width:560px;max-height:92vh;overflow:auto;background:var(--card);color:var(--txt);border:1px solid var(--line);border-radius:14px;padding:18px';
  let dlg = null, depois = null, fornecedores = null, insumos = null;
  const opcoesIns = (sel) => (insumos ?? (sel ? [{ id: sel, nome: '…', unidade_ficha: '' }] : [])).map((i) => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.nome)}${i.unidade_ficha ? ` (${esc(i.unidade_ficha)})` : ''}</option>`).join('');
  const linhaIng = (g) => `<div class="ing bar" data-id="${g.insumo_id ?? ''}" style="align-items:center"><select style="flex:2"><option value="">Ingrediente…</option>${opcoesIns(g.insumo_id)}</select><input inputmode="decimal" placeholder="Qtd${g.unidade ? ' (' + esc(g.unidade) + ')' : ''}" value="${g.quantidade ?? ''}" style="flex:1"><button class="btn" data-tira-ing>✕</button></div>`;

  function caixa() {
    if (!dlg) { dlg = document.createElement('dialog'); dlg.id = 'dlgInsumo'; dlg.style.cssText = css; document.body.appendChild(dlg); dlg.addEventListener('close', () => depois?.()); }
    return dlg;
  }

  async function abrir(id, aoFechar) {
    depois = aoFechar; const d = caixa();
    d.innerHTML = '<p class="mut">Carregando…</p>'; if (!d.open) d.showModal();
    try { fornecedores ??= (await api('/api/fornecedores')).fornecedores; desenhar(await api('/api/insumos/' + id)); }
    catch (e) { d.innerHTML = `<p class="neg">${esc(e.message)}</p><button class="btn" onclick="this.closest('dialog').close()">Fechar</button>`; }
  }

  function desenhar(x) {
    const d = caixa(), h = x.herdado, ef = x.efetivo;
    const herdaTxt = h.fornecedor ? `herdar de ${esc(h.fornecedor)}: ${CONF[h.confianca ?? 'razoavel']}` : 'herdar (sem fornecedor principal: razoável)';
    const prazoHerda = h.entrega_dias != null ? `${h.entrega_dias} dia(s), do ${esc(h.fornecedor)}` : 'sem prazo';
    const folgaEf = pp((x.folgas?.[ef.confianca ?? 'razoavel']) ?? 0);
    const jaTem = new Set(x.fornecedores.map((f) => f.id));
    d.innerHTML = `<h3 style="margin-top:0">${esc(x.nome)}</h3><p class="mut" style="margin-top:-6px">${esc(x.embalagem)} · ${esc(x.tipo)}</p>
      <label>Confiança na entrega<select id="inConf"><option value="">${herdaTxt}</option>${Object.entries(CONF).map(([k, t]) => `<option value="${k}" ${x.confianca === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>Prazo de entrega (dias entre pedir e chegar)<input id="inPrazo" inputmode="numeric" placeholder="vazio = ${prazoHerda}" value="${x.entrega_dias ?? ''}"></label>
      <p class="mut" style="margin:4px 0 10px">Valendo agora: ${CONF[ef.confianca ?? 'razoavel']}${folgaEf ? ` (+${folgaEf}% de folga no recomendado)` : ''} · ${ef.entrega_dias != null ? `chega em ${ef.entrega_dias} dia(s)` : 'sem prazo'}.</p>
      <div class="bar"><button class="btn prim" id="inSalva" style="flex:1">Salvar confiança e prazo</button></div><p id="inMsg"></p>
      <h4 style="margin:14px 0 6px">Fornecedores deste item</h4>
      <div id="inForn">${x.fornecedores.map((f) => `<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)">
          <span style="flex:1">${f.principal ? '⭐ ' : ''}${esc(f.nome)} ${selo(f.confianca)}${f.principal ? ' <small class="mut">principal</small>' : ''}</span>
          ${f.principal ? '' : `<button class="btn" data-principal="${f.id}" title="Virar principal">⭐</button><button class="btn" data-tira="${f.id}" title="Tirar">✕</button>`}</div>`).join('') || '<p class="mut">Nenhum fornecedor ainda.</p>'}</div>
      ${x.outros_texto.length ? `<p class="mut">Anotado na planilha, sem fornecedor cadastrado com esse nome: ${x.outros_texto.map(esc).join(', ')}</p>` : ''}
      <div class="bar" style="margin-top:8px"><select id="inAdd" style="flex:1"><option value="">＋ Adicionar fornecedor…</option>${fornecedores.filter((f) => f.ativo && !jaTem.has(f.id)).map((f) => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select></div>
      ${x.producao?.propria ? `<h4 style="margin:14px 0 6px">🧪 Receita de produção</h4>
      <p class="mut" style="margin:0 0 6px">Quando a produção é registrada (lista de compras ou ✅ FEITO nas Atividades), os ingredientes saem do estoque na mesma proporção.</p>
      <label>Uma receita rende (em ${esc(x.embalagem)})<input id="inRend" inputmode="decimal" value="${x.producao.rendimento ?? ''}" placeholder="1"></label>
      <div id="inIngs">${x.producao.ingredientes.map((g) => linhaIng(g)).join('')}</div>
      <div class="bar"><button class="btn" id="inIngAdd">＋ Ingrediente</button><button class="btn prim" id="inRecSalva" style="flex:1">Salvar receita</button></div><p id="inRecMsg"></p>` : ''}
      <h4 style="margin:14px 0 6px">📈 Histórico de compras</h4>
      <div class="bar"><select id="inMeses"><option value="3">3 meses</option><option value="6" selected>6 meses</option><option value="12">12 meses</option><option value="24">24 meses</option></select></div>
      <div id="inHist"><p class="mut">Carregando…</p></div>
      <div class="bar" style="margin-top:12px"><button class="btn" id="inFecha" style="flex:1">Fechar</button></div>`;
    $('#inFecha', d).onclick = () => d.close();
    $('#inSalva', d).onclick = async () => {
      try { desenhar(await api('/api/insumos/' + x.id, { confianca: $('#inConf', d).value, entrega_dias: $('#inPrazo', d).value.trim() }, 'PUT')); $('#inMsg', d).innerHTML = '<span class="pos">Salvo ✓</span>'; }
      catch (e) { $('#inMsg', d).innerHTML = `<span class="neg">${esc(e.message)}</span>`; } };
    $('#inForn', d).onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      try {
        if (b.dataset.principal) desenhar(await api(`/api/insumos/${x.id}/fornecedores/${b.dataset.principal}/principal`, {}, 'PUT'));
        else if (b.dataset.tira && confirm('Tirar esse fornecedor do item?')) desenhar(await api(`/api/insumos/${x.id}/fornecedores/${b.dataset.tira}`, null, 'DELETE'));
      } catch (er) { $('#inMsg', d).innerHTML = `<span class="neg">${esc(er.message)}</span>`; } };
    $('#inAdd', d).onchange = async (e) => { if (!e.target.value) return;
      try { desenhar(await api(`/api/insumos/${x.id}/fornecedores`, { fornecedor_id: Number(e.target.value) })); } catch (er) { $('#inMsg', d).innerHTML = `<span class="neg">${esc(er.message)}</span>`; } };
    if (x.producao?.propria) {
      $('#inIngAdd', d).onclick = async () => { insumos ??= await api('/api/insumos'); $('#inIngs', d).insertAdjacentHTML('beforeend', linhaIng({})); };
      $('#inIngs', d).onclick = (e) => { const b = e.target.closest('[data-tira-ing]'); if (b) b.closest('.ing').remove(); };
      $('#inRecSalva', d).onclick = async () => {
        const ingredientes = [...d.querySelectorAll('#inIngs .ing')].map((l) => ({ insumo_id: Number($('select', l).value), quantidade: $('input', l).value })).filter((g) => g.insumo_id);
        try { desenhar(await api(`/api/insumos/${x.id}/producao`, { rendimento: $('#inRend', d).value.trim(), ingredientes }, 'PUT')); } catch (e) { $('#inRecMsg', d).innerHTML = `<span class="neg">${esc(e.message)}</span>`; } };
      if (!insumos) api('/api/insumos').then((l) => { insumos = l; d.querySelectorAll('#inIngs .ing').forEach((el) => { const v = el.dataset.id; $('select', el).innerHTML = opcoesIns(Number(v)); }); }).catch(() => {});
    }
    const hist = (todas) => historico(x.id, $('#inMeses', d).value, todas);
    $('#inMeses', d).onchange = () => hist(false); hist(false);
  }

  /** Gráfico simples de preço (linha), em SVG. */
  function grafico(pontos) {
    const ps = pontos.filter((p) => p.preco != null); if (ps.length < 2) return '';
    const W = 520, H = 140, m = 28, min = Math.min(...ps.map((p) => p.preco)), max = Math.max(...ps.map((p) => p.preco)), amp = max - min || 1;
    const xy = ps.map((p, i) => [m + (i * (W - 2 * m)) / (ps.length - 1), H - m - ((p.preco - min) / amp) * (H - 2 * m)]);
    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;margin:6px 0" role="img" aria-label="Preço por embalagem ao longo do tempo">
      <polyline fill="none" stroke="var(--acc,#e0a800)" stroke-width="3" points="${xy.map((p) => p.join(',')).join(' ')}"/>
      ${xy.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="4" fill="var(--acc,#e0a800)"/>`).join('')}
      <text x="4" y="${m - 6}" font-size="12" fill="currentColor">${brl(max)}</text><text x="4" y="${H - 6}" font-size="12" fill="currentColor">${brl(min)}</text></svg>`;
  }

  async function historico(id, meses, todas) {
    const box = $('#inHist', caixa());
    try {
      const h = await api(`/api/insumos/${id}/compras?meses=${meses}${todas ? '&todas=1' : ''}`), r = h.resumo;
      if (!r.compras) { box.innerHTML = `<p class="mut">Nenhuma compra registrada nos últimos ${h.meses} meses.</p>`; return; }
      const topo = `<p style="margin:6px 0">${r.compras} compra(s) · preço médio <b>${brl(r.preco_medio)}</b>${r.variacao_periodo != null ? ` · no período ${var$(r.variacao_periodo)} (${brl(r.primeiro_preco)} → ${brl(r.ultimo_preco)})` : ''}</p>`;
      const linhas = h.agrupado
        ? h.linhas.map((g) => `<tr><td>${mesBr(g.mes)}</td><td>${g.compras}×</td><td>${g.quantidade.toLocaleString('pt-BR')}</td><td>${brl(g.preco)}</td><td>${var$(g.variacao)}</td></tr>`).join('')
        : h.linhas.map((l) => `<tr><td>${dBr(l.data)}<div class="mut">${esc(l.fornecedor || '—')}</div></td><td>${l.quantidade.toLocaleString('pt-BR')}</td><td>${brl(l.valor_pago)}</td><td>${brl(l.preco)}</td><td>${var$(l.variacao)}</td></tr>`).join('');
      const cab = h.agrupado ? '<th>Mês</th><th>Compras</th><th>Qtd</th><th>Preço médio</th><th>Variação</th>' : '<th>Data</th><th>Qtd</th><th>Pago</th><th>Preço/emb.</th><th>Variação</th>';
      box.innerHTML = topo + grafico(h.linhas) + `<table><thead><tr>${cab}</tr></thead><tbody>${linhas}</tbody></table>`
        + (h.agrupado ? '<button class="btn" id="inTodas" style="margin-top:6px">Ver todas as compras</button>' : '');
      const t = $('#inTodas', box); if (t) t.onclick = () => historico(id, meses, true);
    } catch (e) { box.innerHTML = `<p class="neg">${esc(e.message)}</p>`; }
  }

  return { abrir, selo, CONF, esquecerFornecedores: () => { fornecedores = null; } };
})();
