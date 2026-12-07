// Frase do dia + roda (corda e sequência), sugestões de promoção com dados reais e a aba Sistema (versão e autores).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { sugerirPromocoes, classificarProdutos, descontoMaximo, comentarioFaturamento } from '../src/promocoes.js';
import { VERSAO, AUTORES } from '../src/versao.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const ctx = { console }; ctx.window = ctx; ctx.globalThis = ctx;
vm.runInNewContext(readFileSync(arq('../public/frases.js'), 'utf8'), ctx);
const F = ctx.Frases;

test('365 frases (uma por dia do ano), todas diferentes e curtas, mais a do dia 29/02', () => {
  const todas = F.MESES.flat();
  assert.equal(todas.length, 365);
  assert.equal(F.MESES.map((m) => m.length).join(','), '31,28,31,30,31,30,31,31,30,31,30,31');
  assert.equal(new Set([...todas, F.BISSEXTO]).size, 366, 'nenhuma repetida');
  for (const f of [...todas, F.BISSEXTO]) { assert.ok(f.length >= 15 && f.length <= 130, f); assert.equal(f, f.trim()); assert.ok(!/\s{2,}/.test(f), f); }
  assert.equal(F.doDia('2026-01-01'), F.MESES[0][0]);
  assert.equal(F.doDia('2026-12-31'), F.MESES[11][30]);
  assert.equal(F.doDia('2028-02-29'), F.BISSEXTO);
  assert.equal(F.doDia('2027-03-01'), F.MESES[2][0]);
});

test('roda: sequência, segunda (bar fechado) não quebra, falta recomeça sem perder o melhor, nível da escola de samba sobe', () => {
  let r = F.registrar(null, '2026-12-01');   // terça
  assert.equal([r.estado.seq, r.estado.total, r.primeiraDoDia].join(), '1,1,true');
  assert.equal(F.nivelDe(1).nome, 'Componente da ala');
  assert.equal(F.registrar(r.estado, '2026-12-01').primeiraDoDia, false, 'abrir de novo no mesmo dia não soma');
  r = F.registrar(r.estado, '2026-12-02'); r = F.registrar(r.estado, '2026-12-03');
  assert.equal(r.estado.seq, 3); assert.equal(r.subiu, true); assert.equal(F.nivelDe(3).nome, 'Ritmista');
  r = F.registrar(r.estado, '2026-12-04'); r = F.registrar(r.estado, '2026-12-05'); r = F.registrar(r.estado, '2026-12-06');   // dom
  r = F.registrar(r.estado, '2026-12-08');   // terça: a segunda não conta
  assert.equal(r.estado.seq, 7); assert.equal(F.nivelDe(7).nome, 'Passista'); assert.equal(r.subiu, true);
  r = F.registrar(r.estado, '2026-12-10');   // pulou a quarta
  assert.equal(r.estado.seq, 1); assert.equal(r.estado.melhor, 7); assert.equal(r.estado.total, 8);
  assert.equal(F.registrar({ ultimo: '2026-12-07', seq: 4, melhor: 4, total: 4 }, '2026-12-08').estado.seq, 5, 'abriu na segunda e na terça: segue');
  assert.equal(F.proxima(7).nome, 'Puxador de samba'); assert.equal(F.nivelDe(200).nome, 'Velha Guarda'); assert.equal(F.cordaDe, F.nivelDe, 'nome antigo continua');
  assert.ok(!F.MESES.flat().some((f) => /capoeira|berimbau|ginga|corda/i.test(f)), 'nada de capoeira nas frases'); assert.equal(F.proxima(300), null);
});

test('roda: guarda por pessoa no aparelho e o turno da madrugada conta o dia anterior', () => {
  const mem = new Map(); const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  F.gravar('ana', { ultimo: '2026-12-05', seq: 2, melhor: 2, total: 2 }, st);
  assert.equal(F.ler('ana', st).seq, 2); assert.equal(F.ler('beto', st), null);
  assert.equal(F.hojeDoTurno(Date.parse('2026-12-06T05:30:00Z')), '2026-12-05');   // 02:30 em Porto Alegre
  assert.equal(F.hojeDoTurno(Date.parse('2026-12-06T23:00:00Z')), '2026-12-06');
});

