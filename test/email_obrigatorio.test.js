// E-mail obrigatório em todo login: primeiro acesso, cadastro de pessoas, troca do e-mail e tela que pede o e-mail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { criarD1 } from './d1-falso.js';

const arq = (p) => fileURLToPath(new URL(p, import.meta.url));
const novoEnv = () => ({
  DB: criarD1([arq('../migrations/0001_inicial.sql'), arq('../migrations/0002_lista_compras.sql'), arq('../migrations/0003_usuarios.sql'), arq('../migrations/0004_fotos.sql'), arq('../migrations/0005_alerta_estoque.sql'), arq('../migrations/0006_venda.sql'), arq('../migrations/0007_cliente.sql'), arq('../migrations/0008_combos.sql'), arq('../migrations/0009_trava_estoque.sql'), arq('../migrations/0010_estoque_recomendado.sql'), arq('../migrations/0011_indices.sql'), arq('../migrations/0012_financeiro.sql'), arq('../migrations/0013_clientes_e_dias.sql'), arq('../migrations/0014_indices_estoque.sql'), arq('../migrations/0015_recuperar_senha.sql'), arq('../migrations/0016_auditoria.sql'), arq('../migrations/0017_tempo_preparo.sql'), arq('../migrations/0018_pronta_entrega.sql'), arq('../migrations/0019_entrega_parcial.sql'), arq('../migrations/0020_carteira.sql'), arq('../migrations/0021_item_pronto.sql'), arq('../migrations/0022_campeonato.sql'), arq('../migrations/0023_gateway.sql'), arq('../migrations/0024_sinuca.sql'), arq('../migrations/0025_nota_fiscal.sql'), arq('../migrations/0026_fiscal.sql'), arq('../migrations/0027_pix_monitor.sql'), arq('../migrations/0028_canais.sql'), arq('../migrations/0029_whatsapp.sql'), arq('../migrations/0030_consentimento_whats.sql'), arq('../migrations/0031_campeonato_nivel.sql'), arq('../migrations/0032_jogador_titulo.sql'), arq('../migrations/0033_sinuca_resultado.sql'), arq('../migrations/0034_cancelamento.sql'), arq('../migrations/0035_seguranca.sql'), arq('../migrations/0037_promocao.sql'), arq('../migrations/0038_converter_promos.sql'), arq('../migrations/0039_foto_original.sql'), arq('../migrations/0040_promo_kit_guri.sql'), arq('../migrations/0041_email_usuario.sql'), arq('../migrations/0042_whats_confirmar.sql'), arq('../migrations/0043_email_confirmacao.sql'), arq('../migrations/0044_infinitetap.sql'), arq('../migrations/0045_whats_aviso_pedido.sql'), arq('../migrations/0046_fornecedor_confianca.sql'), arq('../migrations/0047_atividades.sql'), arq('../migrations/0048_cardapio_fichas.sql'), arq('../migrations/0049_pedidos_telas.sql'), arq('../migrations/0050_tarefa_foto_opcional.sql'), arq('../migrations/0051_categoria_setor.sql'), arq('../migrations/0052_previsao_ajuste.sql'), arq('../migrations/0053_embalagem_canal.sql'), arq('../migrations/0054_salao_mesas.sql'), arq('../migrations/0055_salao_garcom.sql'), arq('../migrations/0056_campeonato_chamada.sql'), arq('../migrations/0057_salao_mapa.sql'), arq('../migrations/0058_feriados_jogos.sql'), arq('../migrations/0059_quem_preparou.sql'), arq('../migrations/0060_sugestao_aplicada.sql'), arq('../migrations/0061_insumo_cadastro.sql'), arq('../seed/seed.sql')]),
  ASSETS: { fetch: () => new Response('estatico') },
  CODIGO_PRIMEIRO_ACESSO: 'codigo-teste',
});
let env = novoEnv();
const chamar = async (caminho, corpo, token, method, e = env) => {
  const r = await worker.fetch(new Request('https://mukifo.test' + caminho, {
    method: method ?? (corpo ? 'POST' : 'GET'), body: corpo ? JSON.stringify(corpo) : undefined,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  }), e);
  return { status: r.status, corpo: await r.json() };
};


const chamarCom = (...a) => chamar(...a);

