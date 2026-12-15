// Login: primeiro acesso vira superadmin, troca de senha e passagem do cargo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const env = {
  DB: criarD1([arq('../migrations/0001_inicial.sql'), arq('../migrations/0002_lista_compras.sql'), arq('../migrations/0003_usuarios.sql'), arq('../migrations/0004_fotos.sql'), arq('../migrations/0005_alerta_estoque.sql'), arq('../migrations/0006_venda.sql'), arq('../migrations/0007_cliente.sql'), arq('../migrations/0008_combos.sql'), arq('../migrations/0009_trava_estoque.sql'), arq('../migrations/0010_estoque_recomendado.sql'), arq('../migrations/0011_indices.sql'), arq('../migrations/0012_financeiro.sql'), arq('../migrations/0013_clientes_e_dias.sql'), arq('../migrations/0014_indices_estoque.sql'), arq('../migrations/0015_recuperar_senha.sql'), arq('../migrations/0016_auditoria.sql'), arq('../migrations/0017_tempo_preparo.sql'), arq('../migrations/0018_pronta_entrega.sql'), arq('../migrations/0019_entrega_parcial.sql'), arq('../migrations/0020_carteira.sql'), arq('../migrations/0021_item_pronto.sql'), arq('../migrations/0022_campeonato.sql'), arq('../migrations/0023_gateway.sql'), arq('../migrations/0024_sinuca.sql'), arq('../migrations/0025_nota_fiscal.sql'), arq('../migrations/0026_fiscal.sql'), arq('../migrations/0027_pix_monitor.sql'), arq('../migrations/0028_canais.sql'), arq('../migrations/0029_whatsapp.sql'), arq('../migrations/0030_consentimento_whats.sql'), arq('../migrations/0031_campeonato_nivel.sql'), arq('../migrations/0032_jogador_titulo.sql'), arq('../migrations/0033_sinuca_resultado.sql'), arq('../migrations/0035_seguranca.sql'), arq('../migrations/0037_promocao.sql'), arq('../migrations/0038_converter_promos.sql'), arq('../migrations/0039_foto_original.sql'), arq('../migrations/0040_promo_kit_guri.sql'), arq('../migrations/0041_email_usuario.sql'), arq('../migrations/0042_whats_confirmar.sql'), arq('../migrations/0043_email_confirmacao.sql'), arq('../migrations/0044_infinitetap.sql'), arq('../migrations/0045_whats_aviso_pedido.sql'), arq('../migrations/0046_fornecedor_confianca.sql'), arq('../migrations/0047_atividades.sql'), arq('../migrations/0048_cardapio_fichas.sql'), arq('../migrations/0049_pedidos_telas.sql'), arq('../migrations/0050_tarefa_foto_opcional.sql'), arq('../migrations/0051_categoria_setor.sql'), arq('../migrations/0052_previsao_ajuste.sql'), arq('../migrations/0053_embalagem_canal.sql'), arq('../migrations/0054_salao_mesas.sql'), arq('../migrations/0055_salao_garcom.sql'), arq('../migrations/0056_campeonato_chamada.sql'), arq('../migrations/0057_salao_mapa.sql'), arq('../migrations/0058_feriados_jogos.sql'), arq('../migrations/0059_quem_preparou.sql'), arq('../migrations/0060_sugestao_aplicada.sql'), arq('../migrations/0061_insumo_cadastro.sql'), arq('../seed/seed.sql')]),
  ASSETS: { fetch: () => new Response('estatico') },
  CODIGO_PRIMEIRO_ACESSO: 'codigo-teste',
};
const chamar = async (caminho, corpo, token, method) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: method ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  }), env);
  return { status: r.status, corpo: await r.json() };
};

test('sem ninguém cadastrado, o sistema pede o primeiro acesso e nada de escrita funciona', async () => {
  assert.equal((await chamar('/api/auth/estado')).corpo.primeiroAcesso, true);
  assert.equal((await chamar('/api/listas/atual')).status, 401);
});

