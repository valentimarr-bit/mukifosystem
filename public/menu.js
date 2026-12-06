// Menu único do Mukifo: a lista de telas de cada pessoa, a barra do topo e a troca de senha.
// Depende de /entrar.js (window.Mukifo) e /tema.js. Uso: const u = await Menu.eu(); Menu.permitidos(u); Menu.barra();
window.Menu = (() => {
  // modulos vazio = todos. Se a tela pede mais de um módulo, basta ter um deles.
  const ITENS = [
    { rotulo: '🍸 BALCÃO', emoji: '🍸', href: '/venda.html', modulos: ['venda'] },
    { rotulo: '🪑 Salão (mesas)', emoji: '🪑', href: '/salao.html', modulos: ['salao'] },
    { rotulo: '👨‍🍳 KDS', emoji: '👨‍🍳', href: '/producao.html', modulos: ['producao'] },
    { rotulo: '🖨️ Impressora', emoji: '🖨️', href: '/impressao.html', modulos: ['producao', 'venda'] },
    { rotulo: '📺 Telão (TV)', emoji: '📺', href: '/telao.html', modulos: ['producao', 'venda'] },
    { rotulo: '✅ Tarefas e produções', emoji: '✅', href: '/atividades.html', modulos: ['atividades', 'producao'] },
    { rotulo: '🛵 iFood e 99', emoji: '🛵', href: '/canais.html', modulos: ['venda'] },
    { rotulo: '🛒 Lista de compras', emoji: '🛒', href: '/compras/', modulos: ['registrar', 'recomendado'] },
    { rotulo: '📦 Estoque e cardápio', emoji: '📦', href: '/gestao.html', modulos: ['estoque', 'recomendado', 'produtos', 'combos', 'fotos', 'niveis', 'registrar', 'fornecedores'] },
    { rotulo: '💵 Caixa do dia', emoji: '💵', href: '/gestao.html#financeiro', modulos: ['caixa'] },
    { rotulo: '📊 Relatórios e financeiro', emoji: '📊', href: '/gestao.html#desempenho', modulos: ['desempenho', 'financeiro'] },
    { rotulo: '👥 Clientes', emoji: '👥', href: '/gestao.html#clientes', modulos: ['clientes'] },
    { rotulo: '💳 Pix e pagamentos', emoji: '💳', href: '/pix.html', modulos: ['financeiro'] },
    { rotulo: '🧾 Notas fiscais', emoji: '🧾', href: '/fiscal.html', modulos: ['financeiro'] },
    { rotulo: '🎱 Mesas de sinuca', emoji: '🎱', href: '/mesas.html', modulos: ['campeonato'] },
    { rotulo: '🏆 Campeonato', emoji: '🏆', href: '/torneio.html', modulos: ['campeonato'] },
    { rotulo: '📖 Manual', emoji: '📖', href: '/manual.html', modulos: [] },
  ];
  // Só o Dono vê esta tela, além de tudo.
  const PESSOAS = { rotulo: '👤 Pessoas e permissões', emoji: '👤', href: '/gestao.html#conta', modulos: [] };
  // Categorias do menu (tudo aparece aberto, separado por categoria). Tela que não estiver aqui cai em "Outras".
  const GRUPOS = [
    ['🍸 Vender', ['/venda.html', '/salao.html', '/producao.html', '/canais.html', '/impressao.html', '/telao.html']],
    ['📦 Estoque e compras', ['/atividades.html', '/compras/', '/gestao.html']],
    ['💰 Dinheiro e clientes', ['/gestao.html#financeiro', '/gestao.html#desempenho', '/pix.html', '/fiscal.html', '/gestao.html#clientes']],
    ['🎱 Jogos', ['/mesas.html', '/torneio.html']],
    ['⚙️ Sistema', ['/manual.html', '/gestao.html#conta']],
  ];
  const STAFF = ['/inicio.html', '/venda.html', '/salao.html', '/producao.html', '/impressao.html', '/atividades.html', '/canais.html', '/fiscal.html', '/gestao.html', '/mesas.html', '/pix.html', '/pagamentos.html', '/manual.html'];   // o Torneio (Mesa do campeonato) fica sem o botão flutuante, a pedido do dono;
  const CARGO = { superadmin: 'Superadmin', gerente: 'Gestor', atendente: 'Caixa', operacional: 'Operacional' };

  let cache = null;   // usuário já buscado nesta página
  let barraFeita = false;

  /** Nome do cargo para mostrar: o que o servidor mandar, ou o do papel. */
  const cargoDe = (u) => u?.cargo || CARGO[u?.papel] || '';

  /** Telas que este usuário pode abrir, na ordem do menu. */
  function permitidos(u) {
    if (!u) return [];
    if (u.papel === 'superadmin') return [...ITENS, PESSOAS];
    const mine = Array.isArray(u.modulos) ? u.modulos : [];
    return ITENS.filter((it) => it.modulos.length === 0 || it.modulos.some((m) => mine.includes(m)));
  }

  /** Quem está logado. Sem login válido, manda para a tela Entrar e devolve null. */
  async function eu() {
    if (cache) return cache;
    const tk = window.Mukifo?.token?.() || '';
    const irEntrar = () => { location.href = '/entrar.html?volta=' + encodeURIComponent(location.pathname + location.hash); return null; };
    if (!tk) return irEntrar();
    const r = await fetch('/api/auth/eu', { headers: { authorization: 'Bearer ' + tk } });
    if (r.status === 401) return irEntrar();
    if (!r.ok) throw new Error('Não foi possível confirmar o seu login (erro ' + r.status + ').');
    const j = await r.json();
    cache = j.usuario || null;
    return cache;
  }

  const estilo = `#mkBarra{position:sticky;top:0;z-index:900;display:flex;align-items:center;gap:8px;flex-wrap:wrap;
      padding:8px 12px;background:var(--hdr,#000);color:var(--txt,#f2f2f2);border-bottom:1px solid var(--line,#2c2c2c);font:16px/1.3 system-ui,sans-serif}
    #mkBarra a,#mkBarra button{min-height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--line,#2c2c2c);background:var(--card,#1b1b1b);
      color:var(--txt,#f2f2f2);font:inherit;text-decoration:none;display:inline-flex;align-items:center;cursor:pointer}
    #mkBarra .quem{flex:1;min-width:140px;color:var(--mut,#a8a8a8)} #mkBarra .quem b{color:var(--txt,#f2f2f2)}
    #mkBarra .sair{border-color:var(--bad-bd,#5a2e2e);color:var(--bad,#ff8a80)}
    #mkGaveta{position:fixed;inset:0 auto 0 0;width:min(96vw,960px);z-index:950;background:var(--card,#1b1b1b);color:var(--txt,#f2f2f2);border-right:1px solid var(--line,#2c2c2c);
      transform:translateX(-105%);transition:transform .22s ease;overflow:auto;padding:14px 12px 24px;box-shadow:4px 0 24px #0008}
    #mkGaveta.aberta{transform:none} #mkGaveta h3{margin:4px 6px 10px;font-size:18px}
    #mkGaveta a{display:flex;align-items:center;gap:12px;min-height:52px;padding:0 12px;border-radius:12px;color:var(--txt,#f2f2f2);text-decoration:none;font-size:18px;margin-bottom:4px}
    #mkGaveta a:active,#mkGaveta a.atual{background:var(--input,#111)} #mkGaveta a.atual{border-left:4px solid var(--acc,#ffb347);font-weight:700}
    #mkGaveta .em{font-size:26px;width:32px;text-align:center} #mkVeu{position:fixed;inset:0;z-index:940;background:#0009;display:none} #mkVeu.aberta{display:block}
    @media (prefers-reduced-motion:reduce){#mkGaveta{transition:none}}
    #mkGaveta .grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px 14px;align-items:start}
    #mkGaveta .grupo{background:var(--input,#111);border:1px solid var(--line,#2c2c2c);border-radius:14px;padding:6px 6px 8px}
    #mkGaveta .grupo h4{margin:0 0 8px;padding:10px 12px;border-radius:10px;background:var(--card,#1b1b1b);border-bottom:3px solid var(--acc,#ffb347);font-size:22px;line-height:1.2;font-weight:900;color:var(--acc,#ffb347);letter-spacing:.01em}
    #mkGaveta .grupo a{font-size:17px;min-height:48px} #mkGaveta .grupo a:active,#mkGaveta .grupo a.atual{background:var(--card,#1b1b1b)}
    #mkGaveta .rodape{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line,#2c2c2c)}
    #mkGaveta .rodape button,#mkGaveta .rodape a{min-height:48px;border-radius:12px;border:1px solid var(--line,#2c2c2c);background:var(--input,#111);color:var(--txt,#f2f2f2);font:inherit;font-size:17px;cursor:pointer;justify-content:center;margin:0}
    #mkGaveta .rodape .sair{color:var(--bad,#ff8a80);border-color:var(--bad-bd,#5a2e2e)}
    #mkFab{position:fixed;right:10px;top:50%;z-index:930;min-height:52px;padding:0 18px;border-radius:26px;border:2px solid var(--acc,#ffb347);background:var(--card,#1b1b1b);color:var(--txt,#f2f2f2);font:700 18px system-ui,sans-serif;box-shadow:0 4px 16px #000a;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
    #mkFab:active{cursor:grabbing} @media print{#mkFab,#mkGaveta,#mkVeu{display:none!important}}
    #mkSenhaDlg{border:none;border-radius:16px;background:var(--card,#1b1b1b);color:var(--txt,#f2f2f2);width:min(92vw,420px);padding:20px}
    #mkSenhaDlg::backdrop{background:#000c} #mkSenhaDlg h3{margin:0 0 8px}
    #mkSenhaDlg label{display:block;margin:12px 0 4px;color:var(--mut,#a8a8a8);font-size:14px}
    #mkSenhaDlg input{width:100%;min-height:50px;font-size:18px;padding:8px 12px;border-radius:10px;border:1px solid var(--line,#2c2c2c);background:var(--input,#111);color:var(--txt,#f2f2f2);box-sizing:border-box}
    #mkSenhaDlg .bots{display:flex;gap:10px;margin-top:16px}
    #mkSenhaDlg button{flex:1;min-height:52px;border-radius:12px;border:1px solid var(--line,#2c2c2c);background:var(--card,#1b1b1b);color:var(--txt,#f2f2f2);font:inherit;font-size:17px;cursor:pointer}
    #mkSenhaDlg button.ok{background:var(--acc,#ffb347);color:var(--on-acc,#111);border-color:var(--acc,#ffb347);font-weight:600}
    #mkSenhaDlg button:disabled{opacity:.5}
    #mkSenhaDlg .erro{color:var(--bad,#ff8a80);min-height:20px;margin-top:8px;font-size:14px}
    #mkSenhaDlg .certo{color:var(--ok,#7ddc8a);min-height:20px;margin-top:8px;font-size:14px}`;

  function abrirSenha() {
    let d = document.getElementById('mkSenhaDlg');
    if (!d) {
      d = document.createElement('dialog'); d.id = 'mkSenhaDlg';
      const h = document.createElement('h3'); h.textContent = 'Trocar minha senha';
      const rotulos = [['mkSenhaAtual', 'Senha atual', 'current-password'], ['mkSenhaNova', 'Senha nova (mínimo 6 letras ou números)', 'new-password'], ['mkSenhaRep', 'Repita a senha nova', 'new-password']];
      d.append(h);
      for (const [id, txt, ac] of rotulos) {
        const l = document.createElement('label'); l.htmlFor = id; l.textContent = txt;
        const i = document.createElement('input'); i.id = id; i.type = 'password'; i.autocomplete = ac;
        d.append(l, i);
      }
      const erro = document.createElement('div'); erro.className = 'erro'; erro.id = 'mkSenhaErro';
      const bots = document.createElement('div'); bots.className = 'bots';
      const cancela = document.createElement('button'); cancela.type = 'button'; cancela.textContent = 'Cancelar';
      cancela.onclick = () => d.close();
      const ok = document.createElement('button'); ok.type = 'button'; ok.className = 'ok'; ok.id = 'mkSenhaOk'; ok.textContent = 'Salvar nova senha';
      ok.onclick = async () => {
        const atual = d.querySelector('#mkSenhaAtual').value, nova = d.querySelector('#mkSenhaNova').value, rep = d.querySelector('#mkSenhaRep').value;
        const msg = d.querySelector('#mkSenhaErro'); msg.className = 'erro';
        if (!atual) { msg.textContent = 'Digite a senha atual.'; return; }
        if (nova.length < 6) { msg.textContent = 'A senha nova precisa ter pelo menos 6 caracteres.'; return; }
        if (nova !== rep) { msg.textContent = 'As duas senhas novas não são iguais.'; return; }
        ok.disabled = true; msg.textContent = '';
        try {
          const r = await fetch('/api/auth/trocar-senha', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + window.Mukifo.token() },
            body: JSON.stringify({ senhaAtual: atual, senhaNova: nova }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.erro || 'Não foi possível trocar a senha.');
          msg.className = 'certo'; msg.textContent = 'Senha trocada. Use a nova na próxima vez que entrar.';
          d.querySelectorAll('input').forEach((i) => { i.value = ''; });
          setTimeout(() => d.close(), 1500);
        } catch (e) { msg.textContent = e.message; }
        ok.disabled = false;
      };
      bots.append(cancela, ok);
      d.append(erro, bots);
      d.addEventListener('close', () => { d.querySelectorAll('input').forEach((i) => { i.value = ''; }); });
      document.body.appendChild(d);
    }
    d.querySelector('#mkSenhaErro').textContent = '';
    d.querySelector('#mkSenhaErro').className = 'erro';
    d.showModal();
    d.querySelector('#mkSenhaAtual').focus();
  }

  async function sair() {
    const tk = window.Mukifo?.token?.() || '';
    if (window.Mukifo?.sair) return window.Mukifo.sair();
    try { await fetch('/api/auth/sair', { method: 'POST', headers: { authorization: 'Bearer ' + tk } }); } catch {}
    try { localStorage.removeItem('mukifo_sessao'); } catch {}
    location.href = '/entrar.html';
  }

  /** Aviso de e-mail ainda não confirmado. Pode fechar: fica fechado até a aba ser fechada. Não bloqueia nada. */
  function avisoEmail(u, tk) {
    let fechado = false;
    try { fechado = sessionStorage.getItem('mkConfirmaOculto') === '1'; } catch {}
    if (u.emailConfirmado !== false || fechado || document.getElementById('mkConfirma')) return;
    const a = document.createElement('div'); a.id = 'mkConfirma'; a.setAttribute('role', 'status');
    a.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 12px;background:#fff6c2;color:#3b2f00;font:16px/1.4 system-ui,sans-serif';
    const txt = document.createElement('span'); txt.style.flex = '1'; txt.textContent = 'Confirme seu e-mail (enviamos um link para você). ';
    const botao = (rotulo) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = rotulo; x.style.cssText = 'min-height:40px;padding:0 12px;border-radius:10px;border:1px solid #8a7a2a;background:#fff;color:#3b2f00;font:inherit;cursor:pointer'; return x; };
    const reenviar = botao('Reenviar');
    reenviar.onclick = async () => {
      try {
        const r = await fetch('/api/auth/email/reenviar', { method: 'POST', headers: { authorization: 'Bearer ' + tk } });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.erro || 'Não consegui reenviar.');
        txt.textContent = 'Link enviado. Confira a caixa de entrada e o spam. ';
      } catch (e) { txt.textContent = e.message + ' '; }
    };
    const fecha = botao('Fechar');
    fecha.onclick = () => { try { sessionStorage.setItem('mkConfirmaOculto', '1'); } catch {} a.remove(); };
    a.append(txt, reenviar, fecha);
    document.getElementById('mkBarra')?.after(a);
  }

  /** Barra fina no topo: Início, quem é, Minha senha e Sair. Não duplica. */
  async function barra() {
    if (barraFeita || document.getElementById('mkBarra')) return;
    barraFeita = true;
    if (!document.getElementById('mkEstilo')) { const st = document.createElement('style'); st.id = 'mkEstilo'; st.textContent = estilo; document.head.appendChild(st); }
    const b = document.createElement('nav'); b.id = 'mkBarra'; b.setAttribute('aria-label', 'Menu do sistema');
    const menuBt = document.createElement('button'); menuBt.type = 'button'; menuBt.id = 'mkMenuBt'; menuBt.textContent = '☰ Menu'; menuBt.setAttribute('aria-expanded', 'false'); menuBt.setAttribute('aria-controls', 'mkGaveta');
    const G = gaveta(); G.aoMudar((v) => menuBt.setAttribute('aria-expanded', String(v)));
    menuBt.onclick = () => G.abrir(!G.aberta());
    const inicio = document.createElement('a'); inicio.href = '/inicio.html'; inicio.textContent = '← Início';
    const quem = document.createElement('span'); quem.className = 'quem';
    const senha = document.createElement('button'); senha.type = 'button'; senha.textContent = '🔑 Minha senha'; senha.onclick = abrirSenha;
    const saida = document.createElement('button'); saida.type = 'button'; saida.className = 'sair'; saida.textContent = 'Sair'; saida.onclick = sair;
    b.append(menuBt, inicio, quem, senha, saida);
    document.body.prepend(b);
    try {
      const u = await eu();
      if (u) {
        const nome = document.createElement('b'); nome.textContent = u.nome || '';
        const cargo = cargoDe(u);
        quem.append(nome);
        if (cargo) quem.append(' · ' + cargo);
        avisoEmail(u, window.Mukifo?.token?.() || '');
      }
    } catch {}
  }

  let G = null;
  /** O menu (uma só vez por página): painel largo com um grupo por coluna (nome em cima, telas embaixo); no celular as colunas se empilham. */
  function gaveta() {
    if (G) return G;
    if (!document.getElementById('mkEstilo')) { const st = document.createElement('style'); st.id = 'mkEstilo'; st.textContent = estilo; document.head.appendChild(st); }
    const el = document.createElement('aside'); el.id = 'mkGaveta'; el.setAttribute('aria-label', 'Menu com todas as telas'); el.inert = true;
    const veu = document.createElement('div'); veu.id = 'mkVeu';
    const ouvintes = []; let aberta = false, montada = false;
    const montar = async () => {
      if (montada) return; montada = true;
      const h = document.createElement('h3'); h.textContent = '☰ Menu'; el.append(h);
      try {
        const u = await eu(); if (!u) return;
        const lista = permitidos(u), usados = new Set(), aqui = location.pathname + location.hash;
        const link = (it) => { usados.add(it.href); const a = document.createElement('a'); a.href = it.href; if (aqui === it.href || location.pathname === it.href) a.className = 'atual';
          const em = document.createElement('span'); em.className = 'em'; em.textContent = it.emoji; const tx = document.createElement('span'); tx.textContent = it.rotulo.replace(/^\S+\s/, ''); a.append(em, tx); return a; };
        const grupos = GRUPOS.map(([nome, hrefs]) => [nome, hrefs.map((x) => lista.find((i) => i.href === x)).filter(Boolean)]);
        const resto = lista.filter((i) => !GRUPOS.some(([, hs]) => hs.includes(i.href)));
        if (resto.length) grupos.push(['Outras', resto]);
        // Painel largo: cada grupo é uma coluna, com o nome do grupo em cima e as telas embaixo.
        const grade = document.createElement('div'); grade.className = 'grade';
        for (const [nome, itens] of grupos) { if (!itens.length) continue;
          const d = document.createElement('section'); d.className = 'grupo'; const t = document.createElement('h4'); t.textContent = nome; d.append(t); itens.forEach((it) => d.append(link(it))); grade.append(d); }
        el.append(grade);
        const rod = document.createElement('div'); rod.className = 'rodape';
        const ini = document.createElement('a'); ini.href = '/inicio.html'; ini.textContent = '🏠 Início';
        const sn = document.createElement('button'); sn.type = 'button'; sn.textContent = '🔑 Minha senha'; sn.onclick = () => { abrir(false); abrirSenha(); };
        const sa = document.createElement('button'); sa.type = 'button'; sa.className = 'sair'; sa.textContent = 'Sair'; sa.onclick = sair;
        const quem = document.createElement('div'); quem.className = 'mut'; quem.style.cssText = 'color:var(--mut,#a8a8a8);font-size:14px;margin:0 6px 4px'; quem.textContent = (u.nome || '') + (cargoDe(u) ? ' · ' + cargoDe(u) : '');
        rod.append(ini, sn, sa); el.append(quem, rod);
      } catch {}
    };
    const abrir = (v) => { aberta = v; el.classList.toggle('aberta', v); veu.classList.toggle('aberta', v); el.inert = !v; ouvintes.forEach((f) => f(v)); if (v) { montar().then(() => el.querySelector('a')?.focus()); } };
    veu.onclick = () => abrir(false);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aberta) abrir(false); });
    document.body.append(veu, el);
    G = { abrir, aberta: () => aberta, aoMudar: (f) => ouvintes.push(f) };
    return G;
  }

  /** Botão "☰ Menu" flutuante, em qualquer tela da equipe. Dá para arrastar; a posição fica guardada neste aparelho. */
  function flutuante() {
    if (document.getElementById('mkFab') || !window.Mukifo?.token?.()) return;
    if (!document.getElementById('mkEstilo')) { const st = document.createElement('style'); st.id = 'mkEstilo'; st.textContent = estilo; document.head.appendChild(st); }
    const g = gaveta(), f = document.createElement('button'); f.id = 'mkFab'; f.type = 'button'; f.textContent = '☰ Menu'; f.setAttribute('aria-label', 'Abrir o menu com todas as telas');
    try { const p = JSON.parse(localStorage.getItem('mukifo_fab') || 'null'); if (p) { f.style.left = Math.max(0, Math.min(p.x, innerWidth - 110)) + 'px'; f.style.top = Math.max(0, Math.min(p.y, innerHeight - 60)) + 'px'; f.style.right = 'auto'; } } catch {}
    let x0, y0, l0, t0, moveu = false;
    f.addEventListener('pointerdown', (e) => { const r = f.getBoundingClientRect(); x0 = e.clientX; y0 = e.clientY; l0 = r.left; t0 = r.top; moveu = false; f.setPointerCapture(e.pointerId); });
    f.addEventListener('pointermove', (e) => { if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; if (!moveu && Math.hypot(dx, dy) < 8) return; moveu = true;
      f.style.right = 'auto'; f.style.left = Math.max(0, Math.min(l0 + dx, innerWidth - f.offsetWidth)) + 'px'; f.style.top = Math.max(0, Math.min(t0 + dy, innerHeight - f.offsetHeight)) + 'px'; });
    f.addEventListener('pointerup', () => { if (x0 == null) return; x0 = null; if (moveu) { try { localStorage.setItem('mukifo_fab', JSON.stringify({ x: parseInt(f.style.left), y: parseInt(f.style.top) })); } catch {} } else g.abrir(true); });
    f.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); g.abrir(true); } });
    g.aoMudar((v) => { f.style.visibility = v ? 'hidden' : 'visible'; });
    document.body.append(f);
  }
  const ligarFlutuante = () => { if (STAFF.includes(location.pathname)) flutuante(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligarFlutuante); else ligarFlutuante();

  return { ITENS, GRUPOS, permitidos, eu, barra, cargoDe, flutuante };
})();
