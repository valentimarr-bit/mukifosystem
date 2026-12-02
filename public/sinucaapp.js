// Modo "app da sinuca" (/sinuca-app): quem entra pelo link separado só anda entre as telas da sinuca.
// Carregue depois de entrar.js/menu.js (quando houver) e antes do script da página.
// Ativo com ?app=sinuca na URL ou quando a aba já veio do /sinuca-app (sessionStorage).
// No modo app: barra própria no topo, links para fora (cardápio etc.) viram "Início da sinuca",
// e nas telas do Diretor (torneio, mesas) o login usado é a conta do cliente (X-Sessao-Cliente), nunca o da equipe.
// O servidor confere tudo de novo (src/diretor_sinuca.js): esconder aqui é só conforto.
(function () {
  const q = new URLSearchParams(location.search);
  let ativo = q.get('app') === 'sinuca' || /^\/sinuca-app(\.html)?$/.test(location.pathname);
  // Telas do Diretor (torneio, mesas) só entram no modo app com ?app=sinuca: a equipe usa as mesmas telas com o próprio login.
  const telaDiretor = /^\/(torneio|mesas)(\.html)?$/.test(location.pathname);
  try { if (ativo) sessionStorage.setItem('mukifo_app', 'sinuca'); else if (!telaDiretor) ativo = sessionStorage.getItem('mukifo_app') === 'sinuca'; } catch { /* navegador sem armazenamento */ }
  const conta = () => { try { return JSON.parse(localStorage.getItem('mukifo_conta') || 'null'); } catch { return null; } };
  const diretor = () => { try { return sessionStorage.getItem('mukifo_app_diretor') === '1'; } catch { return false; } };
  window.SinucaApp = { ativo, conta, diretor, refazer: () => {} };
  if (!ativo) return;

  const PERMITIDAS = ['/sinuca-app', '/campeonato', '/sinuca', '/placar', '/torneio', '/mesas', '/termos', '/privacidade'];
  const caminho = (href) => { try { const u = new URL(href, location.href); return u.origin === location.origin ? u.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/' : null; } catch { return null; } };
  const comApp = (c) => (c === '/sinuca-app' ? c : `${c}?app=sinuca`);

  // Telas do Diretor: troca o login da equipe pela conta do cliente.
  const tok = conta()?.token || '';
  window.Mukifo = Object.assign({}, window.Mukifo, {
    token: () => tok,
    usuario: () => null,
    pedir: () => { location.href = '/sinuca-app'; },
  });
  window.Menu = undefined;   // nada do menu da gestão
  const fetchOriginal = window.fetch.bind(window);
  window.fetch = (url, op = {}) => {
    const h = new Headers(op.headers || {});
    if (h.get('authorization')) { h.delete('authorization'); if (tok) h.set('X-Sessao-Cliente', tok); }
    return fetchOriginal(url, { ...op, headers: h });
  };

  function arrumarLinks(raiz) {
    raiz.querySelectorAll('a[href]').forEach((a) => {
      if (a.dataset.appOk) return; a.dataset.appOk = '1';
      const c = caminho(a.getAttribute('href'));
      if (c === null) return;   // link externo (ex.: Google): fica como está
      const base = PERMITIDAS.find((p) => c === p);
      if (base) { a.href = comApp(base); a.removeAttribute('target'); }
      else { a.href = '/sinuca-app'; if (/card[aá]pio|🍸/i.test(a.textContent)) a.hidden = true; }
    });
  }

  function barra() {
    if (document.getElementById('sinucaAppBarra')) return;
    const d = diretor(), aqui = caminho(location.href);
    const itens = [['/sinuca-app', '🏠 Início'], ['/campeonato', '🏆 Campeonato'], ['/sinuca', '⏱ Fila'], ['/placar', '🏅 Ranking'],
      ...(d ? [['/torneio', '🛠 Mesa do campeonato'], ['/mesas', '🛠 Mesas e fila']] : [])];
    const n = document.createElement('nav'); n.id = 'sinucaAppBarra';
    n.style.cssText = 'display:flex;gap:6px;overflow-x:auto;padding:8px 10px;background:var(--hdr,#000);border-bottom:1px solid var(--line,#333);position:sticky;top:0;z-index:20';
    n.innerHTML = itens.map(([c, t]) => `<a data-app-ok="1" href="${comApp(c)}" style="flex:none;white-space:nowrap;text-decoration:none;color:${c === aqui ? 'var(--on-acc,#111)' : 'var(--txt,#fff)'};background:${c === aqui ? 'var(--acc,#ffb347)' : 'var(--card,#1b1b1b)'};border:1px solid var(--line,#333);border-radius:10px;padding:10px 12px;font:600 15px system-ui,sans-serif">${t}</a>`).join('');
    document.body.prepend(n);
    // header da página continua (título), mas os links dele passam pelo filtro
    document.querySelectorAll('header').forEach((h) => { h.style.top = '0'; h.style.position = 'static'; });
  }

  window.SinucaApp.refazer = () => { document.getElementById('sinucaAppBarra')?.remove(); barra(); };

  function iniciar() {
    barra(); arrumarLinks(document);
    new MutationObserver(() => arrumarLinks(document)).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
