// Gestão → Adicionais (lote C1): grupos de opcionais (ex.: "Acompanhamento", escolha 1), as opções (produtos que já existem,
// com preço no grupo; 0 = incluso) e quais produtos oferecem o grupo.
window.Adicionais = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const api = async (url, corpo, metodo) => {
    const m = metodo || (corpo ? 'POST' : 'GET');
    const r = await fetch(url, { method: m, body: ['POST', 'PUT'].includes(m) ? JSON.stringify(corpo || {}) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + Mukifo.token() } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status); return j;
  };
  const css = 'max-width:96vw;width:560px;max-height:92vh;overflow:auto;background:var(--card);color:var(--txt);border:1px solid var(--line);border-radius:14px;padding:18px';
  let grupos = [], produtos = [];

  async function abrir() {
    const raiz = $('#adicionais');
    raiz.innerHTML = `<p class="mut">Grupos de escolha que aparecem ao tocar no produto, na venda e no app. Ex.: "Acompanhamento" (escolha 1: Feijão, Batata, Arroz) ou "Adicionais" (até 3: Ovo frito + R$ 4). Cada opção é um produto que já existe, então o estoque sai pela ficha dele. Se o produto da opção for arquivado ou acabar, a opção some sozinha; grupo obrigatório sem nenhuma opção tira o produto do cardápio.</p>
      <div class="bar"><button class="btn prim" id="adNovo">＋ Novo grupo</button></div><div id="adMsg"></div><div id="adLista">Carregando…</div><dialog id="dlgAd" style="${css}"></dialog>`;
    $('#adNovo').onclick = () => editar(null);
    $('#adLista').onclick = (e) => { const g = e.target.closest('[data-g]'); if (g) editar(grupos.find((x) => x.id === Number(g.dataset.g))); };
    await listar();
  }

  async function listar() {
    try {
      [grupos, produtos] = await Promise.all([api('/api/opcionais').then((r) => r.grupos), api('/api/produtos').then((r) => (r.produtos ?? r).map((p) => ({ ...p, nome: p.nome ?? p.produto })))]);
      $('#adLista').innerHTML = grupos.map((g) => `<div data-g="${g.id}" style="cursor:pointer;border:1px solid var(--line);border-radius:12px;padding:12px;margin:8px 0;${g.ativo ? '' : 'opacity:.5'}">
        <b>${esc(g.nome)}</b> <span class="mut">${g.minimo ? `obrigatório, escolha ${g.minimo === g.maximo ? g.minimo : g.minimo + ' a ' + g.maximo}` : `opcional, até ${g.maximo}`}</span>
        <div class="mut">Opções: ${g.opcoes.map((o) => `${esc(o.nome)}${o.preco > 0 ? ' +' + brl(o.preco) : ''}${o.ativo ? '' : ' (arquivado)'}`).join(', ') || '—'}</div>
        <div class="mut">Nos produtos: ${g.produtos.map((p) => esc(p.nome)).join(', ') || '— (ligue em algum produto)'}</div></div>`).join('') || '<p class="mut">Nenhum grupo ainda.</p>';
    } catch (e) { $('#adLista').innerHTML = `<p class="neg">${esc(e.message)}</p>`; }
  }

  function editar(g) {
    const d = $('#dlgAd'), novo = !g; g = g || { nome: '', minimo: 0, maximo: 1, ativo: 1, opcoes: [], produtos: [] };
    const opts = produtos.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
    const ligados = new Set(g.produtos.map((p) => p.produto_id));
    d.innerHTML = `<h3 style="margin-top:0">${novo ? 'Novo grupo' : esc(g.nome)}</h3>
      <label>Nome do grupo<input id="adNome" value="${esc(g.nome)}" placeholder="Ex.: Acompanhamento"></label>
      <div class="bar"><label style="flex:1">Mínimo (0 = opcional)<input id="adMin" inputmode="numeric" value="${g.minimo}"></label><label style="flex:1">Máximo<input id="adMax" inputmode="numeric" value="${g.maximo}"></label></div>
      <label class="chk"><input type="checkbox" id="adAtivo" ${g.ativo ? 'checked' : ''}> Grupo ativo</label>
      <div class="bar"><button class="btn prim" id="adSalva" style="flex:1">Salvar grupo</button>${novo ? '' : '<button class="btn" id="adApaga">🗑</button>'}</div><p id="adErr" class="neg"></p>
      ${novo ? '<p class="mut">Salve o grupo para colocar as opções e os produtos.</p>' : `
      <h4>Opções</h4><div id="adOpcoes">${g.opcoes.map((o) => `<div class="bar" style="align-items:center"><span style="flex:1">${esc(o.nome)} · ${o.preco > 0 ? brl(o.preco) : 'incluso'}</span><button class="btn" data-tira="${o.produto_id}">✕</button></div>`).join('') || '<p class="mut">Nenhuma opção.</p>'}</div>
      <div class="bar"><select id="adOpProd" style="flex:2"><option value="">Produto da opção…</option>${opts}</select><input id="adOpPreco" inputmode="decimal" placeholder="Preço (0 = incluso)" style="flex:1"><button class="btn" id="adOpAdd">＋</button></div>
      <h4>Produtos que oferecem este grupo</h4><input id="adBusca" placeholder="🔎 Filtrar produtos" style="width:100%">
      <div id="adProds" style="max-height:240px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:6px">${produtos.map((p) => `<label class="chk" data-nome="${esc(p.nome.toLowerCase())}"><input type="checkbox" value="${p.id}" ${ligados.has(p.id) ? 'checked' : ''}> ${esc(p.nome)}</label>`).join('')}</div>
      <button class="btn prim" id="adSalvaProds" style="width:100%;margin-top:8px">Salvar produtos</button>`}
      <button class="btn" id="adFecha" style="width:100%;margin-top:10px">Fechar</button>`;
    if (!d.open) d.showModal();
    const err = (e) => { $('#adErr', d).textContent = e.message; };
    $('#adFecha', d).onclick = () => { d.close(); listar(); };
    $('#adSalva', d).onclick = async () => {
      const c = { nome: $('#adNome', d).value, minimo: Number($('#adMin', d).value), maximo: Number($('#adMax', d).value), ativo: $('#adAtivo', d).checked };
      try { const r = await api(novo ? '/api/opcionais/grupos' : '/api/opcionais/grupos/' + g.id, c, novo ? 'POST' : 'PUT'); await listar(); editar(grupos.find((x) => x.id === (novo ? r.id : g.id))); } catch (e) { err(e); } };
    if (novo) return;
    $('#adApaga', d).onclick = async () => { if (!confirm('Apagar esse grupo? Pedidos antigos continuam iguais.')) return; try { await api('/api/opcionais/grupos/' + g.id, null, 'DELETE'); d.close(); listar(); } catch (e) { err(e); } };
    $('#adOpAdd', d).onclick = async () => { const pid = Number($('#adOpProd', d).value); if (!pid) return;
      try { await api(`/api/opcionais/grupos/${g.id}/opcoes`, { produto_id: pid, preco: $('#adOpPreco', d).value || 0 }); await listar(); editar(grupos.find((x) => x.id === g.id)); } catch (e) { err(e); } };
    $('#adOpcoes', d).onclick = async (e) => { const b = e.target.closest('[data-tira]'); if (!b) return;
      try { await api(`/api/opcionais/grupos/${g.id}/opcoes/${b.dataset.tira}`, null, 'DELETE'); await listar(); editar(grupos.find((x) => x.id === g.id)); } catch (er) { err(er); } };
    $('#adBusca', d).oninput = (e) => { const q = e.target.value.toLowerCase(); d.querySelectorAll('#adProds label').forEach((l) => { l.hidden = !l.dataset.nome.includes(q); }); };
    $('#adSalvaProds', d).onclick = async () => { const ids = [...d.querySelectorAll('#adProds input:checked')].map((i) => Number(i.value));
      try { await api(`/api/opcionais/grupos/${g.id}/produtos`, { produtos: ids }, 'PUT'); await listar(); $('#adErr', d).innerHTML = '<span class="pos">Salvo ✓</span>'; } catch (e) { err(e); } };
  }
  return { abrir };
})();