let tokenA, tokenB, idB;
test('o primeiro a entrar vira superadmin e o segundo não consegue', async () => {
  assert.equal((await chamar('/api/auth/primeiro-acesso', { nome: 'Ana', senha: '123', codigo: 'codigo-teste', email: 'dono@mukifo.test' })).status, 400); // senha curta
  const r = await chamar('/api/auth/primeiro-acesso', { nome: 'Ana', senha: 'senha-da-ana', codigo: 'codigo-teste', email: 'dono@mukifo.test' });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.usuario.papel, 'superadmin');
  tokenA = r.corpo.token;
  assert.equal((await chamar('/api/auth/primeiro-acesso', { nome: 'Intruso', senha: 'outra-senha', codigo: 'codigo-teste', email: 'dono@mukifo.test' })).status, 409);
  assert.equal((await chamar('/api/auth/estado')).corpo.primeiroAcesso, false);
});

test('entrar: senha errada é recusada; o token libera as rotas com senha', async () => {
  assert.equal((await chamar('/api/auth/entrar', { nome: 'Ana', senha: 'errada' })).status, 401);
  const ok = await chamar('/api/auth/entrar', { nome: 'ana', senha: 'senha-da-ana' }); // nome sem diferenciar maiúscula
  assert.equal(ok.status, 200);
  assert.notEqual((await chamar('/api/listas/atual', null, ok.corpo.token)).status, 401);
  assert.equal((await chamar('/api/auth/eu', null, 'token-falso')).status, 401);
});

test('superadmin cria gerente; gerente não cria ninguém', async () => {
  assert.equal((await chamar('/api/usuarios', { nome: 'Beto', email: 'beto@mukifo.test', senha: 'senha-do-beto' }, tokenA)).status, 200);
  const lista = (await chamar('/api/usuarios', null, tokenA)).corpo;
  idB = lista.find((u) => u.nome === 'Beto').id;
  tokenB = (await chamar('/api/auth/entrar', { nome: 'Beto', senha: 'senha-do-beto' })).corpo.token;
  assert.equal((await chamar('/api/auth/trocar-senha', { senhaAtual: 'senha-do-beto', senhaNova: 'beto-nova-2026' }, tokenB)).status, 200); // senha nova obrigatória no primeiro acesso
  assert.equal((await chamar('/api/usuarios', { nome: 'X', email: 'x@mukifo.test', senha: 'xxxxxxx' }, tokenB)).status, 403);
});

test('trocar a própria senha derruba os outros aparelhos', async () => {
  const outro = (await chamar('/api/auth/entrar', { nome: 'Ana', senha: 'senha-da-ana' })).corpo.token;
  assert.equal((await chamar('/api/auth/trocar-senha', { senhaAtual: 'errada', senhaNova: 'nova-senha-1' }, tokenA)).status, 403);
  assert.equal((await chamar('/api/auth/trocar-senha', { senhaAtual: 'senha-da-ana', senhaNova: 'nova-senha-1' }, tokenA)).status, 200);
  assert.equal((await chamar('/api/auth/eu', null, outro)).status, 401);
  assert.equal((await chamar('/api/auth/eu', null, tokenA)).status, 200);
  assert.equal((await chamar('/api/auth/entrar', { nome: 'Ana', senha: 'nova-senha-1' })).status, 200);
});

test('passar o cargo: exige a senha; quem passa vira gerente e o novo vira superadmin', async () => {
  assert.equal((await chamar('/api/auth/passar-cargo', { usuarioId: idB, senha: 'errada' }, tokenA)).status, 403);
  assert.equal((await chamar('/api/auth/passar-cargo', { usuarioId: idB, senha: 'nova-senha-1' }, tokenA)).status, 200);
  assert.equal((await chamar('/api/auth/eu', null, tokenA)).corpo.usuario.papel, 'gerente');
  assert.equal((await chamar('/api/auth/eu', null, tokenB)).corpo.usuario.papel, 'superadmin');
  assert.equal((await chamar('/api/usuarios', null, tokenA)).status, 403);
});

