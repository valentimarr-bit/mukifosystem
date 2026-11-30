// Decodificação base64 das fotos: tem que devolver os mesmos bytes (ida e volta com btoa/atob).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deBase64 } from '../src/fotos.js';

test('deBase64 devolve exatamente os bytes codificados (todos os valores 0-255)', () => {
  const original = new Uint8Array(256 * 3);
  for (let i = 0; i < original.length; i++) original[i] = i % 256;
  let s = '';
  for (const b of original) s += String.fromCharCode(b);
  const u = deBase64(btoa(s));
  assert.ok(u instanceof Uint8Array);
  assert.deepEqual(Array.from(u), Array.from(original));
});

test('deBase64 aceita foto grande (perto do teto de 350 KB) sem perder bytes', () => {
  const n = 350_000;
  const original = new Uint8Array(n);
  let seed = 7;
  for (let i = 0; i < n; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; original[i] = seed & 0xff; }
  let s = '';
  for (let i = 0; i < n; i += 0x8000) s += String.fromCharCode(...original.subarray(i, i + 0x8000));
  const u = deBase64(btoa(s));
  assert.equal(u.length, n);
  assert.ok(u.every((b, i) => b === original[i]));
});

test('deBase64 de texto vazio devolve vetor vazio', () => {
  assert.equal(deBase64('').length, 0);
});