test('primeiro acesso sem e-mail é recusado com 400', async () => {
  env = novoEnv();
  const r = await chamar('/api/auth/primeiro-acesso', { nome: 'Ana', senha: 'senha-da-ana', codigo: 'codigo-teste' });
  assert.equal(r.status, 400);
  assert.equal(r.corpo.erro, 'O e-mail é obrigatório.');
  assert.equal((await chamar('/api/auth/estado')).corpo.primeiroAcesso, true);
});

test('criar pessoa sem e-mail é recusado; e-mail repetido também', async () => {
  env = novoEnv();
  const dono = await chamar('/api/auth/primeiro-acesso', { nome: 'Ana', senha: 'senha-da-ana', codigo: 'codigo-teste', email: 'ana@mukifo.test' });
  const tok = dono.corpo.token;
  const semEmail = await chamar('/api/usuarios', { nome: 'Bia', senha: 'senha-da-bia' }, tok);
  assert.equal(semEmail.status, 400);
  assert.equal(semEmail.corpo.erro, 'O e-mail é obrigatório.');
  assert.equal((await chamar('/api/usuarios', { nome: 'Bia', senha: 'senha-da-bia', email: 'bia@mukifo.test' }, tok)).status, 200);
  assert.equal((await chamar('/api/usuarios', { nome: 'Caio', senha: 'senha-do-caio', email: 'BIA@mukifo.test' }, tok)).status, 409);
});

test('o Dono não consegue tirar o e-mail de ninguém (PUT e meu-email)', async () => {
  env = novoEnv();
  const dono = await chamar('/api/auth/primeiro-acesso', { nome: 'Ana', senha: 'senha-da-ana', codigo: 'codigo-teste', email: 'ana@mukifo.test' });
  const tok = dono.corpo.token;
  await chamar('/api/usuarios', { nome: 'Bia', senha: 'senha-da-bia', email: 'bia@mukifo.test' }, tok);
  const bia = (await chamar('/api/usuarios', null, tok)).corpo.find((u) => u.nome === 'Bia');
  const r = await chamar('/api/usuarios/' + bia.id, { email: '' }, tok, 'PUT');
  assert.equal(r.status, 400);
  assert.equal(r.corpo.erro, 'O e-mail é obrigatório.');
  const m = await chamar('/api/auth/meu-email', { email: '  ' }, tok, 'PUT');
  assert.equal(m.status, 400);
  assert.equal(m.corpo.erro, 'O e-mail é obrigatório.');
});

test('sem e-mail, a API recusa tudo com 403 faltaEmail; meu-email libera', async () => {
  env = novoEnv();
  const dono = await chamar('/api/auth/primeiro-acesso', { nome: 'Ana', senha: 'senha-da-ana', codigo: 'codigo-teste', email: 'ana@mukifo.test' });
  const tok = dono.corpo.token;
  await chamar('/api/usuarios', { nome: 'Bia', senha: 'senha-da-bia', email: 'bia@mukifo.test' }, tok);
  await env.DB.prepare("UPDATE usuario SET email = NULL WHERE nome = 'Bia'").run();
  const login = await chamar('/api/auth/entrar', { nome: 'Bia', senha: 'senha-da-bia' });
  assert.equal(login.status, 200);
  const trocou = await chamar('/api/auth/trocar-senha', { senhaAtual: 'senha-da-bia', senhaNova: 'senha-bia-nova' }, login.corpo.token);
  assert.equal(trocou.status, 200);
  const bTok = (await chamar('/api/auth/entrar', { nome: 'Bia', senha: 'senha-bia-nova' })).corpo.token;
  const bloqueado = await chamar('/api/usuarios', null, bTok);
  assert.equal(bloqueado.status, 403);
  assert.equal(bloqueado.corpo.faltaEmail, true);
  assert.equal(bloqueado.corpo.erro, 'Cadastre seu e-mail para continuar.');
  assert.equal((await chamar('/api/auth/eu', null, bTok)).corpo.usuario.faltaEmail, true);
  assert.equal((await chamar('/api/auth/meu-email', { email: 'bia@mukifo.test' }, bTok, 'PUT')).status, 200);
  assert.equal((await chamar('/api/auth/eu', null, bTok)).corpo.usuario.faltaEmail, false);
  assert.equal((await chamar('/api/usuarios', null, bTok)).status, 403);   // Bia é gerente: lista é só do Dono
});