test('código de primeiro acesso é obrigatório', async () => {
  const env2 = { ...env, DB: criarD1([arq('../migrations/0001_inicial.sql'), arq('../migrations/0002_lista_compras.sql'), arq('../migrations/0003_usuarios.sql'), arq('../migrations/0035_seguranca.sql'), arq('../migrations/0041_email_usuario.sql')]), CODIGO_PRIMEIRO_ACESSO: 'abc123' }; // 0035: tabela de tentativas
  const t = (corpo) => worker.fetch(new Request('https://x.test/api/auth/primeiro-acesso', { method: 'POST', body: JSON.stringify(corpo) }), env2);
  assert.equal((await t({ nome: 'Ana', senha: 'senha-longa', email: 'ana@mukifo.test' })).status, 403);
  const semCodigo = { ...env2, CODIGO_PRIMEIRO_ACESSO: undefined };
  const r = await worker.fetch(new Request('https://x.test/api/auth/primeiro-acesso', { method: 'POST', body: JSON.stringify({ nome: 'Ana', senha: 'senha-longa', email: 'ana@mukifo.test' }) }), semCodigo);
  assert.equal(r.status, 503);
  assert.equal((await t({ nome: 'Ana', senha: 'senha-longa', codigo: 'abc123', email: 'ana@mukifo.test' })).status, 200);
});

test('login de demonstração: vem desligado; ligado, é só de leitura e não recebe o cargo nem aparece na lista', async () => {
  // Desligado por padrão
  assert.equal((await chamar('/api/auth/estado')).corpo.demo, false);
  assert.equal((await chamar('/api/auth/demo', {})).status, 403);

  // Ligado com LOGIN_DEMO = sim
  env.LOGIN_DEMO = 'sim';
  try {
    assert.equal((await chamar('/api/auth/estado')).corpo.demo, true);
    const d = await chamar('/api/auth/demo', {});
    assert.equal(d.status, 200);
    assert.equal(d.corpo.usuario.demo, true);
    const t = d.corpo.token;
    assert.equal((await chamar('/api/auth/eu', null, t)).corpo.usuario.demo, true);
    assert.notEqual((await chamar('/api/listas/atual', null, t)).status, 401);     // lê as telas liberadas
    assert.equal((await chamar('/api/clientes', null, t)).status, 403);            // telas fora da lista ficam fechadas
    assert.equal((await chamar('/api/financeiro/resultado', null, t)).status, 403);
    assert.equal((await chamar('/api/venda/comandas', { mesa: 1 }, t)).status, 401); // escrita recusada
    assert.equal((await chamar('/api/usuarios', { nome: 'Fulano', email: 'fulano@mukifo.test', senha: 'senha-longa' }, t)).status, 401);
    assert.equal((await chamar('/api/auth/entrar', { nome: 'Demonstração', senha: 'qualquer-coisa' })).status, 401);
    const lista = (await chamar('/api/usuarios', null, tokenB)).corpo;
    assert.ok(!lista.some((u) => u.nome === 'Demonstração'));
    assert.equal((await chamar('/api/usuarios', { nome: 'demonstração', email: 'demonstracao@mukifo.test', senha: 'senha-longa' }, tokenB)).status, 400);
    assert.equal((await chamar('/api/auth/sair', {}, t)).status, 200);
    assert.equal((await chamar('/api/auth/eu', null, t)).status, 401);
  } finally { delete env.LOGIN_DEMO; }
});

test('zerar testes: só o superadmin, pede confirmação e preserva o histórico importado', async () => {
  const sa = tokenB, gerente = tokenA;
  await env.DB.prepare("INSERT INTO pedido (id, numero, dia, origem, total) VALUES ('t1', 'A1', '2026-11-25', 'celular', 20), ('h1', 'H1', '2026-10-25', 'relatorio', 30)").run();
  await env.DB.prepare("INSERT INTO item_pedido (pedido_id, produto_id, quantidade, preco) VALUES ('t1', 1, 1, 20)").run().catch(() => {});
  await env.DB.prepare("INSERT INTO cliente (id, nome, pontos, pontos_total) VALUES ('c1', 'Teste', 50, 80)").run();
  assert.equal((await chamar('/api/zerar-testes', { confirmar: 'ZERAR' }, gerente)).status, 403);
  assert.equal((await chamar('/api/zerar-testes', {}, sa)).status, 400);
  const r = await chamar('/api/zerar-testes', { confirmar: 'ZERAR' }, sa);
  assert.equal(r.status, 200);
  const restam = (await env.DB.prepare('SELECT id FROM pedido').all()).results.map((x) => x.id);
  assert.ok(restam.includes('h1') && !restam.includes('t1'));
  const c = await env.DB.prepare("SELECT pontos, pontos_total FROM cliente WHERE id = 'c1'").first();
  assert.deepEqual([c.pontos, c.pontos_total], [0, 0]);
});
