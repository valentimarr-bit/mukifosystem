// Relatórios: gerencial (atraso no preparo contra o tempo padrão, quem fez, cancelamentos) e o registro de quem preparou no KDS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { resumirAtrasos } from '../src/dominio/atrasos.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const migracoes = readdirSync(arq('../migrations/')).filter((f) => f.endsWith('.sql')).sort().map((f) => arq('../migrations/' + f));
const novoEnv = () => ({ DB: criarD1([...migracoes, arq('../seed/seed.sql')]), ASSETS: { fetch: () => new Response('x') }, ADMIN_TOKEN: 'segredo-teste' });
const chamar = async (env, caminho, corpo, metodo) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer segredo-teste' } }), env);
  return { status: r.status, corpo: await r.json().catch(() => null) };
};

test('resumirAtrasos: caipirinha de 15 min entregue em 20 conta como atraso, por produto, pessoa e hora', () => {
  const r = resumirAtrasos([
    { nome: 'Caipirinha', padrao: 15, real: 20, quem: 'Ana', hora: 22, dia: '2026-12-05' },
    { nome: 'Caipirinha', padrao: 15, real: 12, quem: 'Ana', hora: 22, dia: '2026-12-05' },
    { nome: 'Negroni', padrao: 5, real: 9, quem: 'Bruno', hora: 23, dia: '2026-12-05' },
    { nome: 'Negroni', padrao: 5, real: 500, quem: 'Bruno', hora: 23, dia: '2026-12-05' },   // esquecido: fora
  ]);
  assert.equal(r.itens, 3); assert.equal(r.atrasados, 2); assert.equal(r.pct, 67);
  const cai = r.por_produto.find((x) => x.nome === 'Caipirinha');
  assert.deepEqual([cai.feitos, cai.atrasados, cai.pct, cai.media_real, cai.atraso_medio, cai.pior], [2, 1, 50, 16, 5, 5]);
  assert.deepEqual(r.por_pessoa.map((x) => [x.nome, x.atrasados, x.pct]), [['Bruno', 1, 100], ['Ana', 1, 50]], 'empate em atrasos: maior % primeiro');
  assert.deepEqual(r.por_hora.map((x) => x.nome), ['22h', '23h']);
  assert.equal(r.piores[0].nome, 'Caipirinha'); assert.equal(r.piores[0].atraso, 5);
});

test('API: KDS guarda quem preparou e o relatório gerencial mostra o atraso e os cancelamentos', async () => {
  const env = novoEnv(), db = env.DB;
  const prod = await db.prepare('SELECT id, nome FROM produto LIMIT 1').first();
  await db.prepare('UPDATE produto SET tempo_preparo_min = 15, pronta_entrega = 0 WHERE id = ?').bind(prod.id).run();
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  await db.prepare("INSERT INTO pedido (id, numero, dia, origem, status, total, pago_em) VALUES ('p1', 'A1', ?, 'celular', 'recebido', 20, datetime('now'))").bind(hoje).run();
  await db.prepare("INSERT INTO item_pedido (pedido_id, produto_id, nome, quantidade, preco) VALUES ('p1', ?, ?, 1, 20)").bind(prod.id, prod.nome).run();
  assert.equal((await chamar(env, '/api/producao/p1/preparo', { acao: 'preparando' })).status, 200);
  assert.equal((await db.prepare("SELECT preparo_por FROM pedido WHERE id = 'p1'").first()).preparo_por, 'chave-de-emergência');
  // finge que começou há 20 minutos e termina agora: 5 min de atraso contra os 15 do produto
  await db.prepare("UPDATE pedido SET preparo_em = datetime('now', '-20 minutes') WHERE id = 'p1'").run();
  assert.equal((await chamar(env, '/api/producao/p1/preparo', { acao: 'pronto' })).status, 200);
  assert.equal((await db.prepare("SELECT pronto_por FROM item_pedido WHERE pedido_id = 'p1'").first()).pronto_por, 'chave-de-emergência');
  const g = (await chamar(env, `/api/relatorios/gerencial?de=${hoje}&ate=${hoje}`)).corpo;
  assert.equal(g.atrasos.itens, 1); assert.equal(g.atrasos.atrasados, 1);
  const linha = g.atrasos.por_produto[0];
  assert.equal(linha.nome, prod.nome); assert.equal(linha.padrao, 15); assert.ok(linha.atraso_medio >= 4.9 && linha.atraso_medio <= 5.5, String(linha.atraso_medio));
  assert.equal(g.atrasos.por_pessoa[0].nome, 'chave-de-emergência');
  assert.deepEqual(g.cancelamentos, { qtd: 0, valor: 0, por_motivo: [] });
  assert.equal((await chamar(env, '/api/relatorios/gerencial?de=2025-01-01&ate=2026-12-31')).status, 400, 'mais de 1 ano');
});

test('menu: grupo Relatórios e Configurações; tela de relatórios protegida', () => {
  const m = readFileSync(new URL('../public/menu.js', import.meta.url), 'utf8');
  assert.match(m, /\['🗂️ Administrativo', \['\/relatorios\.html#produtos', '\/relatorios\.html#vendas', '\/gestao\.html#caixa-clientes', '\/funcionarios\.html', '\/relatorios\.html#gerencial', '\/gestao\.html#planilhas'\]\]/);
  assert.match(m, /'💵 Caixa do dia e clientes'.*'\/gestao\.html#caixa-clientes', modulos: \['caixa', 'clientes'\]/, 'caixa do dia e clientes num item só');
  assert.match(m, /'👷 Funcionários e escala'.*'\/funcionarios\.html', modulos: \['funcionarios'\]/);
  assert.match(m, /href: '\/gestao\.html#planilhas', modulos: \['excel'\]/);
  assert.match(m, /'📈 Vendas por período'/); assert.match(m, /'🍹 Itens vendidos'/);
  assert.match(m, /'⚙️ Configurações'.*'\/gestao\.html#sistema'/);
  assert.match(readFileSync(new URL('../src/portaria.js', import.meta.url), 'utf8'), /'\/relatorios\.html': \['desempenho', 'financeiro'\]/);
  const h = readFileSync(new URL('../public/relatorios.html', import.meta.url), 'utf8');
  for (const t of ['📈 Vendas por período', '🍹 Itens vendidos', '🧭 Gerencial', '/api/relatorios/gerencial', 'Atrasos por pessoa']) assert.ok(h.includes(t), t);
});
