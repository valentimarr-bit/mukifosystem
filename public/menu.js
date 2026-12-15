// Menu único do Mukifo: a lista de telas de cada pessoa, a barra do topo e a troca de senha.
// Depende de /entrar.js (window.Mukifo) e /tema.js. Uso: const u = await Menu.eu(); Menu.permitidos(u); Menu.barra();
window.Menu = (() => {
  // modulos vazio = todos. Se a tela pede mais de um módulo, basta ter um deles.
  const ITENS = [
    { rotulo: '🍸 BALCÃO', emoji: '🍸', href: '/venda.html', modulos: ['venda'] },
    { rotulo: '🪑 Salão (mesas)', emoji: '🪑', href: '/salao.html', modulos: ['salao'] },
    { rotulo: '👨‍🍳 KDS', emoji: '👨‍🍳', href: '/producao.html', modulos: ['producao'] },
    { rotulo: '🖨️ Impressora', emoji: '🖨️', href: '/impressao.html', modulos: ['producao', 'venda'] },
    { rotulo: '📺 Painel de senhas (TV)', emoji: '📺', href: '/telao.html', modulos: ['producao', 'venda'] },
    { rotulo: '✅ Tarefas e produções', emoji: '✅', href: '/atividades.html', modulos: ['atividades', 'producao'] },
    { rotulo: '🛵 Plataformas de delivery', emoji: '🛵', href: '/canais.html', modulos: ['venda'] },
    { rotulo: '🛒 Lista de compras', emoji: '🛒', href: '/compras/', modulos: ['registrar', 'recomendado'] },
    { rotulo: '📦 Estoque', emoji: '📦', href: '/gestao.html#estoque', modulos: ['estoque'] },
    { rotulo: '🥕 Ingredientes e insumos', emoji: '🥕', href: '/gestao.html#ingredientes', modulos: ['estoque'] },
    { rotulo: '📋 Ficha técnica', emoji: '📋', href: '/gestao.html#fichas', modulos: ['produtos'] },
    { rotulo: '📝 Registrar compra ou contagem', emoji: '📝', href: '/gestao.html#registrar', modulos: ['registrar'] },
    { rotulo: '📋 Recomendação (previsão)', emoji: '📋', href: '/gestao.html#lista', modulos: ['recomendado'] },
    { rotulo: '🗑️ Perdas', emoji: '🗑️', href: '/gestao.html#perdas', modulos: ['estoque'] },
    { rotulo: '🚚 Fornecedores', emoji: '🚚', href: '/gestao.html#fornecedores', modulos: ['fornecedores'] },
    { rotulo: '🍹 Produtos e lucro', emoji: '🍹', href: '/gestao.html#produtos', modulos: ['produtos'] },
    { rotulo: '🧩 Combos', emoji: '🧩', href: '/gestao.html#combos', modulos: ['combos'] },
    { rotulo: '➕ Adicionais', emoji: '➕', href: '/gestao.html#adicionais', modulos: ['produtos'] },
    { rotulo: '📷 Fotos', emoji: '📷', href: '/gestao.html#fotos', modulos: ['fotos'] },
    { rotulo: '🏅 Níveis dos clientes', emoji: '🏅', href: '/gestao.html#alertas', modulos: ['niveis'] },
    { rotulo: '💵 Caixa do dia', emoji: '💵', href: '/gestao.html#financeiro', modulos: ['caixa'] },
    { rotulo: '📥 Importar planilhas', emoji: '📥', href: '/gestao.html#planilhas', modulos: ['excel'] },
    { rotulo: '📊 Relatórios e financeiro', emoji: '📊', href: '/gestao.html#desempenho', modulos: ['desempenho', 'financeiro'] },
    { rotulo: '👥 Clientes', emoji: '👥', href: '/gestao.html#clientes', modulos: ['clientes'] },
    { rotulo: '💳 Pix e pagamentos', emoji: '💳', href: '/pix.html', modulos: ['financeiro'] },
    { rotulo: '🧾 Notas fiscais', emoji: '🧾', href: '/fiscal.html', modulos: ['financeiro'] },
    { rotulo: '🎱 Mesas de sinuca', emoji: '🎱', href: '/mesas.html', modulos: ['campeonato'] },
    { rotulo: '🏆 Campeonato', emoji: '🏆', href: '/torneio.html', modulos: ['campeonato'] },
    { rotulo: '🎮 Sinuquinha (joguinho)', emoji: '🎮', href: '/sinuquinha.html', modulos: [] },
    { rotulo: '📈 Vendas por período', emoji: '📈', href: '/relatorios.html#vendas', modulos: ['desempenho', 'financeiro'] },
    { rotulo: '🍹 Itens vendidos', emoji: '🍹', href: '/relatorios.html#produtos', modulos: ['desempenho', 'financeiro'] },
    { rotulo: '🧭 Relatório gerencial', emoji: '🧭', href: '/relatorios.html#gerencial', modulos: ['desempenho', 'financeiro'] },
    { rotulo: '⚙️ Configurações', emoji: '⚙️', href: '/gestao.html#sistema', modulos: ['estoque', 'recomendado', 'produtos', 'combos', 'fotos', 'niveis', 'registrar', 'fornecedores', 'caixa', 'clientes', 'desempenho', 'financeiro', 'excel'] },
    { rotulo: '📖 Manual', emoji: '📖', href: '/manual.html', modulos: [] },
  ];
  // Só o Dono vê esta tela, além de tudo.
  const AUDITORIA = { rotulo: '🕵️ Atividades (registro)', emoji: '🕵️', href: '/gestao.html#auditoria', modulos: [] };
  const PESSOAS = { rotulo: '👤 Pessoas e permissões', emoji: '👤', href: '/gestao.html#conta', modulos: [] };
  // Categorias do menu (tudo aparece aberto, separado por categoria). Tela que não estiver aqui cai em "Outras".
  const GRUPOS = [
    ['🍸 Vender', ['/venda.html', '/salao.html', '/producao.html', '/canais.html', '/impressao.html', '/telao.html']],
    ['📦 Estoque e compras', ['/gestao.html#estoque', '/gestao.html#ingredientes', '/gestao.html#fichas', '/gestao.html#registrar', '/gestao.html#lista', '/compras/', '/gestao.html#perdas', '/gestao.html#fornecedores', '/atividades.html']],
    ['🍹 Cardápio', ['/gestao.html#produtos', '/gestao.html#combos', '/gestao.html#adicionais', '/gestao.html#fotos']],
    ['🗂️ Administrativo', ['/relatorios.html#produtos', '/relatorios.html#vendas', '/gestao.html#financeiro', '/gestao.html#clientes', '/relatorios.html#gerencial', '/gestao.html#planilhas', '/gestao.html#alertas']],
    ['💰 Dinheiro', ['/gestao.html#desempenho', '/pix.html', '/fiscal.html']],
    ['🎱 Jogos', ['/mesas.html', '/torneio.html', '/sinuquinha.html']],
    ['⚙️ Sistema', ['/gestao.html#sistema', '/manual.html', '/gestao.html#auditoria', '/gestao.html#conta']],
  ];
  const CARGO = { superadmin: 'Superadmin', gerente: 'Gestor', atendente: 'Caixa', operacional: 'Operacional' };

  const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // Favoritos e histórico: guardados só neste aparelho (localStorage); se o navegador não deixar, o menu segue sem eles.
  const ler = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } };
  const favoritos = () => ler('mkFavoritos'), historico = () => ler('mkHistorico');
  const alternarFavorito = (h) => { const f = favoritos(); gravar('mkFavoritos', f.includes(h) ? f.filter((x) => x !== h) : [...f, h]); };
  /** Guarda a página aberta no histórico (as 8 últimas, sem repetir). Só telas que estão no menu. */
  const lembrar = () => { const h = location.pathname + location.hash, ok = ITENS.some((i) => i.href === h) || h === '/gestao.html#conta'; if (ok) gravar('mkHistorico', [h, ...historico().filter((x) => x !== h)].slice(0, 8)); };

  let cache = null;   // usuário já buscado nesta página
  let barraFeita = false;

  /** Nome do cargo para mostrar: o que o servidor mandar, ou o do papel. */
  const cargoDe = (u) => u?.cargo || CARGO[u?.papel] || '';

  /** Telas que este usuário pode abrir, na ordem do menu. */
  function permitidos(u) {
    if (!u) return [];
    if (u.papel === 'superadmin') return [...ITENS, AUDITORIA, PESSOAS];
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
    #mkGaveta{position:fixed;inset:var(--mk-topo,0px) auto 0 0;width:min(96vw,960px);z-index:950;background:var(--card,#1b1b1b);color:var(--txt,#f2f2f2);border-right:1px solid var(--line,#2c2c2c);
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
    .mk-aberto #mkBarra{z-index:960} .mk-aberto #mkMenuBt{background:var(--acc,#ffb347);color:var(--on-acc,#000);border-color:var(--acc,#ffb347);font-weight:800}
    #mkGaveta.sob-barra>h3{display:none}
    /* Computador: tudo numa tela só, sem rolar (grupos lado a lado, itens mais baixos). No celular as colunas empilham e o menu rola. */
    @media (min-width:900px){#mkGaveta{width:min(98vw,1400px);padding:10px 12px 12px;bottom:auto;max-height:calc(100vh - var(--mk-topo,0px));border-bottom-right-radius:16px;border-bottom:1px solid var(--line,#2c2c2c)}
      #mkGaveta .grade{grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:10px}
      #mkGaveta .grupo{padding:4px 4px 6px} #mkGaveta .grupo h4{font-size:19px;padding:7px 10px;margin-bottom:4px}
      #mkGaveta .grupo a{min-height:40px;font-size:15px;gap:8px;padding:0 8px;margin-bottom:2px} #mkGaveta .em{font-size:20px;width:24px}
      #mkGaveta .rodape{grid-template-columns:repeat(4,max-content);justify-content:end;margin-top:8px;padding-top:8px}
      #mkGaveta .rodape button,#mkGaveta .rodape a{min-height:40px;padding:0 16px;font-size:15px}}
    @media print{#mkBarra,#mkGaveta,#mkVeu{display:none!important}}
    #mkSenhaDlg{border:none;border-radius:16px;background:var(--card,#1b1b1b);color:var(--txt,#f2f2f2);width:min(92vw,420px);padding:20px}
    #mkSenhaDlg::backdrop{background:#000c} #mkSenhaDlg h3{margin:0 0 8px}
    #mkSenhaDlg label{display:block;margin:12px 0 4px;color:var(--mut,#a8a8a8);font-size:14px}
    #mkSenhaDlg input{width:100%;min-height:50px;font-size:18px;padding:8px 12px;border-radius:10px;border:1px solid var(--line,#2c2c2c);background:var(--input,#111);color:var(--txt,#f2f2f2);box-sizing:border-box}
    #mkSenhaDlg .bots{display:flex;gap:10px;margin-top:16px}
    #mkSenhaDlg button{flex:1;min-height:52px;border-radius:12px;border:1px solid var(--line,#2c2c2c);background:var(--card,#1b1b1b);color:var(--txt,#f2f2f2);font:inherit;font-size:17px;cursor:pointer}
    #mkSenhaDlg button.ok{background:var(--acc,#ffb347);color:var(--on-acc,#111);border-color:var(--acc,#ffb347);font-weight:600}
    #mkSenhaDlg button:disabled{opacity:.5}
    #mkSenhaDlg .erro{color:var(--bad,#ff8a80);min-height:20px;margin-top:8px;font-size:14px}
    #mkSenhaDlg .certo{color:var(--ok,#7ddc8a);min-height:20px;margin-top:8px;font-size:14px}
    #mkBusca{width:100%;min-height:50px;font-size:18px;padding:8px 14px;border-radius:12px;border:1px solid var(--line,#2c2c2c);background:var(--input,#111);color:var(--txt,#f2f2f2);box-sizing:border-box;margin:0 0 12px}
    #mkGaveta .corpo{display:grid;grid-template-columns:1fr;gap:12px} #mkGaveta .lateral h4{margin:10px 6px 4px;font-size:16px;color:var(--acc,#ffb347)} #mkGaveta .lateral .dica{margin:0 6px;font-size:13px;color:var(--mut,#a8a8a8)}
    #mkGaveta .linha{display:flex;align-items:center} #mkGaveta .linha a{flex:1;min-width:0} #mkGaveta .linha .fav{flex:0 0 auto;min-height:40px;min-width:40px;border:0;background:none;color:var(--mut,#a8a8a8);font-size:20px;cursor:pointer;border-radius:10px}
    #mkGaveta .linha .fav.on{color:var(--acc,#ffb347)} #mkGaveta .nada{margin:8px 6px;color:var(--mut,#a8a8a8)}
    @media (min-width:900px){#mkGaveta .corpo{grid-template-columns:210px 1fr}}`;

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
    G.aoMudar((v) => { menuBt.textContent = v ? '✕ Fechar menu' : '☰ Menu'; });
    const inicio = document.createElement('a'); inicio.href = '/inicio.html'; inicio.textContent = '← Início';
    const quem = document.createElement('span'); quem.className = 'quem';
    const senha = document.createElement('button'); senha.type = 'button'; senha.textContent = '🔑 Minha senha'; senha.onclick = abrirSenha;
    const saida = document.createElement('button'); saida.type = 'button'; saida.className = 'sair'; saida.textContent = 'Sair'; saida.onclick = sair;
    b.append(menuBt, inicio, quem, senha, saida);
    document.body.prepend(b);
    // Tela com o corpo em flex/grid centralizado (Tap, Confirmar e-mail): a barra não pode virar item do meio da tela. Fica presa em cima, à esquerda.
    const disp = getComputedStyle(document.body).display;
    if (/flex|grid/.test(disp)) {
      b.style.cssText += ';position:fixed;top:0;left:0;right:0';
      const ajustar = () => { document.body.style.paddingTop = b.offsetHeight + 8 + 'px'; };
      ajustar(); addEventListener('resize', ajustar);
    }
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
          const em = document.createElement('span'); em.className = 'em'; em.textContent = it.emoji; const tx = document.createElement('span'); tx.textContent = it.rotulo.replace(/^\S+\s/, ''); a.append(em, tx);
          a.addEventListener('click', () => { if (new URL(a.href).pathname === location.pathname) G.abrir(false); });   // mesma página (só muda o #aba): fecha o menu
          return a; };
        const grupos = GRUPOS.map(([nome, hrefs]) => [nome, hrefs.map((x) => lista.find((i) => i.href === x)).filter(Boolean)]);
        const resto = lista.filter((i) => !GRUPOS.some(([, hs]) => hs.includes(i.href)));
        if (resto.length) grupos.push(['Outras', resto]);
        const todos = grupos.flatMap(([, it]) => it);
        // Busca no topo (pelo nome da página ou da categoria), favoritos (★) e histórico na lateral, colunas por categoria.
        const busca = document.createElement('input'); busca.id = 'mkBusca'; busca.type = 'search'; busca.autocomplete = 'off'; busca.placeholder = innerWidth < 520 ? 'Procurar página…' : 'Procure uma página pelo nome ou categoria'; busca.setAttribute('aria-label', 'Procurar página');
        const corpo = document.createElement('div'); corpo.className = 'corpo';
        const lateral = document.createElement('div'); lateral.className = 'lateral';
        const grade = document.createElement('div'); grade.className = 'grade';
        const linha = (it) => { const l = document.createElement('div'); l.className = 'linha'; l.append(link(it));
          const f = document.createElement('button'); f.type = 'button'; const on = favoritos().includes(it.href); f.className = 'fav' + (on ? ' on' : ''); f.textContent = on ? '★' : '☆';
          f.title = on ? 'Tirar dos favoritos' : 'Fixar nos favoritos'; f.setAttribute('aria-label', f.title); f.onclick = () => { alternarFavorito(it.href); desenhar(); busca.focus(); }; l.append(f); return l; };
        const desenhar = () => {
          const q = semAcento(busca.value.trim());
          grade.replaceChildren(); lateral.replaceChildren();
          let achou = 0;
          for (const [nome, itens] of grupos) {
            const casa = q && semAcento(nome).includes(q);
            const vis = itens.filter((it) => !q || casa || semAcento(it.rotulo).includes(q)); if (!vis.length) continue; achou += vis.length;
            const d = document.createElement('section'); d.className = 'grupo'; const t = document.createElement('h4'); t.textContent = nome; d.append(t); vis.forEach((it) => d.append(linha(it))); grade.append(d);
          }
          if (!achou) { const n = document.createElement('p'); n.className = 'nada'; n.textContent = 'Nenhuma página encontrada.'; grade.append(n); }
          const bloco = (titulo, hrefs, vazio) => { const h = document.createElement('h4'); h.textContent = titulo; lateral.append(h);
            const its = hrefs.map((x) => todos.find((i) => i.href === x)).filter(Boolean);
            if (!its.length) { const p = document.createElement('p'); p.className = 'dica'; p.textContent = vazio; lateral.append(p); } else its.forEach((it) => lateral.append(link(it))); };
          bloco('★ Favoritos', favoritos(), 'Toque na ☆ de uma página para fixar aqui.');
          bloco('🕘 Histórico', historico().filter((h) => h !== (location.pathname + location.hash)).slice(0, 5), 'As últimas páginas que você abriu aparecem aqui.');
        };
        busca.oninput = desenhar;
        busca.onkeydown = (e) => { if (e.key === 'Enter') { const a = grade.querySelector('.grupo a'); if (a) { e.preventDefault(); a.click(); } } };
        el.append(busca); corpo.append(lateral, grade); el.append(corpo); desenhar();
        const rod = document.createElement('div'); rod.className = 'rodape';
        const ini = document.createElement('a'); ini.href = '/inicio.html'; ini.textContent = '🏠 Início';
        const sn = document.createElement('button'); sn.type = 'button'; sn.textContent = '🔑 Minha senha'; sn.onclick = () => { abrir(false); abrirSenha(); };
        const vi = document.createElement('button'); vi.type = 'button'; vi.textContent = '🎨 Visual'; vi.onclick = () => { abrir(false); window.Tema?.painel?.(); };   // o antigo botão 🎨 flutuante mora aqui agora
        const sa = document.createElement('button'); sa.type = 'button'; sa.className = 'sair'; sa.textContent = 'Sair'; sa.onclick = sair;
        const quem = document.createElement('div'); quem.className = 'mut'; quem.style.cssText = 'color:var(--mut,#a8a8a8);font-size:14px;margin:0 6px 4px'; quem.textContent = (u.nome || '') + (cargoDe(u) ? ' · ' + cargoDe(u) : '');
        rod.append(ini, sn, vi, sa); el.append(quem, rod);
      } catch {}
    };
    // O painel abre ABAIXO da barra e a barra fica por cima do véu: o mesmo botão ☰ Menu fecha.
    const abrir = (v) => { const b = document.getElementById('mkBarra'); el.classList.toggle('sob-barra', !!b);
      // A barra muda de altura quando o botão vira "✕ Fechar menu" (no celular ela quebra em outra linha): mede de novo depois que o texto trocou.
      const medir = () => { if (b) el.style.setProperty('--mk-topo', Math.max(0, Math.round(b.getBoundingClientRect().bottom)) + 'px'); };
      if (v) { medir(); requestAnimationFrame(() => requestAnimationFrame(medir)); }
      document.documentElement.classList.toggle('mk-aberto', v); aberta = v; el.classList.toggle('aberta', v); veu.classList.toggle('aberta', v); el.inert = !v; ouvintes.forEach((f) => f(v)); if (v) { montar().then(() => el.querySelector('a')?.focus()); } };
    veu.onclick = () => abrir(false);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aberta) abrir(false); });
    document.body.append(veu, el);
    G = { abrir, aberta: () => aberta, aoMudar: (f) => ouvintes.push(f) };
    return G;
  }

  // Só existe o menu de cima, à esquerda (☰ Menu abre a gaveta). Nada de botão flutuante (pedido do dono).
  // Toda tela com login da equipe ganha a barra, mesmo as que não a chamam (Telão, Placar, Campeonato, Manual…).
  const ligarBarra = () => { if (window.Mukifo?.token?.()) barra(); };
  // Se o navegador ainda tiver um script antigo guardado, os botões flutuantes antigos (☰ redondo e 🎨) são tirados na hora.
  const VELHOS = '#mkFab,#mkBtnVisual';
  const varrer = () => document.querySelectorAll(VELHOS).forEach((el) => el.remove());
  const vigiar = () => { varrer(); try { new MutationObserver(varrer).observe(document.body, { childList: true }); } catch { /* sem observador: a varrida inicial basta */ } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { ligarBarra(); vigiar(); }); else { ligarBarra(); vigiar(); }

  lembrar(); window.addEventListener('hashchange', lembrar);
  return { ITENS, GRUPOS, permitidos, eu, barra, cargoDe };
})();
