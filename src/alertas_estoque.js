// Aviso ativo de falta de estoque: o que acabou, o que vai acabar antes da próxima compra e o que passou do nível de alerta.
// Não depende do dono abrir a lista: a tela Início e a Gestão perguntam aqui.
import { json, carregarInsumos, carregarProdutos, carregarHistorico, estoqueAtual, folga } from './api.js';
import { lerFolgasConfianca } from './insumos.js';
import { carregarFatores } from './previsao.js';
import { diaDoTurno } from './venda.js';
import { mediasPorDia, consumoPorDia, painelEstoque, sugestaoCompra, posicaoDoDia } from './dominio/estoque.js';

const DIAS_COMPRA = [1, 4];   // segunda e quinta (getUTCDay)
const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const r2 = (n) => Math.round(n * 100) / 100;
const somar = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const dow = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();

/** Próxima compra (segunda ou quinta) depois de `hoje`. */
export function proximaCompra(hoje) {
  for (let n = 1; n <= 7; n++) if (DIAS_COMPRA.includes(dow(somar(hoje, n)))) return somar(hoje, n);
  return somar(hoje, 3);
}

/**
 * Dia em que o estoque zera, andando dia a dia a partir de hoje com o consumo médio daquele dia da semana.
 * Hoje conta pela metade (o bar abre à noite, parte do dia já passou ou ainda vem): aqui conta inteiro, por segurança.
 * Devolve a data ISO, ou null se dura mais de `limite` dias.
 */
export function diaQueAcaba(atual, consumo, hoje, limite = 14) {
  let resto = atual;
  for (let n = 0; n <= limite; n++) {
    const d = somar(hoje, n), k = posicaoDoDia(d);
    if (k < 0) continue;   // segunda: fechado
    resto -= consumo[k] ?? 0;
    if (resto <= 1e-9) return d;
  }
  return null;
}

export async function alertasEstoque(db, hoje = diaDoTurno()) {
  const [insumos, produtos, historico, atual, f, fc] = await Promise.all([
    carregarInsumos(db), carregarProdutos(db), carregarHistorico(db), estoqueAtual(db), folga(db), lerFolgasConfianca(db)]);
  const consumo = consumoPorDia(insumos, produtos, mediasPorDia(historico));
  const painel = painelEstoque({ insumos, produtos, historico, atual, dia: 'quinta', folga: f, folgaConfianca: fc, fatores: await carregarFatores(db) });
  const porNome = new Map(insumos.map((i) => [i.nome, i]));
  const compra = proximaCompra(hoje);
  // "Acabou" só vale para item que já foi comprado ou contado: cadastro novo, nunca abastecido, não é falta.
  const { results: ja } = await db.prepare(`SELECT id FROM insumo i WHERE EXISTS (SELECT 1 FROM movimento_estoque WHERE insumo_id = i.id AND tipo <> 'venda') OR EXISTS (SELECT 1 FROM contagem WHERE insumo_id = i.id)`).all();
  const abastecido = new Set(ja.map((x) => x.id));
  const itens = [];
  for (const l of painel) {
    const i = porNome.get(l.insumo);
    if (!i || i.ativo === 0 || i.controla_estoque === 0) continue;
    const acaba = diaQueAcaba(l.atual, consumo.get(l.insumo) ?? [], hoje);
    const consome = (consumo.get(l.insumo) ?? []).some((v) => v > 0);
    let nivel = null;
    if (l.atual <= 0) nivel = abastecido.has(i.id) && (consome || i.minimo_alerta != null) ? 'acabou' : null;
    else if (acaba && acaba < compra) nivel = 'vai_faltar';
    else if (i.minimo_alerta != null && l.atual <= i.minimo_alerta) nivel = 'alerta';
    if (!nivel) continue;
    const alvo = Math.max(l.minimo_segunda, l.minimo_quinta);
    itens.push({
      insumo_id: i.id, insumo: l.insumo, embalagem: i.embalagem, nivel, tem: r2(l.atual), acaba_em: nivel === 'acabou' ? hoje : acaba,
      acaba_dia: nivel === 'acabou' ? 'agora' : acaba ? SEMANA[dow(acaba)] : null, comprar: sugestaoCompra(i, alvo, l.atual), fornecedor: i.fornecedor ?? null,
    });
  }
  const ordem = { acabou: 0, vai_faltar: 1, alerta: 2 };
  itens.sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || (a.acaba_em ?? '9').localeCompare(b.acaba_em ?? '9') || a.insumo.localeCompare(b.insumo, 'pt-BR'));
  const conta = (n) => itens.filter((x) => x.nivel === n).length;
  return { hoje, proxima_compra: compra, proxima_compra_dia: SEMANA[dow(compra)], total: itens.length, acabou: conta('acabou'), vai_faltar: conta('vai_faltar'), alerta: conta('alerta'), itens };
}

export async function getAlertasEstoque(env) { return json(await alertasEstoque(env.DB)); }
