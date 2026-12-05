// Ajudas comuns das telas de operação: altura do cabeçalho (para o que fica grudado embaixo dele) e quadro de confirmação.
window.Ui = (() => {
  const medir = () => { const h = document.querySelector('header'); if (h) document.documentElement.style.setProperty('--hh', h.offsetHeight + 'px'); };
  const iniciar = () => { medir(); const h = document.querySelector('header'); if (h && window.ResizeObserver) new ResizeObserver(medir).observe(h); addEventListener('resize', medir); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
  /** Pergunta com dois botões grandes. Devolve true se tocou no principal. */
  const confirmar = (titulo, texto, ok = 'Confirmar', perigo = false) => new Promise((resolve) => {
    const d = document.createElement('dialog'); d.className = 'confirma';
    d.innerHTML = '<h2></h2><p></p><div class="confirma-acoes"><button data-ok type="button"></button><button class="sec" data-no type="button">Voltar</button></div>';
    d.querySelector('h2').textContent = titulo; d.querySelector('p').textContent = texto || '';
    const b = d.querySelector('[data-ok]'); b.textContent = ok; if (perigo) b.classList.add('perigo');
    let r = false; b.onclick = () => { r = true; d.close(); }; d.querySelector('[data-no]').onclick = () => d.close();
    d.addEventListener('close', () => { d.remove(); resolve(r); });
    document.body.appendChild(d); d.showModal();
  });
  /** Troca direta do confirm() do navegador: a 1ª linha vira o título e o resto o texto. Ações de apagar/tirar ficam em vermelho. */
  const PERIGO = /apagar|excluir|desligar|tirar|remover|desfazer|ignorar|zerar|cancelar|sair|liberar|passar o cargo/i;
  const perguntar = (msg, ok) => { const [t, ...r] = String(msg).split('\n'); const resto = r.join(' ').trim();
    return confirmar(t.length > 70 && !resto ? 'Confirmar?' : t, t.length > 70 && !resto ? t : resto, ok || (PERIGO.test(t) ? 'Sim, confirmar' : 'Confirmar'), PERIGO.test(t)); };
  return { confirmar, perguntar, medir };
})();
