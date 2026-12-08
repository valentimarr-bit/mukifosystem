// Regras de UX das telas de operação (KDS, BALCÃO, Salão) e do menu de cima. Leem os arquivos de public/ como texto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const ler = (f) => readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const TELAS = ['producao.html', 'venda.html', 'salao.html'];

test('as três telas usam os estilos e ajudas comuns (ui.css e ui.js)', () => {
  for (const t of TELAS) { const h = ler(t); assert.match(h, /href="\/ui\.css"/, t); assert.match(h, /src="\/ui\.js"/, t); }
});

test('aviso fica no topo, com leitor de tela, e nunca embaixo sobre os botões', () => {
  for (const t of TELAS) { const h = ler(t); assert.match(h, /id="msg" class="aviso-topo" role="status" aria-live="polite"/, t); assert.doesNotMatch(h, /#msg\{position:fixed[^}]*bottom/, t); }
});

test('classes de botão usadas nos scripts existem no CSS (KDS: .btn.sec)', () => {
  const h = ler('producao.html');
  assert.match(h, /class="btn sec"/);
  assert.match(h, /\.btn\.sec\{/);
});

test('KDS: mais antigo primeiro, atraso em 2 níveis, som avisa quando está mudo', () => {
  const h = ler('producao.html');
  assert.match(h, /LIM_ATENCAO = 10, LIM_ATRASO = 20/);
  assert.match(h, /sort\(maisAntigo\)/);
  assert.match(h, /Toque aqui para ligar o som/);
  assert.match(h, /Tudo pronto — avisar cliente/);
  assert.match(h, /aria-label="Menos uma pessoa preparando"/);
  assert.match(h, /top:var\(--hh,72px\)/, 'título das colunas segue a altura real do cabeçalho');
});

test('BALCÃO: sem confirm() do navegador, botão Cobrar com valor, contador no produto, voltar ao Salão', () => {
  const h = ler('venda.html');
  assert.doesNotMatch(h, /\bconfirm\(/);
  assert.match(h, /Ui\.confirmar\('Descartar este pedido\?'/);
  assert.match(h, /`Cobrar \$\{R\$\(v\)\} \$\{ONDE\[forma\]\}`/);
  assert.match(h, /function marcarQtd/);
  assert.match(h, /← Voltar ao Salão/);
  assert.match(h, /aria-label="Tirar um:/);
});

test('Salão: confirma antes de abrir mesa, filtro, mesa longa, ações raras em “Mais…”, config só do gerente', () => {
  const h = ler('salao.html');
  assert.match(h, /Ui\.confirmar\('Abrir '/);
  assert.match(h, /data-f="ocupadas"/);
  assert.match(h, /LIM_MESA_LONGA = 120/);
  assert.match(h, /\['trocar', '[^']*', 1\]/);
  assert.match(h, /id="cfg" hidden/);
  assert.match(h, /\['superadmin', 'gerente'\]\.includes\(Mukifo\.usuario/);
});

test('menu: todas as telas do menu estão em alguma categoria e as telas existem', async () => {
  const m = ler('menu.js');
  const itens = [...m.matchAll(/href: '([^']+)'/g)].map((x) => x[1]).filter((h) => h !== '/gestao.html#conta');
  const grupos = m.slice(m.indexOf('const GRUPOS'), m.indexOf('const CARGO'));
  for (const href of itens) assert.ok(grupos.includes(`'${href}'`), `sem categoria: ${href}`);
  for (const href of itens) assert.ok(existsSync(new URL('../public' + href.split('#')[0] + (href.endsWith('/') ? 'index.html' : ''), import.meta.url)), `tela inexistente: ${href}`);
  assert.ok(!/const STAFF/.test(m), 'o menu vale para todas as telas, sem lista de exceções');
  assert.ok(!/id = 'mkFab'|flutuante\(/.test(m), 'nada de botão flutuante (pedido do dono)');
  assert.ok(!/mkBtnVisual/.test(ler('tema.js')), 'nem o 🎨 flutuante');
  assert.match(m, /const ligarBarra = \(\) => \{ if \(window\.Mukifo\?\.token\?\.\(\)\) barra\(\); \}/, 'barra de cima em toda tela com login');
  assert.match(m, /'🎨 Visual'/, 'o visual abre pelo menu');
  assert.match(m, /textContent = '☰ Menu'/);
  assert.match(m, /className = 'grade'/, 'painel largo com grupos em colunas'); assert.match(m, /min\(96vw,960px\)/, 'menu largo'); assert.ok(!/<details|createElement\('details'\)/.test(m), 'sem lista de abrir e fechar');
});

test('ui.js e ui.css existem e o CSS cobre foco, movimento reduzido e aviso', () => {
  const c = ler('ui.css');
  for (const t of [':focus-visible', 'prefers-reduced-motion', '.aviso-topo', 'dialog.confirma', '.filtro']) assert.ok(c.includes(t), t);
  assert.match(ler('ui.js'), /confirmar/);
});

const EQUIPE = ['atividades', 'canais', 'fiscal', 'gestao', 'impressao', 'inicio', 'mesas', 'pagamentos', 'pix', 'torneio', 'placar', 'sinuca', 'sinuca-app', 'campeonato', 'cliente'].map((n) => n + '.html');

test('todas as telas usam ui.css; as da equipe também ui.js', () => {
  for (const t of EQUIPE) assert.match(ler(t), /href="\/ui\.css"/, t);
  for (const t of EQUIPE.filter((x) => !['cliente.html', 'placar.html', 'campeonato.html'].includes(x))) assert.match(ler(t), /src="\/ui\.js"/, t);
});

test('nenhuma tela usa o confirm() do navegador (só o quadro do sistema), salvo o que tem prompt()', () => {
  for (const t of EQUIPE) for (const l of ler(t).split('\n')) if (/(?<![.\w])confirm\(/.test(l)) assert.ok(l.includes('prompt('), t + ': ' + l.slice(0, 80));
});

test('avisos das telas não ficam fixos embaixo (cobrem os botões)', () => {
  for (const t of EQUIPE) assert.doesNotMatch(ler(t), /#msg\{position:fixed;left:12px;right:12px;bottom:/, t);
});

test('o JavaScript de todas as telas continua válido (sem await fora de função assíncrona)', () => {
  for (const t of [...EQUIPE, ...TELAS, 'entrar.html', 'telao.html']) {
    for (const m of ler(t).matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new Function(m[1]), t);
  }
});

test('Ui.perguntar: título na 1ª linha e texto nas seguintes', () => {
  const u = ler('ui.js');
  assert.match(u, /const perguntar =/);
  assert.match(u, /PERIGO = \/apagar\|excluir/);
});

test('toda tela tem <style> fechado, </head> e <body> antes do conteúdo (senão a página abre em branco)', () => {
  const todas = readdirSync(new URL('../public/', import.meta.url)).filter((f) => f.endsWith('.html'));
  for (const t of todas) {
    const h = ler(t);
    assert.equal((h.match(/<style[ >]/g) || []).length, (h.match(/<\/style>/g) || []).length, t + ': <style> sem </style>');
    assert.ok(/<body[ >]/.test(h) && h.indexOf('<body') > h.lastIndexOf('</style>', h.indexOf('<body')) - 1, t + ': falta <body>');
    const corpo = h.slice(h.indexOf('<body'));
    assert.doesNotMatch(h.slice(0, h.indexOf('<body')), /<header[ >]|<main[ >]/, t + ': conteúdo dentro do <head>');
    assert.ok(corpo.length > 20, t);
  }
});

test('Início: sem os botões grandes das telas embaixo (o menu fica no ☰ Menu de cima)', () => {
  const h = ler('inicio.html');
  assert.doesNotMatch(h, /id="botoes"|id="menuBt"|class="botao"/);
  assert.match(ler('menu.js'), /'\/inicio\.html'/, 'o menu continua no Início');
});

test('menu em 100% do sistema: toda tela carrega entrar.js e menu.js', () => {
  const telas = readdirSync(new URL('../public/', import.meta.url)).filter((n) => n.endsWith('.html')).concat(['compras/index.html']);
  for (const t of telas) { const h = ler(t); assert.ok(h.includes('/menu.js'), `sem menu: ${t}`); assert.ok(h.includes('/entrar.js'), `sem entrar.js: ${t}`); }
});

test('telas da equipe têm a barra do menu em cima (Menu.barra), como as outras', () => {
  for (const t of ['atividades.html', 'impressao.html', 'salao.html', 'venda.html', 'producao.html', 'gestao.html', 'inicio.html', 'mesas.html', 'canais.html', 'fiscal.html', 'pix.html', 'pagamentos.html', 'torneio.html', 'compras/index.html'])
    assert.match(ler(t), /Menu\.barra\(\)/, `sem barra: ${t}`);
});

test('menu em cima à esquerda em todas as telas: barra presa no topo em tela centralizada, flutuantes antigos removidos, scripts sem cache velho', () => {
  const m = ler('menu.js');
  assert.match(m, /if \(\/flex\|grid\/\.test\(disp\)\)/, 'tela com corpo centralizado prende a barra no topo');
  assert.match(m, /const VELHOS = '#mkFab,#mkBtnVisual'/, 'remove botões flutuantes de script antigo guardado');
  const h = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  for (const f of ['/menu.js', '/tema.js', '/entrar.js', '/ui.js']) assert.match(h, new RegExp(f.replace('.', '\\.') + '\\n  Cache-Control: no-cache'), f);
});

test('Gestão: o ☰ Menu troca a aba mesmo já estando na Gestão (hashchange) e fecha o menu', () => {
  const g = ler('gestao.html'), m = ler('menu.js');
  assert.match(g, /addEventListener\('hashchange'/);
  assert.match(m, /pathname === location\.pathname\) G\.abrir\(false\)/);
});
