// App da sinuca (/sinuca-app): o primeiro cliente vira Diretor, ele usa só a gestão da sinuca, e passa o cargo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';
import { fileURLToPath } from 'node:url';
const arq = (p) => fileURLToPath(new URL(p, import.meta.url));

const env = { DB: criarD1(['0001_inicial', '0002_lista_compras', '0003_usuarios', '0004_fotos', '0005_alerta_estoque', '0006_venda', '0007_cliente', '0008_combos', '0009_trava_estoque', '0010_estoque_recomendado', '0011_indices', '0012_financeiro', '0013_clientes_e_dias', '0014_indices_estoque', '0015_recuperar_senha', '0016_auditoria', '0017_tempo_preparo', '0018_pronta_entrega', '0019_entrega_parcial', '0020_carteira', '0021_item_pronto', '0022_campeonato', '0023_gateway', '0024_sinuca', '0025_nota_fiscal', '0026_fiscal', '0027_pix_monitor', '0028_canais', '0029_whatsapp', '0030_consentimento_whats', '0031_campeonato_nivel', '0032_jogador_titulo', '0033_sinuca_resultado', '0035_seguranca', '0037_promocao', '0038_converter_promos', '0039_foto_original', '0040_promo_kit_guri', '0041_email_usuario', '0042_whats_confirmar', '0043_email_confirmacao', '0044_infinitetap', '0045_whats_aviso_pedido', '0046_fornecedor_confianca', '0047_atividades', '0048_cardapio_fichas', '0049_pedidos_telas', '0050_tarefa_foto_opcional', '0051_categoria_setor', '0052_previsao_ajuste', '0053_embalagem_canal', '0054_salao_mesas', '0055_salao_garcom', '0056_campeonato_chamada', '0057_salao_mapa', '0058_feriados_jogos', '0059_quem_preparou', '0060_sugestao_aplicada', '0061_insumo_cadastro'].map((m) => arq(`../migrations/${m}.sql`))), ADMIN_TOKEN: 'segredo-teste', ASSETS: { fetch: () => new Response('x') } };
let ip = 10, n = 0;
const chamar = async (caminho, metodo = 'GET', corpo, cab = {}, token = 'segredo-teste') => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, { method: metodo, body: corpo ? JSON.stringify(corpo) : undefined, redirect: 'manual',
    headers: { 'content-type': 'application/json', 'CF-Connecting-IP': `9.8.7.${ip++ % 250}`, ...(token ? { authorization: `Bearer ${token}` } : {}), ...cab } }), env);
  return { status: r.status, corpo: await r.json().catch(() => null), local: r.headers.get('location') };
};
const cliente = async (nome) => { const r = await chamar('/api/conta/cadastro', 'POST', { nome, email: `sa${n++}@email.com`, senha: 'segredo1', aceite: true }, {}, null); return { h: { 'X-Sessao-Cliente': r.corpo.token }, id: r.corpo.cliente.id }; };
const C = (c, caminho, m = 'GET', corpo) => chamar(caminho, m, corpo, c.h, null);
const cfg = (chave, valor) => env.DB.prepare('INSERT INTO configuracao (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor').bind(chave, valor).run();

let ana, bia, caio;
test('o primeiro a entrar vira Diretor; o segundo não', async () => {
  assert.equal((await chamar('/api/sinuca-app/eu', 'GET', undefined, {}, null)).status, 401);
  ana = await cliente('Ana Lima'); bia = await cliente('Bia Rocha'); caio = await cliente('Caio Dias');
  const a = await C(ana, '/api/sinuca-app/eu'); assert.equal(a.status, 200); assert.equal(a.corpo.diretor, true);
  const b = await C(bia, '/api/sinuca-app/eu'); assert.equal(b.corpo.diretor, false); assert.equal(b.corpo.diretor_nome, 'Ana Lima');
  assert.equal((await C(ana, '/api/sinuca-app/eu')).corpo.diretor, true);   // abrir de novo não muda nada
});

