// Gestão › Estoque › Ingredientes e insumos: lista com filtros, cadastrar, editar e excluir.
// "Beneficiado" = insumo feito em casa a partir de outros (o mesmo que "produção da casa" na lista de compras).
window.Ingredientes = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n, d = 2) => (n == null ? '—' : Number(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const api = async (url, corpo, metodo) => {
    const m = metodo || (corpo ? 'POST' : 'GET');
    const r = await fetch(url, { method: m, body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + Mukifo.token() } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status); return j;
  };
  const estilo = document.createElement('style'); estilo.textContent = '#ingredientes .filtros{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-top:10px} #ingredientes .filtros label{display:flex;flex-direction:column;gap:4px;flex:1 1 150px;min-width:0} #ingredientes .filtros .botoes{display:flex;gap:8px;flex:1 1 100%} #ingredientes .filtros .botoes .prim{flex:1} @media (min-width:900px){#ingredientes .filtros .botoes{flex:0 0 auto}} dialog.ing-dlg label{display:flex;flex-direction:column;gap:4px;margin:10px 0 0;font-size:15px} dialog.ing-dlg input:not([type=checkbox]),dialog.ing-dlg select{width:100%;box-sizing:border-box;min-height:46px} dialog.ing-dlg .bar label{margin-top:0} dialog.ing-dlg .bar{gap:10px;margin-top:10px} dialog.ing-dlg label:has(input[type=checkbox]){flex-direction:row}'; document.head.appendChild(estilo);
  const css = 'max-width:96vw;width:520px;max-height:92vh;overflow:auto;background:var(--card);color:var(--txt);border:1px solid var(--line);border-radius:14px;padding:18px';
  let dados = { itens: [], grupos: [], fornecedores: [], unidades: [] }, pronto = false, dlg = null, timer = null, aposSalvar = null;

  const filtros = () => {
    const q = new URLSearchParams();
    for (const [id, k] of [['igBusca', 'descricao'], ['igGrupo', 'grupo'], ['igForn', 'fornecedor_id'], ['igControle', 'controle'], ['igBenef', 'beneficiado'], ['igNivel', 'nivel']]) { const v = $('#' + id).value.trim(); if (v) q.set(k, v); }
    return q.toString();
  };
  const opcoes = (lista, vazio = 'Todos') => `<option value="">${vazio}</option>` + lista.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');

  function esqueleto() {
    $('#ingredientes').innerHTML = `
      <div class="bar" style="justify-content:space-between"><h3 style="margin:0">🥕 Ingredientes e insumos</h3><button class="btn prim" id="igNovo" style="min-height:48px">＋ Novo ingrediente</button></div>
      <div class="filtros">
        <label style="flex:2 1 220px">Descrição<input id="igBusca" type="search" placeholder="Buscar por descrição…" autocomplete="off"></label>
        <label>Grupo<select id="igGrupo"></select></label>
        <label>Fornecedor<select id="igForn"></select></label>
        <label>Controle de estoque<select id="igControle">${opcoes([['sim', 'Controla'], ['nao', 'Não controla']])}</select></label>
        <label>Beneficiado<select id="igBenef">${opcoes([['sim', 'Sim'], ['nao', 'Não']])}</select></label>
        <label>Nível de estoque<select id="igNivel">${opcoes([['negativo', 'Negativo'], ['abaixo', 'Zerado ou no mínimo'], ['ok', 'Normal']])}</select></label>
        <div class="botoes"><button class="btn prim" id="igBuscar">🔍 Buscar</button><button class="btn" id="igLimpar">Limpar filtros</button></div>
      </div>
      <p id="igMsg"></p>
      <table id="igTab"><thead><tr><th>Ingrediente</th><th>Unidade de consumo</th><th>Grupo</th><th>Estoque mínimo</th><th>Estoque atual</th><th>Custo médio</th><th>Controla estoque</th><th>Controla CMV</th><th>Beneficiado</th><th>Ações</th></tr></thead><tbody id="igCorpo"></tbody></table>`;
    $('#igBuscar').onclick = carregar;
    $('#igLimpar').onclick = () => { $('#ingredientes').querySelectorAll('input,select').forEach((e) => { e.value = ''; }); carregar(); };
    $('#igNovo').onclick = () => formulario(null);
    $('#igBusca').oninput = () => { clearTimeout(timer); timer = setTimeout(carregar, 300); };
    $('#ingredientes').querySelectorAll('select').forEach((s) => { s.onchange = carregar; });
    document.addEventListener('mk-foto', () => { if (dados) desenhar(); });
    $('#igCorpo').onclick = (e) => {
      const f = e.target.closest('[data-foto]');
      if (f) { if (!Mukifo.token()) return Mukifo.pedir(() => {}); return window.abrirFoto?.('insumos', Number(f.dataset.foto), f.dataset.nome); }
      const b = e.target.closest('button[data-id]'); if (!b) return; const it = dados.itens.find((x) => x.id === Number(b.dataset.id)); if (!it) return;
      if (b.dataset.acao === 'editar') formulario(it); else excluir(it);
    };
    $('#igCorpo').onchange = async (e) => {   // marcar/desmarcar direto na lista
      const c = e.target.closest('input[data-campo]'); if (!c) return; const it = dados.itens.find((x) => x.id === Number(c.dataset.id)); if (!it) return;
      try { await api('/api/ingredientes/' + it.id, corpoDe({ ...it, [c.dataset.campo]: c.checked }), 'PUT'); it[c.dataset.campo] = c.checked; $('#igMsg').innerHTML = ''; }
      catch (er) { c.checked = !c.checked; $('#igMsg').innerHTML = `<span class="neg">${esc(er.message)}</span>`; }
    };
  }

  const corpoDe = (i) => ({ nome: i.nome, grupo: i.grupo, unidade_consumo: i.unidade_consumo, embalagem: i.embalagem, conteudo: i.conteudo, estoque_minimo: i.estoque_minimo,
    custo: i.custo ?? i.custo_medio, fornecedor_id: i.fornecedor_id, controla_estoque: !!i.controla_estoque, controla_cmv: !!i.controla_cmv, beneficiado: !!i.beneficiado });

  function desenhar() {
    const sel = (id, lista, vazio) => { const e = $('#' + id), v = e.value; e.innerHTML = opcoes(lista, vazio); e.value = v; };
    sel('igGrupo', dados.grupos.map((g) => [g, g])); sel('igForn', dados.fornecedores.map((f) => [f.id, f.nome]));
    const chk = (i, campo) => `<input type="checkbox" data-id="${i.id}" data-campo="${campo}" ${i[campo] ? 'checked' : ''} style="width:24px;height:24px" aria-label="${campo}">`;
    $('#igCorpo').innerHTML = dados.itens.map((i) => {
      const neg = i.estoque_atual < 0, baixo = i.estoque_minimo != null && i.estoque_atual <= i.estoque_minimo;
      return `<tr><td><div style="display:flex;align-items:center;gap:10px"><span data-foto="${i.id}" data-nome="${esc(i.nome)}" role="button" title="Toque para pôr ou trocar a foto" style="cursor:pointer">${window.Fotos ? Fotos.miniatura('insumos', i.id, 40) : ''}</span><div>${esc(i.nome)}${i.fornecedor ? `<div class="mut">${esc(i.fornecedor)}</div>` : ''}</div></div></td><td>${esc(i.unidade_consumo)}<div class="mut">${esc(i.embalagem)}</div></td><td>${esc(i.grupo)}</td>
        <td>${num(i.estoque_minimo)}</td><td style="${neg ? 'color:var(--bad,#c33);font-weight:700' : baixo ? 'color:var(--warn,#b70)' : ''}">${num(i.estoque_atual)}</td>
        <td>${i.custo_medio == null ? '—' : 'R$ ' + num(i.custo_medio)}</td><td style="text-align:center">${chk(i, 'controla_estoque')}</td><td style="text-align:center">${chk(i, 'controla_cmv')}</td><td style="text-align:center">${chk(i, 'beneficiado')}</td>
        <td style="white-space:nowrap"><button class="btn" data-acao="editar" data-id="${i.id}" title="Editar" aria-label="Editar">✏️</button> <button class="btn" data-acao="excluir" data-id="${i.id}" title="Excluir" aria-label="Excluir">🗑️</button></td></tr>`;
    }).join('') || '<tr><td colspan="10" class="mut">Nenhum ingrediente encontrado.</td></tr>';
  }

  async function carregar() {
    try { const [d] = await Promise.all([api('/api/ingredientes?' + filtros()), window.Fotos ? Fotos.carregar() : null]); dados = d; desenhar(); $('#igMsg').innerHTML = ''; }
    catch (e) { $('#igMsg').innerHTML = `<span class="neg">${esc(e.message)}</span>`; }
  }

  function formulario(i) {
    if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'ing-dlg'; dlg.style.cssText = css; document.body.appendChild(dlg); }
    const x = i ?? { nome: '', grupo: '', unidade_consumo: 'KG', embalagem: '', conteudo: 1, estoque_minimo: null, custo_medio: null, fornecedor_id: null, controla_estoque: true, controla_cmv: true, beneficiado: false };
    const un = [...new Set([...dados.unidades, x.unidade_consumo])];
    const ck = (id, t, v) => `<label style="display:flex;align-items:center;gap:10px;margin:8px 0"><input type="checkbox" id="${id}" ${v ? 'checked' : ''} style="width:24px;height:24px"> ${t}</label>`;
    dlg.innerHTML = `<h3 style="margin-top:0">${i ? 'Editar ingrediente' : 'Novo ingrediente'}</h3>
      <label>Nome<input id="fNome" value="${esc(x.nome)}" maxlength="80" autocomplete="off"></label>
      <label>Grupo <b class="neg" title="Obrigatório">*</b><input id="fGrupo" required list="fGrupos" value="${esc(x.grupo)}" placeholder="Escolha ou digite um grupo novo"><datalist id="fGrupos">${dados.grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist></label>
      <label>Unidade de consumo<select id="fUn">${un.map((u) => `<option ${u === x.unidade_consumo ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
      <details ${i && (x.embalagem !== x.unidade_consumo || x.conteudo !== 1) ? 'open' : ''} style="margin:8px 0"><summary class="mut">Compra em embalagem (garrafa, caixa, fardo…)</summary>
        <label>Embalagem de compra<input id="fEmb" value="${esc(x.embalagem)}" placeholder="igual à unidade de consumo" maxlength="40"></label>
        <label>Quanto cabe em 1 embalagem (na unidade de consumo)<input id="fCont" inputmode="decimal" value="${x.conteudo ?? 1}"></label></details>
      <div class="bar"><label style="flex:1">Estoque mínimo<input id="fMin" inputmode="decimal" value="${x.estoque_minimo ?? ''}" placeholder="vazio = sem aviso"></label>
        <label style="flex:1">Custo (R$)<input id="fCusto" inputmode="decimal" value="${x.custo_medio ?? ''}"></label></div>
      <label>Fornecedor <b class="neg" title="Obrigatório">*</b><select id="fForn" required>${opcoes(dados.fornecedores.map((f) => [f.id, f.nome]), 'Escolha o fornecedor…')}<option value="__novo">＋ Novo fornecedor…</option></select></label>
      <div id="fNovoForn" hidden style="border:1px solid var(--borda,#444);border-radius:12px;padding:10px;margin:8px 0">
        <label>Nome do fornecedor<input id="fnNome" maxlength="80"></label>
        <label>Contato (telefone ou WhatsApp, se quiser)<input id="fnContato" maxlength="120"></label>
        <p id="fnMsg"></p><div class="bar"><button type="button" class="btn" id="fnCancela" style="flex:1">Cancelar</button><button type="button" class="btn prim" id="fnSalva" style="flex:2">Salvar fornecedor</button></div></div>
      ${ck('fEst', 'Controla estoque (entra nos avisos e na lista de compras)', x.controla_estoque)}${ck('fCmv', 'Controla CMV (entra no custo da ficha técnica)', x.controla_cmv)}${ck('fBen', 'Beneficiado (feito em casa a partir de outros ingredientes)', x.beneficiado)}
      ${i ? '<button type="button" class="btn" id="fDetalhes" style="width:100%;margin:6px 0">📈 Fornecedores, confiança, receita e histórico de compras</button>' : ''}
      <p id="fMsg"></p><div class="bar"><button class="btn" id="fCancela" style="flex:1">Cancelar</button><button class="btn prim" id="fSalva" style="flex:2">Salvar</button></div>`;
    $('#fForn', dlg).value = x.fornecedor_id ?? '';
    const fechaNovoForn = () => { $('#fNovoForn', dlg).hidden = true; $('#fForn', dlg).value = x.fornecedor_id ?? ''; };
    $('#fForn', dlg).onchange = () => { if ($('#fForn', dlg).value === '__novo') { $('#fNovoForn', dlg).hidden = false; $('#fnNome', dlg).value = ''; $('#fnContato', dlg).value = ''; $('#fnMsg', dlg).textContent = ''; $('#fnNome', dlg).focus(); } else $('#fNovoForn', dlg).hidden = true; };
    $('#fnCancela', dlg).onclick = fechaNovoForn;
    $('#fnSalva', dlg).onclick = async () => {
      try {
        const r = await api('/api/fornecedores', { nome: $('#fnNome', dlg).value, contato: $('#fnContato', dlg).value }, 'POST');
        const nome = $('#fnNome', dlg).value.replace(/\s+/g, ' ').trim();
        dados.fornecedores.push({ id: r.id, nome }); window.Insumo?.esquecerFornecedores?.();
        const o = document.createElement('option'); o.value = r.id; o.textContent = nome; $('#fForn', dlg).insertBefore(o, $('#fForn option[value="__novo"]', dlg));
        $('#fForn', dlg).value = r.id; $('#fNovoForn', dlg).hidden = true;
      } catch (e) { $('#fnMsg', dlg).innerHTML = `<span class="neg">${esc(e.message)}</span>`; }
    };
    $('#fCancela', dlg).onclick = () => dlg.close();
    if (i) $('#fDetalhes', dlg).onclick = () => { const depois = aposSalvar; dlg.close(); window.Insumo?.abrir(i.id, depois ?? carregar); };
    $('#fSalva', dlg).onclick = async () => {
      const corpo = { nome: $('#fNome', dlg).value, grupo: $('#fGrupo', dlg).value, unidade_consumo: $('#fUn', dlg).value, embalagem: $('#fEmb', dlg)?.value, conteudo: $('#fCont', dlg).value,
        estoque_minimo: $('#fMin', dlg).value, custo: $('#fCusto', dlg).value, fornecedor_id: $('#fForn', dlg).value === '__novo' ? '' : $('#fForn', dlg).value, controla_estoque: $('#fEst', dlg).checked, controla_cmv: $('#fCmv', dlg).checked, beneficiado: $('#fBen', dlg).checked };
      if (!corpo.grupo.trim()) { $('#fMsg', dlg).innerHTML = '<span class="neg">Escolha o grupo do ingrediente.</span>'; $('#fGrupo', dlg).focus(); return; }
      if (!corpo.fornecedor_id) { $('#fMsg', dlg).innerHTML = '<span class="neg">Escolha o fornecedor do ingrediente (ou crie um em ＋ Novo fornecedor…).</span>'; $('#fForn', dlg).focus(); return; }
      try { await api(i ? '/api/ingredientes/' + i.id : '/api/ingredientes', corpo, i ? 'PUT' : 'POST'); dlg.close(); if (aposSalvar) { const f = aposSalvar; aposSalvar = null; await f(); } else await carregar(); }
      catch (e) { $('#fMsg', dlg).innerHTML = `<span class="neg">${esc(e.message)}</span>`; }
    };
    dlg.showModal(); $('#fNome', dlg).focus();
  }

  async function excluir(i) {
    if (!confirm(`Excluir “${i.nome}”?\n\nSe ele já tem estoque, compras ou ficha técnica, só sai da lista (fica guardado no histórico).`)) return;
    try { const r = await api('/api/ingredientes/' + i.id, null, 'DELETE'); await carregar(); $('#igMsg').innerHTML = `<span class="pos">${r.arquivado ? 'Tirado da lista (tem histórico, ficou guardado).' : 'Excluído.'}</span>`; }
    catch (e) { $('#igMsg').innerHTML = `<span class="neg">${esc(e.message)}</span>`; }
  }

  function abrir() { if (!pronto) { esqueleto(); pronto = true; } carregar(); }
  /** Editar um ingrediente de fora da tela Ingredientes (ex.: Posição do estoque). */
  async function editar(id, depois) {
    try { dados = await api('/api/ingredientes?'); } catch (e) { alert(e.message); return; }
    const it = dados.itens.find((x) => x.id === Number(id));
    if (!it) return alert('Ingrediente não encontrado.');
    aposSalvar = depois ?? null; formulario(it);
  }
  return { abrir, editar };
})();
