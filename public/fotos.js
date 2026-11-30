// Fotos de produtos e insumos (gestão, compras e app do cliente).
// Toda foto guardada tem a proporção 4:3 do cartão do app (800 × 600). O dono enquadra a foto no
// "Ajustar" (o que aparece no editor é exatamente o que vai para o app) e a original fica guardada
// para ajustar de novo sem subir a foto outra vez.
window.Fotos = (() => {
  const W = 800, H = 600;            // quadro final: 4:3, igual ao cartão do cardápio
  const ZOOM_MAX = 4;                // "4×"
  const LADO_ORIGINAL = 1280;        // a original guardada tem no máximo este lado
  const LIMITE_ORIGINAL = 350_000;   // bytes; o servidor recusa mais que isso

  let indice = { produtos: {}, insumos: {} };
  const guardado = () => { try { return JSON.parse(localStorage.getItem('mukifo_fotos_indice') || 'null'); } catch { return null; } };
  indice = guardado() || indice;

  async function carregar() {
    try {
      const r = await fetch('/api/fotos');
      if (r.ok) { indice = await r.json(); try { localStorage.setItem('mukifo_fotos_indice', JSON.stringify(indice)); } catch {} }
    } catch {}
    return indice;
  }
  const url = (tipo, id) => { const v = indice[tipo]?.[id]; return v ? `/api/fotos/${tipo}/${id}?v=${v}` : null; };
  const tem = (tipo, id) => !!indice[tipo]?.[id];
  const total = (tipo) => Object.keys(indice[tipo] || {}).length;

  /* ---------- geometria (função pura: testável no node) ----------
     x, y: deslocamento da foto em pixels do quadro 800 × 600 (positivo = foto para a direita / para baixo).
     zoom: 1 = foto cobre o quadro inteiro; menor = cabe inteira (com faixa branca); 4 = 4×.
     giro: 0, 90, 180 ou 270 graus, no sentido do relógio. */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : Number(v));
  const girosNorm = (g) => (((Math.round(num(g, 0) / 90) % 4) + 4) % 4) * 90;
  const dimsGirados = (iw, ih, giro) => (giro % 180 ? { rw: ih, rh: iw } : { rw: iw, rh: ih });

  /** Menor zoom possível: a foto inteira dentro do quadro. */
  function zoomMinimo(iw, ih, giro = 0, w = W, h = H) {
    const { rw, rh } = dimsGirados(iw, ih, girosNorm(giro));
    const a = Math.min(w / rw, h / rh), b = Math.max(w / rw, h / rh);
    return a / b;
  }

  /** Enquadramento válido para essa foto: zoom dentro da faixa, deslocamento sem deixar buraco quando a foto cobre o quadro. */
  function normalizar(iw, ih, enq = {}, w = W, h = H) {
    const giro = girosNorm(enq?.giro);
    const { rw, rh } = dimsGirados(iw, ih, giro);
    const zoom = clamp(num(enq?.zoom, 1), zoomMinimo(iw, ih, giro, w, h), ZOOM_MAX);
    const s = Math.max(w / rw, h / rh) * zoom;
    const mx = Math.max(0, (rw * s - w) / 2), my = Math.max(0, (rh * s - h) / 2);
    return { x: clamp(num(enq?.x, 0), -mx, mx) + 0, y: clamp(num(enq?.y, 0), -my, my) + 0, zoom, giro }; // + 0 tira o -0
  }

  /** Tudo o que o desenho precisa: centro da foto no quadro, escala, giro e tamanho já girado. */
  function geometria(iw, ih, enq = {}, w = W, h = H) {
    const n = normalizar(iw, ih, enq, w, h);
    const { rw, rh } = dimsGirados(iw, ih, n.giro);
    const s = Math.max(w / rw, h / rh) * n.zoom;
    return { ...n, iw, ih, rw, rh, w, h, s, rad: (n.giro * Math.PI) / 180, cx: w / 2 + n.x, cy: h / 2 + n.y, dw: rw * s, dh: rh * s };
  }

  // volta de um ponto da foto girada para a foto original (sem giro)
  function paraOriginal(u, v, iw, ih, giro) {
    if (giro === 90) return [v, ih - u];
    if (giro === 180) return [iw - u, ih - v];
    if (giro === 270) return [iw - v, u];
    return [u, v];
  }

  /** Parte da foto ORIGINAL (sem giro) que aparece no quadro: { sx, sy, sw, sh }, em pixels. */
  function recorte(iw, ih, enq = {}, w = W, h = H) {
    const g = geometria(iw, ih, enq, w, h);
    const pts = [[0, 0], [w, h]].map(([fx, fy]) => {
      const u = (fx - g.cx) / g.s + g.rw / 2, v = (fy - g.cy) / g.s + g.rh / 2;
      return paraOriginal(u, v, iw, ih, g.giro);
    });
    const x0 = clamp(Math.min(pts[0][0], pts[1][0]), 0, iw), x1 = clamp(Math.max(pts[0][0], pts[1][0]), 0, iw);
    const y0 = clamp(Math.min(pts[0][1], pts[1][1]), 0, ih), y1 = clamp(Math.max(pts[0][1], pts[1][1]), 0, ih);
    return { sx: x0 + 0, sy: y0 + 0, sw: x1 - x0, sh: y1 - y0 };
  }

  /** Desenha a foto no quadro (branco por trás). Serve tanto para o editor quanto para a foto final. */
  function desenhar(ctx, img, enq, w = W, h = H) {
    const g = geometria(img.width, img.height, enq, w, h);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.translate(g.cx, g.cy); ctx.rotate(g.rad); ctx.scale(g.s, g.s);
    ctx.drawImage(img, -img.width / 2, -img.height / 2, img.width, img.height);
    ctx.restore();
    return g;
  }

  /* ---------- imagem ---------- */
  async function abrirImagem(origem) {
    let blob = origem;
    if (typeof origem === 'string') {
      const r = await fetch(origem);
      if (!r.ok) throw new Error('Não consegui abrir essa foto.');
      blob = await r.blob();
    }
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
    catch { throw new Error('Não consegui ler essa foto.'); }
  }
  const paraJpeg = (c, q) => new Promise((ok, falha) => c.toBlob((b) => (b ? ok(b) : falha(new Error('Não consegui gerar a imagem.'))), 'image/jpeg', q));

  /** Foto final: 800 × 600 JPEG q 0,85, já enquadrada. */
  async function renderFinal(img, enq) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    desenhar(c.getContext('2d'), img, enq);
    return paraJpeg(c, 0.85);
  }

  /** Original para guardar: sem enquadrar, máximo 1280 px, baixa a qualidade só se passar do limite. */
  async function gerarOriginal(img) {
    const k = Math.min(1, LADO_ORIGINAL / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // PNG transparente vira fundo branco
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    let blob;
    for (const q of [0.85, 0.75, 0.65, 0.5]) { blob = await paraJpeg(c, q); if (blob.size <= LIMITE_ORIGINAL) break; }
    return blob;
  }

  /** Reduz a foto respeitando a rotação do celular (uso geral, ex.: anexo de nota). */
  async function reduzir(arquivo, lado = 640, qualidade = 0.82) {
    const img = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
    const c = document.createElement('canvas');
    const k = Math.min(1, lado / Math.max(img.width, img.height));
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // PNG transparente vira fundo branco
    g.drawImage(img, 0, 0, c.width, c.height);
    return paraJpeg(c, qualidade);
  }

  const limpo = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  /** Acha o item do catálogo cujo nome mais combina com o nome do arquivo ("caipirinha-limao.jpg"). Sem empate, ou nada. */
  function combinar(nomeArquivo, catalogo) {
    const a = limpo(nomeArquivo); if (!a) return null;
    const ta = new Set(a.split(' '));
    let melhor = null, nota = 0, empate = false;
    for (const x of catalogo) {
      const b = limpo(x.nome), tb = new Set(b.split(' '));
      const comum = [...ta].filter((t) => tb.has(t)).length;
      const n = a === b ? 2 : comum === ta.size ? 0.6 + 0.4 * comum / tb.size : comum / (ta.size + tb.size - comum); // nome do arquivo todo dentro do nome do item também vale
      if (n > nota) { nota = n; melhor = x; empate = false; } else if (n === nota && n > 0) empate = true;
    }
    return nota >= 0.6 && !empate ? melhor : null;
  }

  /* ---------- editor "Ajustar foto" ---------- */
  const CSS = `
#fotosAjuste{position:fixed;inset:0;margin:0;width:100vw;max-width:100vw;height:100vh;height:100dvh;max-height:100dvh;border:0;padding:0;background:#161616;color:#fff;overflow:hidden}
#fotosAjuste::backdrop{background:#161616}
#fotosAjuste .fa-corpo{height:100%;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:space-evenly;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom))}
#fotosAjuste .fa-titulo{font-size:22px;font-weight:700;text-align:center}
#fotosAjuste .fa-dica{font-size:15px;opacity:.85;text-align:center;line-height:1.3}
#fotosAjuste .fa-tela{display:block;width:min(92vw,calc((100vh - 380px) * 4 / 3));min-width:200px;height:auto;aspect-ratio:4/3;touch-action:none;background:#fff;border-radius:8px;cursor:grab;box-shadow:0 0 0 2px #fff}
#fotosAjuste .fa-linha{display:flex;align-items:center;gap:8px;width:min(92vw,520px);font-size:15px}
#fotosAjuste .fa-zoom{flex:1;height:44px;accent-color:#f5b942;min-width:0}
#fotosAjuste .fa-duas{display:flex;gap:10px;width:min(92vw,520px)}
#fotosAjuste .fa-btn{flex:1;min-height:54px;font-size:18px;font-weight:600;border-radius:12px;border:0;background:#333;color:#fff;font-family:inherit}
#fotosAjuste .fa-btn.fa-prim{background:#f5b942;color:#161616}
#fotosAjuste .fa-btn:disabled{opacity:.5}
#fotosAjuste .fa-previa{width:150px;background:#fff;color:#222;border-radius:12px;overflow:hidden;text-align:left}
#fotosAjuste .fa-previa canvas{display:block;width:100%;height:auto;aspect-ratio:4/3}
#fotosAjuste .fa-pn{padding:6px 10px 0;font-weight:600;font-size:14px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#fotosAjuste .fa-pp{padding:2px 10px 8px;color:#b45309;font-weight:700;font-size:16px}
#fotosAjuste .fa-msg{color:#ff8a80;min-height:18px;font-size:15px;text-align:center}
#fotosAjuste .fa-rodape{font-size:12px;opacity:.6}`;

  function estilos() {
    if (document.getElementById('fotosAjusteCss')) return;
    const s = document.createElement('style');
    s.id = 'fotosAjusteCss'; s.textContent = CSS;
    document.head.appendChild(s);
  }
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /**
   * Abre o editor em tela cheia. `origem` é o arquivo (ou a URL) da foto ORIGINAL; `inicial` é o
   * enquadramento salvo ({x, y, zoom, giro}) ou nada para começar centralizado.
   * Resolve com { blob, original, enquadramento } ao salvar, ou null ao cancelar.
   * Opções: { nome, preco } só para a prévia ficar com o nome e o preço do produto.
   */
  async function ajustar(origem, inicial = null, opcoes = {}) {
    estilos();
    const img = await abrirImagem(origem);
    return new Promise((resolver) => {
      const dlg = document.createElement('dialog');
      dlg.id = 'fotosAjuste';
      dlg.setAttribute('aria-label', 'Ajustar foto');
      dlg.innerHTML = `<div class="fa-corpo">
        <div>
          <div class="fa-titulo">Ajustar foto</div>
          <div class="fa-dica">Arraste a foto. Aproxime com dois dedos, a roda do mouse ou a barra.</div>
        </div>
        <canvas class="fa-tela" width="${W}" height="${H}" aria-label="Quadro da foto"></canvas>
        <label class="fa-linha"><span>Cabe inteira</span><input type="range" class="fa-zoom" min="0" max="1000" step="1" aria-label="Tamanho da foto"><span>4×</span></label>
        <div class="fa-duas">
          <button type="button" class="fa-btn" data-a="girar">↺ Girar</button>
          <button type="button" class="fa-btn" data-a="centro">Centralizar</button>
        </div>
        <div class="fa-previa"><canvas width="300" height="225"></canvas>
          <div class="fa-pn">${esc(opcoes.nome || 'Nome do produto')}</div>
          ${opcoes.preco != null && opcoes.preco !== '' ? `<div class="fa-pp">${esc(typeof opcoes.preco === 'number' ? 'R$ ' + opcoes.preco.toFixed(2).replace('.', ',') : opcoes.preco)}</div>` : ''}
        </div>
        <div class="fa-msg" aria-live="polite"></div>
        <div class="fa-duas">
          <button type="button" class="fa-btn" data-a="cancelar">Cancelar</button>
          <button type="button" class="fa-btn fa-prim" data-a="salvar">Salvar</button>
        </div>
      </div>`;
      document.body.appendChild(dlg);

      const tela = dlg.querySelector('.fa-tela'), ctx = tela.getContext('2d');
      const previa = dlg.querySelector('.fa-previa canvas'), pctx = previa.getContext('2d');
      const barra = dlg.querySelector('.fa-zoom'), msg = dlg.querySelector('.fa-msg');
      const btnSalvar = dlg.querySelector('[data-a="salvar"]');
      let st = normalizar(img.width, img.height, inicial || {});
      let feito = false;

      const fechar = (res) => {
        if (feito) return;
        feito = true;
        dlg.close(); dlg.remove();
        resolver(res);
      };

      function refazer() {
        st = normalizar(img.width, img.height, st);
        desenhar(ctx, img, st);
        pctx.drawImage(tela, 0, 0, previa.width, previa.height);
        const zmin = zoomMinimo(img.width, img.height, st.giro);
        barra.value = String(Math.round(1000 * Math.log(st.zoom / zmin) / Math.log(ZOOM_MAX / zmin)));
      }

      barra.addEventListener('input', () => {
        const zmin = zoomMinimo(img.width, img.height, st.giro);
        st.zoom = zmin * Math.pow(ZOOM_MAX / zmin, Number(barra.value) / 1000);
        refazer();
      });

      // Arrastar, com dedo ou mouse. Dois dedos: aproxima/afasta (pinça) e também arrasta pelo meio.
      const pontos = new Map();
      let ant = null;
      const pos = (e) => { const r = tela.getBoundingClientRect(); return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) }; };
      function estadoPontos() {
        const v = [...pontos.values()], n = v.length;
        return {
          n,
          cx: v.reduce((s, p) => s + p.x, 0) / n,
          cy: v.reduce((s, p) => s + p.y, 0) / n,
          d: n >= 2 ? Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) : 0,
        };
      }
      tela.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        tela.setPointerCapture(e.pointerId);
        pontos.set(e.pointerId, pos(e));
        ant = estadoPontos();
      });
      tela.addEventListener('pointermove', (e) => {
        if (!pontos.has(e.pointerId)) return;
        pontos.set(e.pointerId, pos(e));
        const agora = estadoPontos();
        if (ant && ant.n === agora.n) {
          if (agora.n >= 2 && ant.d > 0 && agora.d > 0) st.zoom *= agora.d / ant.d;
          st.x += agora.cx - ant.cx;
          st.y += agora.cy - ant.cy;
          refazer();
        }
        ant = agora;
      });
      const soltar = (e) => { pontos.delete(e.pointerId); ant = pontos.size ? estadoPontos() : null; };
      tela.addEventListener('pointerup', soltar);
      tela.addEventListener('pointercancel', soltar);
      // Roda do mouse: aproxima e afasta.
      tela.addEventListener('wheel', (e) => { e.preventDefault(); st.zoom *= Math.exp(-e.deltaY * 0.0015); refazer(); }, { passive: false });

      dlg.querySelector('[data-a="girar"]').addEventListener('click', () => { st = { x: 0, y: 0, zoom: 1, giro: (st.giro + 90) % 360 }; refazer(); });
      dlg.querySelector('[data-a="centro"]').addEventListener('click', () => { st.x = 0; st.y = 0; refazer(); });
      dlg.querySelector('[data-a="cancelar"]').addEventListener('click', () => fechar(null));
      dlg.addEventListener('cancel', (e) => { e.preventDefault(); fechar(null); }); // tecla Esc

      btnSalvar.addEventListener('click', async () => {
        btnSalvar.disabled = true; msg.textContent = 'Preparando a foto…';
        try {
          const blob = await renderFinal(img, st);
          const original = await gerarOriginal(img);
          fechar({ blob, original, enquadramento: { x: st.x, y: st.y, zoom: st.zoom, giro: st.giro } });
        } catch (e) {
          msg.textContent = e.message || 'Não consegui salvar. Tente de novo.';
          btnSalvar.disabled = false;
        }
      });

      refazer();
      dlg.showModal();
    });
  }

  /* ---------- salvar ---------- */
  function atualizarIndice(tipo, id, versao) {
    indice[tipo] = indice[tipo] || {};
    indice[tipo][id] = versao;
    try { localStorage.setItem('mukifo_fotos_indice', JSON.stringify(indice)); } catch {}
  }

  /** Grava a foto enquadrada e a original (com o enquadramento). */
  async function gravar(tipo, id, res, token) {
    const r = await fetch(`/api/fotos/${tipo}/${id}`, { method: 'PUT', body: res.blob, headers: { 'content-type': 'image/jpeg', authorization: 'Bearer ' + token } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || 'Erro ' + r.status);
    atualizarIndice(tipo, id, j.versao);
    if (res.original) {
      const r2 = await fetch(`/api/fotos/${tipo}/${id}/original`, { method: 'PUT', body: res.original, headers: {
        'content-type': 'image/jpeg', authorization: 'Bearer ' + token, 'x-enquadramento': JSON.stringify(res.enquadramento),
      } });
      const j2 = await r2.json().catch(() => ({}));
      if (!r2.ok) throw new Error(j2.erro || 'Erro ' + r2.status);
    }
    return j.versao;
  }

  /** Foto nova (uma só): abre o editor; se salvar, grava. Resolve com a versão ou null se cancelou. */
  async function novaFoto(tipo, id, arquivo, token, nome, preco) {
    const res = await ajustar(arquivo, null, { nome, preco });
    if (!res) return null;
    return gravar(tipo, id, res, token);
  }

  /** Foto que já está no sistema: abre o editor sobre a original, com o enquadramento salvo. */
  async function ajustarFoto(tipo, id, token, nome, preco) {
    const r = await fetch(`/api/fotos/${tipo}/${id}/original`, { headers: { authorization: 'Bearer ' + token } });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.erro || 'Não consegui abrir a foto original.'); }
    const blob = await r.blob();
    const enq = JSON.parse(r.headers.get('x-enquadramento') || 'null');
    const res = await ajustar(blob, enq, { nome, preco });
    if (!res) return null;
    return gravar(tipo, id, res, token);
  }

  /** Várias de uma vez: sem editor. Centralizada em 4:3 (cobre o quadro) e a original fica guardada. */
  async function enviar(tipo, id, arquivo, token) {
    const img = await abrirImagem(arquivo);
    const enq = normalizar(img.width, img.height, {});
    const res = { blob: await renderFinal(img, enq), original: await gerarOriginal(img), enquadramento: enq };
    return gravar(tipo, id, res, token);
  }

  async function remover(tipo, id, token) {
    const r = await fetch(`/api/fotos/${tipo}/${id}`, { method: 'DELETE', headers: { authorization: 'Bearer ' + token } });
    if (!r.ok) throw new Error('Não consegui remover.');
    delete indice[tipo][id];
    try { localStorage.setItem('mukifo_fotos_indice', JSON.stringify(indice)); } catch {}
  }

  /** <img> de 4:3 (ou um quadradinho vazio, também 4:3, quando não há foto). */
  const miniatura = (tipo, id, tamanho = 44) => {
    const u = url(tipo, id), h = Math.round(tamanho * 3 / 4);
    return u ? `<img class="foto-mini" src="${u}" width="${tamanho}" height="${h}" loading="lazy" alt="">`
             : `<span class="foto-mini vazia" style="width:${tamanho}px;height:${h}px"></span>`;
  };

  return {
    carregar, url, tem, total, miniatura, reduzir, combinar, enviar, remover,
    ajustar, ajustarFoto, novaFoto, gravar,
    geometria, recorte, normalizar, zoomMinimo, W, H, ZOOM_MAX,
  };
})();