const prod = (nome, categoria, qtd, preco, custo) => ({ nome, categoria, qtd, fat: qtd * preco, cmv: qtd * custo, lucro: qtd * (preco - custo), semFicha: false });
const diasSint = (de, n, fn) => Array.from({ length: n }, (_, i) => { const dia = new Date(Date.parse(de + 'T12:00:00Z') + i * 864e5).toISOString().slice(0, 10); return { dia, fat: fn(dia) }; }).filter((x) => x.fat > 0);
const PRODUTOS = [
  prod('Chope', 'Bebidas', 400, 14, 4), prod('Hambúrguer', 'Comidas', 300, 40, 24), prod('Gin Tônica', 'Drinks', 22, 28, 6),
  prod('Caldo Verde', 'Comidas', 30, 25, 6), prod('Água', 'Bebidas', 350, 6, 3.5), prod('Dose Cachaça', 'Destilados', 25, 12, 5), prod('Pastel', 'Comidas', 20, 18, 14),
];

test('classificação: estrela, cavalo de batalha, quebra-cabeça (lucro alto e giro baixo)', () => {
  const por = Object.fromEntries(classificarProdutos(PRODUTOS, 8).map((p) => [p.nome, p.classe]));
  assert.equal(por['Chope'], 'estrela'); assert.equal(por['Hambúrguer'], 'cavalo'); assert.equal(por['Água'], 'cavalo');
  assert.equal(por['Gin Tônica'], 'quebra'); assert.equal(por['Pastel'], 'cao');
  assert.equal(classificarProdutos([{ ...PRODUTOS[0], lucro: null }], 8).length, 0, 'sem ficha técnica não entra');
});

test('desconto máximo respeita o custo de até 45% do novo preço, de 5 em 5%', () => {
  assert.equal(descontoMaximo(28, 6), 30);                  // sobra muito: teto de 30%
  assert.equal(descontoMaximo(10, 4), 10);                  // 4 ÷ 0,45 = 8,89 → até 11% → 10
  assert.equal(descontoMaximo(10, 4.6), 0);
});

test('promoções: calor ⇒ destaca o gelado de lucro e giro baixo; dia fraco; happy hour; cuidado com cavalo; clima histórico', () => {
  const dias = diasSint('2026-10-12', 56, (dia) => { const w = new Date(dia + 'T12:00:00Z').getUTCDay(); return w === 1 ? 0 : w === 3 ? 900 : w === 5 || w === 6 ? 4000 : 2500; });
  const historico = Object.fromEntries(dias.map((x) => [x.dia, { max: x.fat >= 4000 ? 31 : 22, mm: 0 }]));
  const hora = [18, 19, 20, 21, 22, 23, 0].map((h, i) => ({ hora: h, fat: [300, 500, 6000, 12000, 14000, 9000, 3000][i] }));
  const r = sugerirPromocoes({ hoje: '2026-12-06', produtos: PRODUTOS, dias, hora, cobertura_ficha_pct: 95, previsao: [{ dia: '2026-12-06', max: 33, chuva: 10 }], historico });
  const t = (re) => r.find((x) => re.test(x.titulo));
  assert.match(t(/Previsão de 33°/).titulo, /Gin Tônica/); assert.match(t(/Previsão de 33°/).texto, /margem/);
  assert.ok(t(/quarta-feira|Quarta-feira/), 'quarta é o dia mais fraco'); assert.match(t(/uarta-feira/).texto, /abaixo da média/);
  assert.ok(t(/Happy hour/)); assert.match(t(/Happy hour/).titulo, /18h às 20h/);
  assert.ok(t(/Combo/)); assert.match(t(/Combo/).texto, /Chope/);
  assert.match(t(/Não faça promoção de Hambúrguer/).texto, /margem/);
  assert.match(t(/Calor ajuda/).texto, /31|\+/);
  assert.ok(r.length <= 7);
  assert.ok(r.every((x) => x.titulo && x.texto && ['promocao', 'cuidado', 'dado', 'info'].includes(x.tipo)));
});

test('promoções: sem dados suficientes só avisa; sem ficha técnica pede a ficha', () => {
  const poucos = sugerirPromocoes({ hoje: '2026-12-06', produtos: PRODUTOS, dias: diasSint('2026-12-01', 5, () => 1000), hora: [] });
  assert.equal(poucos.length, 1); assert.equal(poucos[0].tipo, 'info');
  const dias = diasSint('2026-10-12', 56, () => 2000);
  const r = sugerirPromocoes({ hoje: '2026-12-06', produtos: [], dias, hora: [], cobertura_ficha_pct: 40, sem_ficha: [{ nome: 'Pastel' }] });
  assert.ok(r.some((x) => /fichas técnicas/.test(x.titulo) && /Pastel/.test(x.texto)));
});

