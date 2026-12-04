// Impressão pelo app RawBT (Android, grátis): ele recebe o cupom em texto ESC/POS e imprime na impressora Bluetooth pareada.
// Cupom de 58 mm (32 colunas). Usado pela página /impressao.html e pelo comprovante do balcão.
(function (g) {
  const L = 32, ESC = '\x1b', GS = '\x1d';
  const sem = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');   /* impressoras térmicas baratas não têm acento */
  const quebra = (t, rec = 0) => { const out = []; let a = sem(t); while (a.length > L) { out.push(a.slice(0, L)); a = ' '.repeat(rec) + a.slice(L); } out.push(a); return out.join('\n'); };
  const grande = (t) => `${ESC}!\x30${sem(t)}${ESC}!\x00`;
  const hora = (iso) => (iso ? new Date(String(iso).replace(' ', 'T') + (String(iso).includes('Z') ? '' : 'Z')).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' }) : '');
  /** Cupom de preparo de um setor. c = { numero, origem, mesa, cliente, pago_em, itens: [{ nome, quantidade, opcionais: [{ nome }] }] } */
  function cupomSetor(c, setorNome) {
    let t = `${ESC}@${ESC}a\x01${grande('PEDIDO ' + c.numero)}\n${sem(setorNome || '')} ${hora(c.pago_em)}\n${ESC}a\x00${'-'.repeat(L)}\n`;
    if (c.mesa) t += quebra('Mesa: ' + c.mesa) + '\n';
    if (c.cliente) t += quebra('Cliente: ' + c.cliente) + '\n';
    for (const i of c.itens) { t += `${ESC}E\x01${quebra(`${i.quantidade}x ${i.nome}`, 3)}${ESC}E\x00\n`; for (const o of i.opcionais || []) t += quebra(`   ${o.nome}`, 5) + '\n'; }
    return t + `${'-'.repeat(L)}\n\n\n${GS}V\x01`;
  }
  /** Comprovante do balcão: número do pedido e o tempo estimado. */
  function comprovante(cmd) {
    const brl = (v) => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');
    let t = `${ESC}@${ESC}a\x01MUKIFO\n${grande('PEDIDO ' + cmd.numero)}\n`;
    if (cmd.estimado_min) t += `Fica pronto em ~${cmd.estimado_min} min\n`;
    t += `${ESC}a\x00${'-'.repeat(L)}\n`;
    for (const i of cmd.itens || []) t += quebra(`${i.pai_id ? '  ' : ''}${i.quantidade}x ${i.nome}`.padEnd(L - 10).slice(0, L - 10) + brl(i.preco * i.quantidade).padStart(10), 3) + '\n';
    return t + `${'-'.repeat(L)}\n${('TOTAL ' + brl(cmd.total)).padStart(L)}\n${ESC}a\x01Aguarde chamar o numero\n\n\n${GS}V\x01`;
  }
  /** Manda ao RawBT. Precisa do app instalado; o navegador abre o RawBT e ele imprime. */
  function imprimir(texto) {
    const b64 = btoa(Array.from(new TextEncoder().encode(texto), (b) => String.fromCharCode(b)).join(''));
    location.href = 'rawbt:base64,' + b64;
  }
  const ligado = () => { try { return localStorage.getItem('mukifo_rawbt') === 'sim'; } catch { return false; } };
  /** No balcão: se este aparelho imprime (marcado na página de impressão), mostra um botão de comprovante por 30 s. */
  function oferecer(cmd) {
    if (!ligado() || typeof document === 'undefined') return;
    let b = document.getElementById('rawbtComp');
    if (!b) { b = document.createElement('button'); b.id = 'rawbtComp'; b.style.cssText = 'position:fixed;right:12px;bottom:90px;z-index:50;min-height:56px;padding:0 18px;border-radius:14px;border:0;font:inherit;font-weight:800;background:var(--acc);color:var(--on-acc)'; document.body.appendChild(b); }
    b.textContent = `🖨️ Comprovante ${cmd.numero}`; b.hidden = false; b.onclick = () => { imprimir(comprovante(cmd)); b.hidden = true; };
    clearTimeout(oferecer.t); oferecer.t = setTimeout(() => { b.hidden = true; }, 30000);
  }
  const api = { cupomSetor, comprovante, imprimir, oferecer, ligado, L };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else g.Rawbt = api;
})(typeof window !== 'undefined' ? window : globalThis);