test('Diretor usa a gestão da sinuca; jogador não; ninguém vê o resto do sistema', async () => {
  assert.equal((await C(ana, '/api/campeonato/gestao')).status, 200);
  assert.equal((await C(ana, '/api/sinuca/gestao')).status, 200);
  const camp = await C(ana, '/api/campeonato/gestao/campeonatos', 'POST', { nome: 'Copa de hoje' }); assert.equal(camp.status, 201);
  assert.equal((await C(bia, '/api/campeonato/gestao')).status, 403);
  assert.equal((await C(bia, '/api/sinuca/gestao')).status, 403);
  assert.equal((await C(bia, '/api/campeonato/gestao/campeonatos', 'POST', { nome: 'X' })).status, 403);
  // só a equipe: convites por WhatsApp e o local do bar
  assert.equal((await C(ana, '/api/campeonato/gestao/whats')).status, 403);
  assert.equal((await C(ana, '/api/sinuca/gestao/local', 'POST', { lat: -30, lng: -51 })).status, 403);
  // o resto do sistema continua fechado para o Diretor
  for (const r of ['/api/estoque', '/api/clientes', '/api/financeiro/resumo', '/api/desempenho', '/api/usuarios', '/api/venda/historico', '/api/fornecedores', '/api/producao'])
    assert.ok([401, 403].includes((await C(ana, r)).status), r);
  // a equipe segue entrando normalmente
  assert.equal((await chamar('/api/campeonato/gestao')).status, 200);
});

test('Diretor passa o cargo; só existe um por vez', async () => {
  assert.equal((await C(bia, '/api/sinuca-app/pessoas?q=Ca')).status, 403);
  const busca = await C(ana, '/api/sinuca-app/pessoas?q=Bia'); assert.equal(busca.status, 200);
  assert.equal(busca.corpo.pessoas[0].id, bia.id); assert.match(busca.corpo.pessoas[0].email, /\*\*\*@/);   // e-mail mascarado
  assert.equal((await C(bia, '/api/sinuca-app/diretor', 'POST', { cliente_id: caio.id })).status, 403);   // jogador não passa cargo
  assert.equal((await C(ana, '/api/sinuca-app/diretor', 'POST', { cliente_id: 'cli-naoexiste' })).status, 404);
  const p = await C(ana, '/api/sinuca-app/diretor', 'POST', { cliente_id: bia.id }); assert.equal(p.status, 200); assert.equal(p.corpo.diretor_nome, 'Bia Rocha');
  assert.equal((await C(ana, '/api/sinuca-app/eu')).corpo.diretor, false);
  assert.equal((await C(bia, '/api/sinuca-app/eu')).corpo.diretor, true);
  assert.equal((await C(ana, '/api/campeonato/gestao')).status, 403);
  assert.equal((await C(bia, '/api/campeonato/gestao')).status, 200);
  assert.equal((await C(ana, '/api/sinuca-app/diretor', 'POST', { cliente_id: caio.id })).status, 403);   // ex-diretor não manda mais
});

test('módulo campeonato desligado pelo Dono fecha o app e a gestão do Diretor', async () => {
  await cfg('modulos_desligados', JSON.stringify(['campeonato']));
  assert.equal((await C(bia, '/api/sinuca-app/eu')).status, 403);
  assert.equal((await C(bia, '/api/campeonato/gestao')).status, 403);
  await cfg('modulos_desligados', '[]');
  assert.equal((await C(bia, '/api/campeonato/gestao')).status, 200);
});

test('portaria: mesa do campeonato e mesas abrem no app só com ?app=sinuca', async () => {
  const sem = await chamar('/torneio.html', 'GET', undefined, {}, null); assert.equal(sem.status, 302);
  assert.equal((await chamar('/mesas', 'GET', undefined, {}, null)).status, 302);
  const com = await worker.fetch(new Request('https://mukifo.test/torneio.html?app=sinuca'), env); assert.equal(com.status, 200);
  const com2 = await worker.fetch(new Request('https://mukifo.test/mesas?app=sinuca'), env); assert.equal(com2.status, 200);
  assert.equal((await chamar('/venda.html?app=sinuca', 'GET', undefined, {}, null)).status, 302);   // o resto não abre
});