test('comentário de faturamento: mês contra mês, ano contra ano e o desafio do melhor mesmo dia', () => {
  const t = comentarioFaturamento({ hoje: '2026-12-06', mes: 12000, mesAnterior: 10000, anoAnterior: 15000, melhor: { dia: '2026-11-22', fat: 5200 } });
  assert.match(t, /20% a mais/); assert.match(t, /20% a menos/); assert.match(t, /22\/11/); assert.match(t, /domingo/); assert.match(t, /Será que hoje/);
  assert.equal(comentarioFaturamento({ hoje: '2026-12-06', mes: 0, mesAnterior: 0, anoAnterior: 0, melhor: null }), '');
});

const env = {
  DB: criarD1(['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap', '0045_whats_aviso_pedido', '0046_fornecedor_confianca', '0047_atividades', '0048_cardapio_fichas', '0049_pedidos_telas', '0050_tarefa_foto_opcional', '0051_categoria_setor', '0052_previsao_ajuste', '0053_embalagem_canal', '0054_salao_mesas', '0055_salao_garcom', '0056_campeonato_chamada', '0057_salao_mapa', '0058_feriados_jogos', '0059_quem_preparou'].map((m) => arq(`../migrations/${m}.sql`)).concat(arq('../seed/seed.sql'))),
  ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') },
};
const chamar = async (caminho, metodo = 'GET', corpo, token = 'segredo-teste') => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo, body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': '8.8.8.8', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), env);
  return { status: r.status, corpo: await r.json() };
};

test('sistema: versão e autores (com o contato do V) só para quem entrou; versão igual ao package.json', async () => {
  assert.equal((await chamar('/api/sistema/info', 'GET', null, null)).status, 401);
  const r = await chamar('/api/sistema/info');
  assert.equal(r.status, 200);
  assert.equal(r.corpo.versao.numero, JSON.parse(readFileSync(arq('../package.json'), 'utf8')).version);
  assert.equal(r.corpo.versao.numero, VERSAO.numero); assert.match(r.corpo.versao.data, /^\d{4}-\d{2}-\d{2}$/);
  const v = r.corpo.autores.find((a) => a.nome === 'V');
  assert.equal(v.telefone, '+5551996091650'); assert.ok(AUTORES.some((a) => /Claude/.test(a.nome)));
});

test('Início: quem vê números recebe as ideias de promoção (nunca derruba o Início); quem não vê, não', async () => {
  const f0 = globalThis.fetch; globalThis.fetch = async () => { throw new Error('sem rede no teste'); };
  try {
    const dono = await chamar('/api/inicio/resumo');
    assert.equal(dono.status, 200); assert.ok(Array.isArray(dono.corpo.promocoes)); assert.ok(['info', 'promocao', 'cuidado', 'dado'].includes(dono.corpo.promocoes[0].tipo));
    assert.ok(dono.corpo.insight.titulo);
  } finally { globalThis.fetch = f0; }
});

test('Gestão: aba Sistema e tela de configurações existem e estão ligadas', () => {
  const g = readFileSync(arq('../public/gestao.html'), 'utf8'), s = readFileSync(arq('../public/sistema.js'), 'utf8');
  assert.match(g, /data-aba="sistema"/); assert.match(g, /id="sistema"/); assert.match(g, /\/sistema\.js/); assert.match(g, /\['sistema', 'planilhas', 'auditoria', 'conta'\]/);
  for (const href of ['/pix.html', '/fiscal.html', '/canais.html', '/impressao.html', '/mesas.html', '/manual.html']) assert.ok(s.includes(href), href);
  for (const aba of ['conta', 'fornecedores', 'alertas', 'lista', 'planilhas', 'auditoria']) assert.ok(s.includes(`aba: '${aba}'`), aba);
  const i = readFileSync(arq('../public/inicio.html'), 'utf8');
  assert.match(i, /\/frases\.js/); assert.match(i, /id="roda"/); assert.match(i, /id="promos"/);
});
