// Gestão › Sistema: todas as configurações do sistema num lugar só, mais a versão e quem fez o Mukifosystem.
// As configurações continuam onde sempre ficaram; aqui cada cartão leva direto para elas (só aparece o que a pessoa pode abrir).
window.Sistema = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dBr = (iso) => String(iso ?? '').split('-').reverse().join('/');
  const bonito = (tel) => { const d = String(tel ?? '').replace(/\D/g, ''); return d.length === 13 ? `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}` : String(tel ?? ''); };

  /**
   * Cartões de configuração. `aba` = aba da própria Gestão (opcional `ancora` = id do trecho dentro dela);
   * `pagina` = outra tela; `so` = quem pode ver ('dono' = só o superadmin).
   */
  const GRUPOS = [
    ['👤 Acesso e conta', [
      { icone: '🔑', nome: 'Minha conta', texto: 'Trocar minha senha, meu e-mail e o design (cores e fonte) deste aparelho.', aba: 'conta' },
      { icone: '👥', nome: 'Pessoas e quem vê o quê', texto: 'Criar acessos, escolher cargo e ligar ou desligar cada módulo por pessoa.', aba: 'conta', ancora: 'permissoes', so: 'dono' },
      { icone: '📧', nome: 'E-mail do sistema (Gmail)', texto: 'Conta que envia os códigos de “Esqueci a senha”.', aba: 'conta', ancora: 'cardEmailSistema', so: 'dono' },
    ]],
    ['💰 Vendas e pagamentos', [
      { icone: '💳', nome: 'Pedidos pelo celular (chave Pix)', texto: 'Chave Pix do bar para os clientes pedirem e pagarem pelo app.', aba: 'conta', ancora: 'pixChave', so: 'dono' },
      { icone: '💳', nome: 'Pix e pagamentos', texto: 'Monitor de Pix e conferência dos pagamentos recebidos.', pagina: '/pix.html' },
      { icone: '🧾', nome: 'Notas fiscais (NFC-e)', texto: 'Emissão e dados fiscais do bar.', pagina: '/fiscal.html' },
      { icone: '🛵', nome: 'Plataformas de delivery (iFood e 99Food)', texto: 'Ligar e acompanhar os canais de delivery.', pagina: '/canais.html' },
      { icone: '🖨️', nome: 'Impressora', texto: 'Escolher a impressora e testar a impressão das comandas.', pagina: '/impressao.html' },
    ]],
    ['📦 Estoque e compras', [
      { icone: '🔒', nome: 'Trava de estoque', texto: 'Impede vender o que está sem estoque, se você quiser.', aba: 'conta', ancora: 'travaEstoque', so: 'dono' },
      { icone: '🚚', nome: 'Fornecedores e folgas', texto: 'Prazo de entrega, confiança de cada fornecedor e a folga extra da lista de compras.', aba: 'fornecedores' },
      { icone: '🔔', nome: 'Níveis de alerta', texto: 'Quanto de cada item é pouco: o aviso de falta usa estes níveis.', aba: 'alertas' },
      { icone: '📅', nome: 'Feriados, jogos e dias de chuva', texto: 'Quais feriados contam, jogos do Grêmio e do Inter e ajustes de consumo para datas especiais.', aba: 'lista', ancora: 'prevBox' },
    ]],
    ['🎱 Jogos e salão', [
      { icone: '🎱', nome: 'Mesas de sinuca', texto: 'Cadastro e tabela de preços das mesas.', pagina: '/mesas.html' },
      { icone: '🏆', nome: 'Campeonato', texto: 'Regras e chaves do campeonato.', pagina: '/torneio.html' },
    ]],
    ['🗂️ Dados e histórico', [
      { icone: '📊', nome: 'Excel', texto: 'Exportar e importar planilhas do sistema.', aba: 'planilhas' },
      { icone: '📜', nome: 'Atividades (quem fez o quê)', texto: 'Histórico das alterações feitas por cada pessoa.', aba: 'auditoria' },
      { icone: '📖', nome: 'Manual', texto: 'Como usar cada tela, passo a passo.', pagina: '/manual.html' },
    ]],
  ];

  async function api(url) {
    const r = await fetch(url, { headers: { authorization: 'Bearer ' + Mukifo.token() } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status); return j;
  }
  const botaoAba = (a) => document.querySelector(`#navAbas button[data-aba="${a}"]`);

  function visivel(c, u, paginas) {
    if (c.so === 'dono' && u?.papel !== 'superadmin') return false;
    if (c.aba) { const b = botaoAba(c.aba); return !!b && !b.hidden; }
    if (c.pagina) return paginas.has(c.pagina);
    return true;
  }

  function ir(c) {
    if (c.pagina) { location.href = c.pagina; return; }
    botaoAba(c.aba)?.click();
    if (c.ancora) setTimeout(() => { const el = document.getElementById(c.ancora) || [...document.querySelectorAll('#conta h3')].find((h) => h.textContent.includes('Trava')); if (el?.tagName === 'DETAILS') el.open = true; el?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 150);
  }

  async function abrir() {
    const box = $('#sistema'); let info = null;
    const u = window.Mukifo?.usuario?.() ?? null;
    const paginas = new Set((window.Menu?.permitidos?.(u) ?? []).map((i) => i.href));
    try { info = await api('/api/sistema/info'); } catch { /* sem a rede: mostra só as configurações */ }
    const v = info?.versao;
    box.innerHTML = `
      <div class="forn"><h3 style="margin:0 0 4px">⚙️ Configurações do sistema</h3>
        <p class="mut">Tudo o que se ajusta no Mukifosystem, num lugar só. Toque num cartão para abrir.</p>
        ${GRUPOS.map(([titulo, cards]) => { const vis = cards.filter((c) => visivel(c, u, paginas)); return vis.length ? `<h4 style="margin:14px 0 6px">${titulo}</h4><div class="sis-grade">${vis.map((c, i) => `<button type="button" class="sis-cartao" data-g="${esc(titulo)}" data-i="${cards.indexOf(c)}"><span class="sis-ic" aria-hidden="true">${c.icone}</span><span><b>${esc(c.nome)}</b><small>${esc(c.texto)}</small></span></button>`).join('')}</div>` : ''; }).join('')}
      </div>
      <div class="forn" id="sisSobre"><h3 style="margin:0 0 4px">ℹ️ Sobre o sistema</h3>
        ${v ? `<p style="font-size:20px;margin:6px 0"><b>${esc(v.nome)}</b> · versão <b>${esc(v.numero)}</b></p><p class="mut">Atualizado em ${esc(dBr(v.data))} · ${esc(v.local)}</p>` : '<p class="mut">Não foi possível carregar a versão agora (sem conexão).</p>'}
        ${(info?.autores ?? []).map((a) => `<div class="sis-autor"><div><b>${esc(a.nome)}</b><div class="mut">${esc(a.papel)}</div>${a.telefone ? `<div>${esc(bonito(a.telefone))}</div>` : ''}</div>${a.telefone ? `<div class="bar" style="margin:0"><a class="btn prim" href="https://wa.me/${esc(a.telefone.replace(/\D/g, ''))}" target="_blank" rel="noopener">WhatsApp</a><a class="btn" href="tel:${esc(a.telefone)}">Ligar</a></div>` : ''}</div>`).join('')}
        <p class="mut" style="margin-top:10px">Dúvida, problema ou ideia? Fale com o V.</p>
      </div>`;
    box.querySelectorAll('.sis-cartao').forEach((b) => { b.onclick = () => ir(GRUPOS.find(([t]) => t === b.dataset.g)[1][Number(b.dataset.i)]); });
  }
  return { abrir, GRUPOS };
})();
