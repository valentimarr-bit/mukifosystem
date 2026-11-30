// O manual do sistema: a tela gerada tem que estar em dia com docs/manual.md e docs/alteracoes.md, e toda tela nova tem que estar citada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gerarManualHtml, mdParaHtml } from '../scripts/manual_lib.mjs';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const manual = ler('docs/manual.md'), alteracoes = ler('docs/alteracoes.md');

test('manual.html está atualizado (rode "npm run manual" depois de mudar docs/manual.md ou docs/alteracoes.md)', () => {
  assert.equal(ler('public/manual.html'), gerarManualHtml(manual, alteracoes));
});

test('toda tela do sistema está citada no manual', () => {
  const telas = readdirSync(new URL('../public/', import.meta.url)).filter((f) => f.endsWith('.html') && !['manual.html', 'index.html'].includes(f));
  const faltam = telas.filter((f) => !manual.includes(`/${f}`));
  assert.deepEqual(faltam, [], `Telas sem texto no manual (docs/manual.md): ${faltam.join(', ')}`);
  assert.ok(manual.includes('/compras/'));
});

test('registro de alterações: uma linha por mudança, com data', () => {
  const linhas = alteracoes.split('\n').filter((l) => l.startsWith('- '));
  assert.ok(linhas.length >= 1);
  for (const l of linhas) assert.match(l, /^- \d{4}-\d{2}-\d{2} — .+/, `linha fora do formato: ${l}`);
});

test('conversor de markdown: títulos, listas, tabelas, negrito e código; escapa HTML', () => {
  const { html, toc } = mdParaHtml('## Título\n\nTexto **forte** e `cod` <b>x</b>\n\n- um\n- dois\n\n1. a\n2. b\n\n| A | B |\n|---|---|\n| 1 | 2 |\n');
  assert.deepEqual(toc, [{ id: 'titulo', texto: 'Título' }]);
  for (const trecho of ['<h2 id="titulo">', '<b>forte</b>', '<code>cod</code>', '&lt;b&gt;x&lt;/b&gt;', '<ul><li>um</li>', '<ol><li>a</li>', '<th>A</th>', '<td>2</td>']) assert.ok(html.includes(trecho), trecho);
});

test('marcador {modulo=...}: sai do título e do id, vira data-modulo na seção e no índice', () => {
  const { html, toc } = mdParaHtml('## Estoque {modulo=estoque}\n\ntexto\n');
  assert.ok(html.startsWith('<section data-modulo="estoque">\n<h2 id="estoque">Estoque</h2>'), html);
  assert.ok(!html.includes('{modulo'));
  assert.deepEqual(toc, [{ id: 'estoque', texto: 'Estoque', modulo: 'estoque' }]);
});

test('marcador com dois módulos: data-modulo lista os dois', () => {
  const { html } = mdParaHtml('### Fornecedores e Clientes {modulo=fornecedores,clientes}\n\nx\n');
  assert.ok(html.includes('<section data-modulo="fornecedores,clientes">\n<h3 id="fornecedores-e-clientes">'), html);
});

test('marcador: a seção vai até o próximo título de mesmo nível ou mais alto, com ### aninhado', () => {
  const { html } = mdParaHtml('## A {modulo=x}\n\n### A1\n\nt1\n\n### A2 {modulo=y}\n\nt2\n\n## B\n\nt3\n');
  assert.equal(html, [
    '<section data-modulo="x">',
    '<h2 id="a">A</h2>',
    '<h3 id="a1">A1</h3>',
    '<p>t1</p>',
    '<section data-modulo="y">',
    '<h3 id="a2">A2</h3>',
    '<p>t2</p>',
    '</section>',
    '</section>',
    '<h2 id="b">B</h2>',
    '<p>t3</p>',
  ].join('\n'));
});

test('marcador: ### marcado fecha quando chega outro ### e não engole o título seguinte', () => {
  const { html } = mdParaHtml('## Pai\n\n### Filho {modulo=caixa}\n\na\n\n### Irmão\n\nb\n');
  assert.equal(html, [
    '<h2 id="pai">Pai</h2>',
    '<section data-modulo="caixa">',
    '<h3 id="filho">Filho</h3>',
    '<p>a</p>',
    '</section>',
    '<h3 id="irmao">Irmão</h3>',
    '<p>b</p>',
  ].join('\n'));
});

test('página gerada: o script embutido é JavaScript válido', () => {
  const html = gerarManualHtml(manual, alteracoes);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 2);
  for (const codigo of scripts) assert.doesNotThrow(() => new Function(codigo));
});
