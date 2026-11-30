// Geometria do "Ajustar foto" (public/fotos.js, função pura): o que aparece no quadro 4:3 é o que vai para o app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const codigo = readFileSync(fileURLToPath(new URL('../public/fotos.js', import.meta.url)), 'utf-8');
const ctx = { window: {} };
vm.runInNewContext(codigo, ctx); // no node não há localStorage: o módulo trata isso sem quebrar
const F = ctx.window.Fotos;

test('a foto cobre o quadro inteiro no zoom 1 e não deixa buraco ao arrastar', () => {
  const g = F.geometria(1600, 1200, {});
  assert.equal(g.s, 0.5);
  assert.equal(g.dw, 800); assert.equal(g.dh, 600);
  const n = F.normalizar(1600, 1200, { x: 999, y: -999, zoom: 1 });
  assert.equal(n.x, 0); assert.equal(n.y, 0);
});

test('foto retrato (3:4): cabe inteira no menor zoom, com faixa branca', () => {
  const zmin = F.zoomMinimo(900, 1200, 0);
  assert.ok(Math.abs(zmin - (600 / 1200) / (800 / 900)) < 1e-9); // altura limita: 0,5 / 0,888...
  const g = F.geometria(900, 1200, { zoom: 0 });
  assert.equal(g.zoom, zmin);
  assert.ok(g.dw <= 800 + 1e-9 && g.dh <= 600 + 1e-9);
});

test('zoom fica entre cabe inteira e 4x', () => {
  assert.equal(F.normalizar(1600, 1200, { zoom: 99 }).zoom, F.ZOOM_MAX);
});

test('giro 90 troca largura e altura (foto girada)', () => {
  const g = F.geometria(1600, 1200, { giro: 90 });
  assert.equal(g.rw, 1200); assert.equal(g.rh, 1600);
  assert.equal(F.normalizar(1600, 1200, { giro: 450 }).giro, 90); // 450 = 90 graus
});

test('recorte no zoom 1 sem giro: a foto 4:3 inteira', () => {
  const r = F.recorte(1600, 1200, {});
  assert.deepEqual([r.sx, r.sy, r.sw, r.sh], [0, 0, 1600, 1200]);
});

test('recorte com zoom 2 pega o centro, metade do lado', () => {
  const r = F.recorte(1600, 1200, { zoom: 2 });
  assert.ok(Math.abs(r.sw - 800) < 1e-6 && Math.abs(r.sh - 600) < 1e-6);
  assert.ok(Math.abs(r.sx - 400) < 1e-6 && Math.abs(r.sy - 300) < 1e-6);
});

test('recorte deslocado para a direita acompanha o deslocamento', () => {
  const zero = F.recorte(1600, 1200, { zoom: 2 });
  const mais = F.recorte(1600, 1200, { zoom: 2, x: 100 }); // foto anda 100 px no quadro = 200 px na original
  // no zoom 2 a foto está em 1 px de quadro = 1 px da original; 100 px de quadro = 100 px da original
  assert.ok(Math.abs((zero.sx - mais.sx) - 100) < 1e-6);
});

test('recorte com giro 90 mapeia de volta para a original', () => {
  // foto 1600x1200 girada 90 graus: o quadro mostra o centro da foto girada (1200 x 900 dela),
  // que na original é uma faixa central de 900 x 1200
  const r = F.recorte(1600, 1200, { zoom: 1, giro: 90 });
  assert.ok(Math.abs(r.sw - 900) < 1e-6 && Math.abs(r.sh - 1200) < 1e-6);
  assert.ok(Math.abs(r.sx - 350) < 1e-6 && Math.abs(r.sy) < 1e-6);
  const meio = F.recorte(1600, 1200, { zoom: 2, giro: 90 });
  assert.ok(Math.abs(meio.sw - 450) < 1e-6 && Math.abs(meio.sh - 600) < 1e-6);
});

test('recorte é sempre dentro da foto', () => {
  for (const giro of [0, 90, 180, 270]) for (const zoom of [0.3, 1, 2, 4]) for (const x of [-500, 0, 500]) {
    const r = F.recorte(1000, 700, { zoom, giro, x, y: -200 });
    assert.ok(r.sw >= 0 && r.sh >= 0);
    assert.ok(r.sx >= -1e-9 && r.sx + r.sw <= 1000 + 1e-6 && r.sy >= -1e-9 && r.sy + r.sh <= 700 + 1e-6);
  }
});
