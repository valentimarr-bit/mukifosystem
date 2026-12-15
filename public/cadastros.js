// Gestão: abas Clientes e Fornecedores, painel de permissões e esconder o que o login não pode ver.
window.Cadastros = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const brl = (n) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dBr = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—');
  const api = async (url, corpo, metodo) => {
    const m = metodo || (corpo ? 'POST' : 'GET');
    const r = await fetch(url, { method: m, body: ['POST', 'PUT'].includes(m) ? JSON.stringify(corpo || {}) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + Mukifo.token() } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status); return j;
  };
  const CARGO = { gerente: 'Gestor', atendente: 'Caixa', operacional: 'Operacional' };
  const aviso = (el, t, ruim) => { el.innerHTML = t ? `<p class="${ruim ? 'neg' : 'pos'}">${esc(t)}</p>` : ''; };
  const dlgCss = 'max-width:94vw;width:480px;background:var(--card);color:var(--txt);border:1px solid var(--line);border-radius:14px;padding:18px';

  // ---- o que cada login enxerga ----
  const ABA_MODULO = { estoque: 'estoque', ingredientes: 'estoque', perdas: 'estoque', sistema: null, lista: 'recomendado', produtos: 'produtos', ficha: 'produtos', combos: 'combos', adicionais: 'produtos', desempenho: 'desempenho', alertas: 'niveis', fotos: 'fotos', registrar: 'registrar', financeiro: 'financeiro', planilhas: 'excel', clientes: 'clientes', fornecedores: 'fornecedores' };
  function aplicarModulos(mods) {
    const ok = (id) => mods.includes(id);
    document.querySelectorAll('nav button[data-aba]').forEach((b) => { const m = ABA_MODULO[b.dataset.aba]; if (m) b.hidden = !(ok(m) || (m === 'financeiro' && ok('caixa'))); });
    document.querySelectorAll('nav button[data-aba=auditoria]').forEach((b) => { b.hidden = Mukifo.usuario()?.papel !== 'superadmin'; });   // só o superadmin vê o registro de atividades
    document.querySelectorAll('header a[data-modulo]').forEach((a) => { a.hidden = !ok(a.dataset.modulo); });
    const vis = [...document.querySelectorAll('nav button[data-aba]')].filter((b) => !b.hidden);
    const atual = document.querySelector('nav button[aria-pressed=true]');
    if (atual?.hidden && vis[0]) vis[0].click();
  }
  // ---- quem vê o quê: tabela módulos × pessoas (só o Dono) ----
  // Linhas = módulos; coluna "Sistema (todos)" = liga/desliga para todo mundo; uma coluna por login ativo.
  let perm = { modulos: [], desligados: new Set(), us: [] };
  let menu = null;
  const caixa = () => $('#permissoes');
  const pessoa = (id) => perm.us.find((x) => String(x.id) === String(id));
  const cabecalho = (u) => `<b>${esc(u.nome)}</b><small>${esc(CARGO[u.papel] ?? u.papel)}</small>${u.personalizado ? '<small class="pdot">● personalizado</small>' : ''}`;
  function estiloPermissoes() {
    if (document.getElementById('permCss')) return;
    const s = document.createElement('style'); s.id = 'permCss';
    s.textContent = `
#permissoes .perm-scroll{overflow:auto;max-height:70vh;-webkit-overflow-scrolling:touch;border:1px solid var(--line,#333);border-radius:10px;background:var(--card,#161616)}
#permissoes table.perm{display:table!important;overflow:visible!important;max-width:none!important;border-collapse:separate;border-spacing:0;width:max-content;min-width:100%;font-size:14px}
#permissoes .perm th,#permissoes .perm td{border-right:1px solid var(--line,#3a3a3a);border-bottom:1px solid var(--line,#3a3a3a);padding:4px 8px;text-align:center;vertical-align:middle;background:var(--card,#161616)}
#permissoes .perm thead th{position:sticky;top:0;z-index:2;font-weight:700;background:var(--cab,#26303f)}
#permissoes .perm th.nome{position:sticky;left:0;z-index:3;background:var(--card,#161616);text-align:left;min-width:170px;max-width:210px;font-weight:600}
#permissoes .perm thead th.nome{z-index:4}
#permissoes .perm tbody tr:nth-child(even)>*{background:var(--zebra,#1f1f1f)}
#permissoes .perm tbody tr.resumo>*{font-weight:700;background:var(--cab,#26303f)}
@media (hover:hover){#permissoes .perm tbody tr:hover>*{background:var(--hover,#2d3a4d)}}
#permissoes .perm tbody tr.off>*{color:var(--mut,#999);background:var(--off,#2b2b2b)}
#permissoes .perm input[type=checkbox]{width:34px;height:34px;margin:0;cursor:pointer;accent-color:#2f8f5b}
#permissoes .perm input[type=checkbox]:disabled{cursor:not-allowed;opacity:.35}
#permissoes .ph{background:none;border:0;padding:2px 4px;font:inherit;color:inherit;cursor:pointer;text-align:center;min-width:112px;line-height:1.25}
#permissoes .ph small{display:block;font-weight:400;color:var(--mut,#999);font-size:12px}
#permissoes .pdot{color:#d89b2b !important}
@media (max-width:600px){#permissoes .perm th.nome{min-width:120px;max-width:140px;font-size:13px}}
#permissoes .aviso-off{display:block;font-weight:400;font-size:12px;color:var(--mut,#999)}`;
    document.head.appendChild(s);
  }
  function msgPerm(t) { const el = $('#permMsg'); if (el) aviso(el, t, true); }
  function toast(t) {
    let el = document.getElementById('permToast');
    if (!el) {
      el = document.createElement('div'); el.id = 'permToast'; el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#1f6f3a;color:#fff;padding:8px 16px;border-radius:999px;font-size:14px;z-index:300;opacity:0;transition:opacity .2s;pointer-events:none';
      document.body.appendChild(el);
    }
    el.textContent = t; el.style.opacity = '1'; clearTimeout(el._t); el._t = setTimeout(() => { el.style.opacity = '0'; }, 1600);
  }
  function fecharMenu() { if (menu) { menu.remove(); menu = null; } }
  function abrirMenu(u, ph) {
    fecharMenu();
    const r = ph.getBoundingClientRect();
    menu = document.createElement('div'); menu.id = 'permMenu'; menu.setAttribute('role', 'menu');
    const topo = r.bottom + 4 + 200 > innerHeight ? Math.max(8, r.top - 200) : r.bottom + 4;
    menu.style.cssText = `position:fixed;z-index:260;background:var(--card,#1b1b1b);color:var(--txt,#eee);border:1px solid var(--line,#444);border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,.4);padding:8px;min-width:230px;top:${Math.round(topo)}px;left:${Math.round(Math.max(8, Math.min(r.left, innerWidth - 246)))}px`;
    menu.innerHTML = `<p class="mut" style="margin:0 0 6px">${esc(u.nome)} · ${esc(CARGO[u.papel] ?? u.papel)}</p>` + [['todos', 'Marcar tudo'], ['nenhum', 'Desmarcar tudo'], ['padrao', 'Voltar ao padrão do cargo']]
      .map(([a, t]) => `<button type="button" class="btn" data-acao="${a}" data-u="${u.id}" style="display:block;width:100%;text-align:left;min-height:40px;margin:3px 0">${t}</button>`).join('');
    document.body.appendChild(menu);
  }
  document.addEventListener('click', (e) => {
    const acao = e.target.closest('#permMenu [data-acao]');
    if (acao) { fecharMenu(); return acaoMenu(acao.dataset.acao, acao.dataset.u); }
    if (menu && !e.target.closest('[data-ph]')) fecharMenu();
  });
  function pintarColuna(u) { caixa().querySelectorAll(`input[data-u="${u.id}"]`).forEach((i) => { i.checked = u.set.has(i.dataset.m); }); }
  function atualizarCabecalho(u) { const btn = caixa().querySelector(`[data-ph="${u.id}"]`); if (btn) btn.innerHTML = cabecalho(u); }
  function pintarLinha(id) {
    const tr = caixa().querySelector(`tr[data-m="${id}"]`); if (!tr) return;
    const off = perm.desligados.has(id);
    tr.classList.toggle('off', off); tr.title = off ? 'Desligado para todos: ninguém vê, nem o Dono' : '';
    tr.querySelector('.aviso-off').textContent = off ? 'desligado para todos' : '';
    tr.querySelectorAll('input[data-u]').forEach((i) => { i.disabled = off; });
  }
  function atualizarResumo() {
    const ativos = perm.modulos.filter((m) => !perm.desligados.has(m.id));
    const s = caixa().querySelector('[data-res-sis]'); if (s) s.textContent = `${ativos.length} de ${perm.modulos.length} ligados`;
    perm.us.forEach((u) => { const td = caixa().querySelector(`[data-res="${u.id}"]`); if (td) td.textContent = `${ativos.filter((m) => u.set.has(m.id)).length} de ${ativos.length}`; });
  }
  function desenhar() {
    const colsPessoas = perm.us.map((u) => `<th><button type="button" class="ph" data-ph="${u.id}" title="Toque para marcar, desmarcar ou voltar ao padrão">${cabecalho(u)}</button></th>`).join('');
    const linhas = perm.modulos.map((m) => `<tr data-m="${esc(m.id)}"><th class="nome" scope="row">${esc(m.nome)}<small class="aviso-off"></small></th>`
      + `<td><input type="checkbox" data-sis="${esc(m.id)}" ${perm.desligados.has(m.id) ? '' : 'checked'} aria-label="Ligado para todos: ${esc(m.nome)}"></td>`
      + perm.us.map((u) => `<td><input type="checkbox" data-u="${u.id}" data-m="${esc(m.id)}" ${u.set.has(m.id) ? 'checked' : ''} aria-label="${esc(u.nome)}: ${esc(m.nome)}"></td>`).join('') + '</tr>').join('');
    const resumo = `<tr class="resumo"><th class="nome" scope="row">Resumo</th><td data-res-sis></td>${perm.us.map((u) => `<td data-res="${u.id}"></td>`).join('')}</tr>`;
    caixa().innerHTML = `<div id="permMsg"></div><div class="perm-scroll"><table class="perm"><thead><tr><th class="nome">Módulo</th><th>Sistema (todos)</th>${colsPessoas}</tr></thead><tbody>${linhas}${resumo}</tbody></table></div>`
      + `<p class="mut" style="margin:8px 0">${perm.us.length ? 'O Dono sempre vê tudo que estiver ligado.' : 'Adicione uma pessoa acima para escolher o que ela enxerga. O Dono sempre vê tudo que estiver ligado.'}</p>`;
  }
  async function salvarSistema(t) {
    const id = t.dataset.sis, ligar = t.checked;
    if (ligar) perm.desligados.delete(id); else perm.desligados.add(id);
    pintarLinha(id); atualizarResumo();
    try {
      await api('/api/modulos', { desligados: [...perm.desligados] }, 'PUT');
      toast('Salvo ✓'); document.dispatchEvent(new Event('mukifo-modulos'));   // a gestão atualiza menu e abas do Dono
    } catch (er) {
      if (ligar) perm.desligados.add(id); else perm.desligados.delete(id);
      t.checked = !ligar; pintarLinha(id); atualizarResumo(); msgPerm(`Não salvou: ${er.message}. Tente de novo.`);
    }
  }
  async function salvarPessoa(u, novo) {
    const antes = u.set; u.set = novo; pintarColuna(u); atualizarResumo();
    try {
      await api(`/api/usuarios/${u.id}/modulos`, { modulos: [...novo] }, 'PUT');
      u.personalizado = true; atualizarCabecalho(u); toast('Salvo ✓');
    } catch (er) {
      u.set = antes; pintarColuna(u); atualizarResumo(); msgPerm(`Não salvou: ${er.message}. Tente de novo.`);
    }
  }
  async function acaoMenu(acao, id) {
    const u = pessoa(id); if (!u) return;
    if (acao === 'padrao') {
      try { await api(`/api/usuarios/${u.id}/modulos`, { padrao: true }, 'PUT'); toast('Salvo ✓'); await carregarPermissoes(); }
      catch (er) { msgPerm(`Não salvou: ${er.message}. Tente de novo.`); }
      return;
    }
    return salvarPessoa(u, new Set(acao === 'todos' ? perm.modulos.map((m) => m.id) : []));
  }
  async function carregarPermissoes() {
    estiloPermissoes();
    try {
      const [cfg, us] = await Promise.all([api('/api/modulos'), api('/api/usuarios')]);
      const rolagem = caixa().querySelector('.perm-scroll')?.scrollTop ?? 0;
      perm = { modulos: cfg.modulos, desligados: new Set(cfg.desligados ?? []), us: us.filter((u) => u.papel !== 'superadmin' && u.ativo).map((u) => ({ ...u, set: new Set(u.modulos) })) };
      desenhar();
      perm.modulos.forEach((m) => pintarLinha(m.id)); atualizarResumo();
      const sc = caixa().querySelector('.perm-scroll'); if (sc) sc.scrollTop = rolagem;
      caixa().onchange = (e) => {
        const t = e.target;
        if (t.dataset.sis) return salvarSistema(t);
        const u = t.dataset.u && pessoa(t.dataset.u); if (!u) return;
        const novo = new Set(u.set); if (t.checked) novo.add(t.dataset.m); else novo.delete(t.dataset.m);
        return salvarPessoa(u, novo);
      };
      caixa().onclick = (e) => { const ph = e.target.closest('[data-ph]'); const u = ph && pessoa(ph.dataset.ph); if (u) abrirMenu(u, ph); };
    } catch (er) { aviso(caixa(), er.message, true); }
  }

  // ---- atividades (auditoria) ----
  const quandoBr = (t) => t ? new Date(String(t).replace(' ', 'T') + 'Z').toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
  async function auditoria() {
    const f = new URLSearchParams(); if ($('#auPessoa').value) f.set('pessoa', $('#auPessoa').value); if ($('#auDe').value) f.set('de', $('#auDe').value); if ($('#auAte').value) f.set('ate', $('#auAte').value);
    if ($('#auQ').value.trim()) f.set('q', $('#auQ').value.trim()); if ($('#auErros').checked) f.set('so_erros', '1');
    let j; try { j = await api('/api/auditoria?' + f, null, 'GET'); } catch (e) { return ($('#auCorpo').innerHTML = `<p class="neg">${esc(e.message)}</p>`); }
    const atual = $('#auPessoa').value; $('#auPessoa').innerHTML = '<option value="">Todas as pessoas</option>' + j.pessoas.map((p) => `<option value="${esc(p.nome)}">${esc(p.nome)} (${p.acoes})</option>`).join(''); $('#auPessoa').value = atual;
    $('#auResumo').innerHTML = `<div class="forn"><h3>Por pessoa</h3><table><thead><tr><th>Quem</th><th>Tipo</th><th>Ações</th><th>Erros</th><th>Último login</th><th>Última ação</th></tr></thead><tbody>${j.pessoas.map((p) => `<tr data-p="${esc(p.nome)}" style="cursor:pointer"><td>${esc(p.nome)}</td><td>${{ equipe: 'Equipe', cliente: 'Cliente', visitante: 'Visitante' }[p.tipo]}</td><td>${p.acoes}</td><td class="${p.erros ? 'neg' : ''}">${p.erros}</td><td>${quandoBr(p.ultimo_login)}</td><td>${quandoBr(p.ultima)}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Nada registrado ainda.</td></tr>'}</tbody></table><p class="mut">Toque numa pessoa para filtrar. Guarda ${j.retencao_dias} dias. Senhas, códigos e fotos nunca são gravados.</p></div>`;
    $('#auCorpo').innerHTML = `<p class="mut">${j.mostrando} de ${j.total} registro(s)</p><table><thead><tr><th>Quando</th><th>Quem</th><th>O que fez</th><th>Detalhe</th><th>Resultado</th></tr></thead><tbody>${j.registros.map((r) => `<tr><td>${quandoBr(r.quando)}</td><td>${esc(r.ator_nome)}<div class="mut">${r.ator_tipo === 'equipe' ? esc(r.papel ?? '') : r.ator_tipo}${r.ip ? ' · ' + esc(r.ip) : ''}</div></td><td>${esc(r.acao)}</td><td class="mut" style="max-width:340px;word-break:break-word">${r.resumo ? esc(typeof r.resumo === 'string' ? r.resumo : JSON.stringify(r.resumo)) : ''}</td><td class="${r.status >= 400 ? 'neg' : 'pos'}">${r.status >= 400 ? '✖ ' + r.status : '✔'}</td></tr>`).join('')}</tbody></table>`;
  }
  $('#auAtualiza').onclick = auditoria; ['auPessoa', 'auDe', 'auAte', 'auErros'].forEach((id) => { $('#' + id).onchange = auditoria; }); $('#auQ').onchange = auditoria;
  $('#auResumo').onclick = (e) => { const tr = e.target.closest('tr[data-p]'); if (tr) { $('#auPessoa').value = tr.dataset.p; auditoria(); } };

  // ---- clientes ----
  async function clientes() {
    const raiz = $('#clientes');
    raiz.innerHTML = `<div class="bar"><input id="clBusca" placeholder="Buscar por nome, celular ou e-mail" style="flex:1;min-width:180px"><button class="btn" id="clNiveis">Ver níveis</button></div><div id="clMsg"></div><div id="clResumo" class="mut"></div>
      <table><thead><tr><th>Cliente</th><th>Nível</th><th>Pontos</th><th class="larga">Pedidos</th><th class="larga">Última visita</th></tr></thead><tbody id="clTb"></tbody></table>
      <dialog id="dlgCliente" style="${dlgCss}"></dialog><dialog id="dlgNiveis" style="${dlgCss}"></dialog>`;
    let t; $('#clBusca').oninput = () => { clearTimeout(t); t = setTimeout(listar, 250); };
    $('#clNiveis').onclick = async () => { const n = await api('/api/conta/niveis'); const d = $('#dlgNiveis'); d.innerHTML = `<h3>Níveis dos clientes</h3>${n.niveis.map((x) => `<p><span style="font-size:26px">${x.emoji}</span> <b>${esc(x.nome)}</b> · ${x.min} pts<br><span class="mut">${esc(x.frase)}</span></p>`).join('')}<p class="mut">${esc(n.regra)}</p><button class="btn" id="nvOk">Fechar</button>`; d.showModal(); $('#nvOk').onclick = () => d.close(); };
    async function listar() {
      const j = await api('/api/clientes?q=' + encodeURIComponent($('#clBusca').value));
      $('#clResumo').textContent = `${j.total} cliente(s)` + (Object.keys(j.por_nivel).length ? ' · ' + Object.entries(j.por_nivel).map(([n, q]) => `${n}: ${q}`).join(' · ') : '');
      $('#clTb').innerHTML = j.clientes.map((c) => `<tr data-id="${c.id}" style="cursor:pointer${c.ativo ? '' : ';opacity:.5'}"><td>${esc(c.nome)}${c.celular_verificado ? ' <span title="Celular confirmado pelo WhatsApp" style="color:#16a34a;font-weight:700">✅ WhatsApp</span>' : ''}<div class="mut">${esc(c.celular || '')} ${esc(c.email || '')}</div></td><td>${c.emoji} ${esc(c.nivel)}</td><td>${c.pontos}</td><td class="larga">${c.pedidos}</td><td class="larga">${dBr(c.ultima_visita)}</td></tr>`).join('') || '<tr><td colspan="5" class="mut">Nenhum cliente ainda. Eles se cadastram em /cliente.html.</td></tr>';
    }
    $('#clTb').onclick = async (e) => {
      const tr = e.target.closest('tr[data-id]'); if (!tr) return; const j = await api('/api/clientes/' + tr.dataset.id), c = j.cliente, d = $('#dlgCliente');
      d.innerHTML = `<h3>${c.nivel.emoji} ${esc(c.nome)}${c.celular_verificado ? ' <span style="color:#16a34a;font-size:14px">✅ WhatsApp</span>' : ''}</h3><p>${esc(c.nivel.nome)} · <b>${c.pontos}</b> pontos (já ganhou ${c.pontos_total})</p><p class="mut">${esc(c.celular || '')} ${esc(c.email || '')}<br>Aceitou os termos em ${dBr(j.aceite_em)}</p>
        <b>Últimos pedidos</b><div class="mut">${j.pedidos.map((p) => `${esc(p.numero)} · ${dBr(p.dia)} · ${brl(p.total)} · ${esc(p.status)}`).join('<br>') || 'Nenhum.'}</div>
        <h4>Esqueceu a senha?</h4><div class="bar"><button class="btn" id="clCodigo">Gerar código de recuperação</button><b id="clCodigoVal" style="font-size:1.6em;letter-spacing:.2em"></b></div><p class="mut" id="clCodigoMsg">O cliente digita o código em “Esqueci minha senha” no app e cria uma senha nova. Vale 15 minutos e só funciona uma vez.</p>
        <h4>💳 Carteira: R$ ${Number(c.saldo ?? 0).toFixed(2).replace('.', ',')}</h4><div class="bar"><input id="swVal" inputmode="decimal" placeholder="+50 (recarga em dinheiro) ou -20" style="width:190px"><input id="swMot" placeholder="Motivo (obrigatório)" style="flex:1"><button class="btn" id="swOk">Lançar</button></div>
        <h4>Ajustar pontos (só o dono)</h4><div class="bar"><input id="ajPts" inputmode="numeric" placeholder="+50 ou -20" style="width:110px"><input id="ajMot" placeholder="Motivo" style="flex:1"><button class="btn" id="ajOk">Ajustar</button></div>
        <label class="chk"><input type="checkbox" id="clAtivo" ${j.ativo ? 'checked' : ''}> Conta ativa</label><p class="neg" id="clErr"></p>
        <div class="bar"><button class="btn" id="clFecha" style="flex:1">Fechar</button><button class="btn prim" id="clSalva" style="flex:1">Salvar</button></div>`;
      d.showModal(); $('#clFecha').onclick = () => d.close();
      $('#clCodigo').onclick = async () => { try { const r = await api(`/api/clientes/${c.id}/codigo-senha`, {}); $('#clCodigoVal').textContent = r.codigo; $('#clCodigoMsg').textContent = `Passe o código ao cliente agora. Ele entra no app com o e-mail da conta (${r.email || 'conta antiga: celular ' + (r.celular || '')}). Vale ${r.valido_min} minutos e só funciona uma vez.`; } catch (er) { $('#clErr').textContent = er.message; } };
      $('#swOk').onclick = async () => { try { await api(`/api/clientes/${c.id}/saldo`, { valor: parseFloat(String($('#swVal').value).replace(',', '.')), obs: $('#swMot').value }); d.close(); listar(); } catch (er) { $('#clErr').textContent = er.message; } };
      $('#ajOk').onclick = async () => { try { await api(`/api/clientes/${c.id}/pontos`, { pontos: Number($('#ajPts').value), motivo: $('#ajMot').value }); d.close(); listar(); } catch (er) { $('#clErr').textContent = er.message; } };
      $('#clSalva').onclick = async () => { try { await api('/api/clientes/' + c.id, { nome: c.nome, ativo: $('#clAtivo').checked }, 'PUT'); d.close(); listar(); } catch (er) { $('#clErr').textContent = er.message; } };
    };
    listar().catch((e) => aviso($('#clMsg'), e.message, true));
  }

  // ---- fornecedores ----
  async function fornecedores() {
    const raiz = $('#fornecedores');
    raiz.innerHTML = `<div class="bar"><button class="btn prim" id="foNovo">＋ Novo fornecedor</button></div><div id="foExcel"></div><div id="foMsg"></div>
      <table><thead><tr><th>Fornecedor</th><th class="larga">Como pedir</th><th class="larga">Prazo</th><th>Entrega</th><th>Itens</th><th class="larga">Última compra</th></tr></thead><tbody id="foTb"></tbody></table>
      <details id="foFolgas" style="margin-top:14px"><summary>Folga extra por confiança (recomendado do estoque)</summary><div id="foFolgasCorpo" class="mut">Carregando…</div></details>
      <dialog id="dlgForn" style="${dlgCss}"></dialog>`;
    if (window.Planilhas) Planilhas.botoes($('#foExcel'), ['fornecedores'], fornecedores);
    let lista = [];
    const f = (id, rot, v = '', extra = '') => `<label>${rot}<input id="${id}" value="${esc(v)}" ${extra}></label>`;
    function abrir(x) {
      const d = $('#dlgForn'), novo = !x; x = x || {};
      d.innerHTML = `<h3>${novo ? 'Novo fornecedor' : esc(x.nome)}</h3>${f('foNome', 'Nome', x.nome)}${f('foComo', 'Como recebe o pedido (WhatsApp, presencial…)', x.como_recebe)}${f('foContato', 'Contato (telefone, nome do vendedor)', x.contato)}
        ${f('foCnpj', 'CNPJ', x.cnpj)}${f('foEnd', 'Endereço', x.endereco)}${f('foPrazo', 'Prazo para pagar (dias, 0 = à vista)', x.prazo_dias ?? '', 'inputmode="numeric"')}${f('foMin', 'Pedido mínimo (R$)', x.pedido_minimo ?? '', 'inputmode="decimal"')}
        <label>Confiança na entrega<select id="foConf"><option value="" ${!x.confianca ? 'selected' : ''}>🟡 Razoável (padrão)</option><option value="muito" ${x.confianca === 'muito' ? 'selected' : ''}>🟢 Muito confiável</option><option value="pouco" ${x.confianca === 'pouco' ? 'selected' : ''}>🔴 Pouco confiável</option></select></label>
        ${f('foEntrega', 'Prazo de entrega (dias entre pedir e chegar; vazio = chega a tempo)', x.entrega_dias ?? '', 'inputmode="numeric"')}${f('foObs', 'Observação', x.observacao)}
        ${novo ? '' : '<div id="foItens" style="margin:8px 0"></div>'}
        <label class="chk"><input type="checkbox" id="foAtivo" ${x.ativo === 0 ? '' : 'checked'}> Fornecedor ativo</label><p class="neg" id="foErr"></p>
        <div class="bar"><button class="btn" id="foFecha" style="flex:1">Cancelar</button>${novo ? '' : '<button class="btn" id="foApaga">🗑</button>'}<button class="btn prim" id="foSalva" style="flex:1">Salvar</button></div>`;
      d.showModal(); $('#foFecha').onclick = () => d.close();
      $('#foSalva').onclick = async () => { const corpo = { nome: $('#foNome').value, como_recebe: $('#foComo').value, contato: $('#foContato').value, cnpj: $('#foCnpj').value, endereco: $('#foEnd').value, prazo_dias: $('#foPrazo').value, pedido_minimo: String($('#foMin').value).replace(',', '.'), observacao: $('#foObs').value, ativo: $('#foAtivo').checked, confianca: $('#foConf').value, entrega_dias: $('#foEntrega').value.trim() };
        try { await api(novo ? '/api/fornecedores' : '/api/fornecedores/' + x.id, corpo, novo ? 'POST' : 'PUT'); d.close(); window.Insumo?.esquecerFornecedores(); listar(); } catch (e) { $('#foErr').textContent = e.message; } };
      if (!novo) api(`/api/fornecedores/${x.id}/insumos`).then((r) => { const box = $('#foItens'); if (!box) return;
        box.innerHTML = r.insumos.length ? `<b>Itens deste fornecedor</b> <span class="mut">(toque para ver o histórico de compras)</span><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${r.insumos.map((i) => `<button class="btn" data-ins="${i.id}">${i.principal ? '⭐ ' : ''}${esc(i.nome)}</button>`).join('')}</div>` : '<p class="mut">Nenhum item ligado a este fornecedor.</p>';
        box.onclick = (e) => { const b = e.target.closest('[data-ins]'); if (b && window.Insumo) { d.close(); Insumo.abrir(Number(b.dataset.ins), listar); } }; }).catch(() => {});
      const ap = $('#foApaga'); if (ap) ap.onclick = async () => { if (!confirm('Apagar esse fornecedor?')) return; try { await api('/api/fornecedores/' + x.id, null, 'DELETE'); d.close(); listar(); } catch (e) { $('#foErr').textContent = e.message; } };
    }
    async function listar() { lista = (await api('/api/fornecedores')).fornecedores;
      $('#foTb').innerHTML = lista.map((x) => `<tr data-id="${x.id}" style="cursor:pointer${x.ativo ? '' : ';opacity:.5'}"><td>${esc(x.nome)}<div class="mut">${esc(x.contato || '')}</div></td><td class="larga">${esc(x.como_recebe || '—')}</td><td class="larga">${x.prazo_dias == null ? '—' : x.prazo_dias === 0 ? 'à vista' : x.prazo_dias + ' dias'}</td><td>${({ muito: '🟢', pouco: '🔴' })[x.confianca] ?? '🟡'} ${x.entrega_dias == null ? '' : x.entrega_dias + 'd'}</td><td>${x.itens}${x.itens_outros ? ` <span class="mut">+${x.itens_outros}</span>` : ''}</td><td class="larga">${dBr(x.ultima_compra)}</td></tr>`).join(''); }
    $('#foTb').onclick = (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) abrir(lista.find((x) => String(x.id) === tr.dataset.id)); };
    $('#foNovo').onclick = () => abrir(null);
    async function folgas() {
      const box = $('#foFolgasCorpo'), dono = Mukifo.usuario()?.papel === 'superadmin';
      try { const { folgas: fo } = await api('/api/estoque/folgas'), pp = (v) => Math.round(v * 1000) / 10;
        box.innerHTML = `<p>Somada à folga geral (20%) no recomendado de cada item, pela confiança no fornecedor.</p>
          ${[['muito', '🟢 Muito confiável'], ['razoavel', '🟡 Razoável'], ['pouco', '🔴 Pouco confiável']].map(([k, t]) => `<label>${t}: + <input id="foF_${k}" value="${pp(fo[k])}" inputmode="decimal" style="width:80px" ${dono ? '' : 'disabled'}> %</label>`).join('')}
          ${dono ? '<button class="btn prim" id="foFSalva">Salvar folgas</button>' : '<p>Só o Dono muda.</p>'}<p id="foFMsg"></p>`;
        const b = $('#foFSalva'); if (b) b.onclick = async () => { try { await api('/api/estoque/folgas', { muito: $('#foF_muito').value, razoavel: $('#foF_razoavel').value, pouco: $('#foF_pouco').value }, 'PUT'); aviso($('#foFMsg'), 'Salvo ✓'); } catch (e) { aviso($('#foFMsg'), e.message, true); } };
      } catch (e) { box.textContent = e.message; } }
    folgas();
    listar().catch((e) => aviso($('#foMsg'), e.message, true));
  }
  return { aplicarModulos, carregarPermissoes, clientes, fornecedores, auditoria };
})();
