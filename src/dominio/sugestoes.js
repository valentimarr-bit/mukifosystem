// Motor de sugestões de lucro (funções puras, sem banco). Cada sugestão vem com o ganho estimado em R$ e,
// quando dá, com uma AÇÃO pronta para o botão "Implementar" (criar promoção, mudar preço, criar combo, pausar promoção).
//
// Como pensa (resumo para quem mantém):
// 1. Elasticidade de preço de cada produto: quanto a venda sobe quando o preço cai. Medida dos próprios dados do bar
//    (dias em que o produto foi vendido por preços diferentes, ex.: promoções antigas), corrigida pelo movimento do dia.
//    Com pouco dado, puxa para um valor de referência da categoria (cerveja reage mais a preço que água).
// 2. Promoção só onde ela não canibaliza: nos horários e dias fracos o desconto vale só para quem já viria ali, e o
//    cliente a mais ainda pede outras coisas (efeito "puxa"). No pico, desconto é dinheiro jogado fora.
// 3. Ponto de empate: quanto a venda precisa subir para o desconto se pagar. Só sugere quando a estimativa passa disso.
// 4. Testa descontos de 5 em 5% e escolhe o que dá MAIS LUCRO (não mais venda), respeitando o custo até 45% do preço.
// 5. Produtos que vendem igual com preço maior (pouco sensíveis): sugere reajuste.
// 6. Combos pela cesta: o que vende muito + o que tem margem boa e quase nunca vai junto.
// 7. Mede as promoções que já estão valendo e manda pausar a que dá prejuízo.
// 8. Estoque parado (insumo para mais de 45 dias): dá prioridade a promover o produto que gasta esse insumo.

export const CMV_ALVO = 0.45;          // depois do desconto, o custo não passa de 45% do preço
export const DESCONTO_MAX = 30;        // %
export const DURACAO_TESTE = 28;       // dias: toda promoção sugerida vem com prazo; o sistema mede e avisa
export const CALOR = 28;
const FRAC_NOVOS = 0.3;                // fração das unidades a mais que vêm de cliente a mais (que pede outras coisas)
const ENCOLHE = 6;                     // "peso" do valor de referência da categoria contra os dados do bar
const NOME_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const GELADO = /cerveja|chope|chopp|gin|t[oô]nica|caipir|drink|suco|sorvete|refri|[aá]gua|spritz|mojito|aperol|sem [aá]lcool|gelad|long ?neck|lat[aã]o/i;
const QUENTE = /caldo|sopa|fondue|whisk|vinho|cacha[cç]a|caf[eé]|quent[aã]o|conhaque|licor|por[cç][aã]o|pastel/i;
const REFERENCIA = [   // elasticidade de referência (literatura de bares e restaurantes), usada até haver dado próprio
  [/cerveja|chope|chopp|long ?neck|lat[aã]o|heineken|brahma|skol|stella|original|amstel|budweiser|corona|spaten/i, -1.8, 'cerveja'],
  [/drink|caipir|gin|t[oô]nica|spritz|mojito|aperol|negroni|batida|coquetel/i, -1.5, 'drinks'],
  [/dose|destilad|whisk|vodka|cacha[cç]a|tequila|\brum\b|licor|conhaque|jameson|jack/i, -1.3, 'destilados'],
  [/[aá]gua|refri|refrigerante|suco|energ[eé]tico|coca|guaran[aá]|t[oô]nica zero|soda/i, -0.7, 'refrigerante e água'],
  [/por[cç][aã]o|petisco|pastel|batata|frango|hamb[uú]rguer|lanche|prato|comida|caldo|bolinho|xis|tábua|t[aá]bua/i, -1.1, 'comida'],
];

export const r2 = (n) => Math.round(n * 100) / 100;
export const brl = (n) => (n < 0 ? '-' : '') + 'R$ ' + Math.abs(Number(n)).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const reais = (n) => (n < 0 ? '-' : '') + 'R$ ' + Math.round(Math.abs(n)).toLocaleString('pt-BR');
const pct = (n) => Math.round(n);
const media = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);
const dowDe = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const somarDia = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const hh = (h) => String(h % 24).padStart(2, '0') + ':00';
const ordH = (h) => (h < 6 ? h + 24 : h);   // o turno passa da meia-noite
const um = (n) => n.toFixed(1).replace('.', ',').replace(',0', '');

/** Preço "de cardápio": até R$ 30 de 50 em 50 centavos; acima, de real em real. modo: 'baixo' | 'perto'. */
export function precoBonito(x, modo = 'perto') {
  const passo = x < 30 ? 0.5 : 1;
  const f = modo === 'baixo' ? Math.floor : Math.round;
  return r2(Math.max(passo, f(x / passo + 1e-9) * passo));
}

/** Elasticidade de referência pela categoria/nome do produto. */
export function elasticidadeReferencia(p) {
  const t = `${p.nome} ${p.categoria ?? ''}`;
  for (const [re, e, grupo] of REFERENCIA) if (re.test(t)) return { e, grupo };
  return { e: -1.2, grupo: 'cardápio em geral' };
}

/**
 * Elasticidade medida nos dados: regressão (log) da venda do produto, corrigida pelo movimento do dia, contra o preço pago.
 * dias: [{dia, qtd, preco}] do produto; movimento: Map dia → faturamento da casa.
 * Devolve { e, n, fonte, grupo } já "encolhida" para a referência quando há pouco dado.
 */
export function estimarElasticidade(p, dias = [], movimento = new Map()) {
  const ref = elasticidadeReferencia(p);
  const pts = dias.filter((d) => d.qtd > 0 && d.preco > 0 && (movimento.get(d.dia) ?? 0) > 0)
    .map((d) => ({ x: Math.log(d.preco), y: Math.log(d.qtd / (movimento.get(d.dia) / 1000)), preco: d.preco }));
  if (pts.length < 6) return { e: ref.e, n: 0, fonte: 'referencia', grupo: ref.grupo };
  // quantos dias com preço diferente do mais comum (pelo menos 3% de diferença): é o que informa a elasticidade
  const moda = [...pts.reduce((m, q) => m.set(Math.round(q.preco * 2) / 2, (m.get(Math.round(q.preco * 2) / 2) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0][0];
  const n = pts.filter((q) => Math.abs(q.preco / moda - 1) >= 0.03).length;
  if (n < 3) return { e: ref.e, n: 0, fonte: 'referencia', grupo: ref.grupo };
  const mx = media(pts.map((q) => q.x)), my = media(pts.map((q) => q.y));
  const sxx = pts.reduce((s, q) => s + (q.x - mx) ** 2, 0), sxy = pts.reduce((s, q) => s + (q.x - mx) * (q.y - my), 0);
  if (sxx < 1e-6) return { e: ref.e, n: 0, fonte: 'referencia', grupo: ref.grupo };
  const bruto = Math.max(-4, Math.min(-0.2, sxy / sxx));
  const e = (n * bruto + ENCOLHE * ref.e) / (n + ENCOLHE);
  return { e: Math.round(e * 100) / 100, n, fonte: 'dados', grupo: ref.grupo };
}

/** Confiança da estimativa: muita variação de preço observada = alta. */
const confiancaDe = (el, extra = 0) => (el.fonte === 'dados' && el.n + extra >= 8 ? 'alta' : el.fonte === 'dados' || extra >= 3 ? 'media' : 'baixa');

/**
 * Resultado de mudar o preço de P0 para P1 numa janela onde se vendem q0 unidades por semana (ou por ocorrência).
 * halo = lucro dos outros itens que o cliente a mais pede junto, por unidade a mais.
 */
export function simular({ q0, P0, P1, custo, e, halo = 0 }) {
  const m = Math.min(2.5, (P1 / P0) ** e);
  const antes = q0 * (P0 - custo), depois = q0 * m * (P1 - custo), extra = Math.max(0, q0 * (m - 1)) * halo;
  return { m, ganho: depois - antes + extra, q1: q0 * m, empate: P1 < P0 && P1 > custo ? (P0 - custo) / (P1 - custo) - 1 : null };
}

/** Melhor desconto (5 em 5%) para uma janela; null quando nenhum dá lucro. */
export function melhorDesconto({ q0, P0, custo, e, halo = 0, maximo = DESCONTO_MAX }) {
  let melhor = null;
  for (let d = 5; d <= maximo; d += 5) {
    const P1 = precoBonito(P0 * (1 - d / 100), 'baixo');
    if (P1 >= P0 || P1 <= custo || custo / P1 > CMV_ALVO || (1 - P1 / P0) * 100 > maximo + 0.5) continue;
    const s = simular({ q0, P0, P1, custo, e, halo });
    const pess = simular({ q0, P0, P1, custo, e: e * 0.6, halo }), otim = simular({ q0, P0, P1, custo, e: e * 1.4, halo });
    const real = Math.round((1 - P1 / P0) * 100);
    if (!melhor || s.ganho > melhor.ganho) melhor = { d: real, P1, ...s, faixa: [pess.ganho, otim.ganho] };
  }
  return melhor && melhor.ganho > 0 ? melhor : null;
}

/** A célula (dia da semana, hora) cai na janela? */
function naJanela(w, dow, hora) {
  if (w.dias && !w.dias.includes(dow)) return false;
  if (w.h1 == null) return true;
  const o = ordH(hora), fim = w.h2 === 24 || w.h2 == null ? 24 : ordH(w.h2);
  return o >= ordH(w.h1) && o < fim;
}

/** Linha de janela de promoção (dias da semana e horário) que a API de promoções aceita. */
function janelaPromo(w, hoje) {
  const j = { dias: w.dias ? w.dias.join(',') : null, hora_inicio: w.h1 != null ? hh(w.h1) : null, hora_fim: w.h1 != null ? hh(w.h2) : null };
  if (w.data) return { ...j, data_inicio: w.data, data_fim: w.data };
  return { ...j, data_inicio: hoje, data_fim: somarDia(hoje, DURACAO_TESTE - 1) };
}

/** Janelas candidatas a promoção: happy hour antes do pico, dia mais fraco, sempre; e o dia de calor/frio da previsão. */
export function janelasCandidatas({ grade = [], dias = [], previsao = [], hoje, efeitoCalor = null }) {
  const out = [{ chave: 'sempre', nome: 'todos os dias', dias: null, h1: null, fraca: false, porSemana: true }];
  const abertos = [...new Set(dias.filter((x) => x.fat > 0).map((x) => dowDe(x.dia)))].filter((k) => k !== 1).sort();
  // por hora (soma de todos os dias): pico e as horas fracas antes dele
  const porHora = new Map();
  for (const c of grade) porHora.set(c.hora, (porHora.get(c.hora) ?? 0) + c.fat);
  const hs = [...porHora.entries()].filter(([, f]) => f > 0);
  if (hs.length >= 4) {
    const [hp, fp] = hs.sort((a, b) => b[1] - a[1])[0];
    const fracas = hs.filter(([h, f]) => ordH(h) < ordH(hp) && f <= fp * 0.35).map(([h]) => h).sort((a, b) => ordH(a) - ordH(b));
    // só um bloco contínuo encostado no pico (ou quase): o happy hour
    if (fracas.length) {
      let fim = fracas[fracas.length - 1], ini = fim;
      for (let i = fracas.length - 2; i >= 0 && ordH(fracas[i]) === ordH(ini) - 1; i--) ini = fracas[i];
      out.push({ chave: `hh${ini}-${fim + 1}`, nome: `happy hour (${ini}h às ${(fim + 1) % 24}h)`, dias: abertos.length ? abertos : null, h1: ini, h2: (fim + 1) % 24 === 0 ? 24 : fim + 1, fraca: true, porSemana: true });
    }
  }
  // dia da semana mais fraco
  const porDia = new Map();
  for (const x of dias) { const k = dowDe(x.dia); if (k === 1 || !(x.fat > 0)) continue; (porDia.get(k) ?? porDia.set(k, []).get(k)).push(x.fat); }
  const md = [...porDia.entries()].filter(([, l]) => l.length >= 2).map(([k, l]) => ({ k, m: media(l) }));
  if (md.length >= 4) {
    const fraco = [...md].sort((a, b) => a.m - b.m)[0], outros = media(md.filter((x) => x.k !== fraco.k).map((x) => x.m));
    if (outros > 0 && fraco.m <= outros * 0.75) out.push({ chave: `dia${fraco.k}`, nome: `toda ${NOME_DIA[fraco.k]}`, dias: [fraco.k], h1: null, fraca: true, porSemana: true, quedaPct: pct((1 - fraco.m / outros) * 100) });
  }
  // clima: hoje ou amanhã com calor ou frio forte (promoção de um dia só, para o produto que combina)
  for (const c of previsao.slice(0, 2)) {
    if (!c?.dia || c.dia < hoje || dowDe(c.dia) === 1) continue;
    const quer = c.max >= CALOR ? 'gelado' : c.max <= 14 ? 'quente' : null;
    if (!quer) continue;
    out.push({ chave: `clima${c.dia}`, nome: `${c.dia === hoje ? 'hoje' : 'amanhã'} (${c.max}°)`, dias: [dowDe(c.dia)], h1: null, data: c.dia, fraca: true, porSemana: false, clima: quer, max: c.max,
      fator: quer === 'gelado' && efeitoCalor != null ? Math.max(1, 1 + efeitoCalor / 100) : 1.1 });
    break;
  }
  return out;
}

/** Quanto do produto (fração da semana) cai na janela: pelo próprio produto quando há dado por hora, senão pela casa. */
function fracaoNaJanela(w, gradeProd, gradeCasa, dias) {
  const parte = (g, campo) => { const tot = g.reduce((s, c) => s + c[campo], 0); return tot > 0 ? g.filter((c) => naJanela(w, c.dow, c.hora)).reduce((s, c) => s + c[campo], 0) / tot : null; };
  if (!w.dias && w.h1 == null) return 1;
  if (gradeProd.reduce((s, c) => s + c.qtd, 0) >= 12) return parte(gradeProd, 'qtd');
  const casa = parte(gradeCasa, 'fat');
  if (casa != null) return casa;
  if (w.h1 != null) return null;   // sem horário registrado não dá para medir happy hour
  const tot = dias.reduce((s, x) => s + (x.fat > 0 ? x.fat : 0), 0);
  return tot > 0 ? dias.filter((x) => x.fat > 0 && w.dias.includes(dowDe(x.dia))).reduce((s, x) => s + x.fat, 0) / tot : null;
}

/**
 * Promoções que já estão valendo: compara o lucro do produto na janela depois que a promoção começou com o mesmo
 * dia/horário nas semanas antes. vendas: [{produto_id, dia, hora, qtd, preco}].
 */
export function avaliarPromocoes(promos = [], vendas = [], custos = new Map(), diasAbertos = new Set()) {
  const out = [];
  for (const pr of promos) {
    const ini = String(pr.criado_em ?? pr.data_inicio ?? '').slice(0, 10);
    if (!ini) continue;
    const custo = custos.get(pr.produto_id);
    if (!(custo > 0)) continue;
    const w = { dias: pr.dias ? String(pr.dias).split(',').map(Number) : null, h1: pr.hora_inicio ? Number(pr.hora_inicio.slice(0, 2)) : null, h2: pr.hora_fim ? Number(pr.hora_fim.slice(0, 2)) || 24 : null };
    const ocorr = (de, ate) => [...diasAbertos].filter((d) => d >= de && d <= ate && (!w.dias || w.dias.includes(dowDe(d))) && (!pr.data_inicio || d >= pr.data_inicio) ).length;
    const ocorrAntes = [...diasAbertos].filter((d) => d < ini && d >= somarDia(ini, -28) && (!w.dias || w.dias.includes(dowDe(d)))).length;
    const fim = [...diasAbertos].sort().at(-1) ?? ini;
    const nDepois = ocorr(ini, fim);
    if (nDepois < 3 || ocorrAntes < 2) continue;
    let lDep = 0, qDep = 0, lAnt = 0, qAnt = 0;
    for (const v of vendas) {
      if (v.produto_id !== pr.produto_id || !naJanela(w, dowDe(v.dia), v.hora)) continue;
      const l = v.qtd * (v.preco - custo);
      if (v.dia >= ini) { lDep += l; qDep += v.qtd; } else if (v.dia >= somarDia(ini, -28)) { lAnt += l; qAnt += v.qtd; }
    }
    const porOcDep = lDep / nDepois, porOcAnt = lAnt / ocorrAntes, ocSemana = w.dias ? w.dias.length : 6;
    out.push({ promocao_id: pr.id, produto_id: pr.produto_id, nome: pr.nome, preco: pr.preco, ganhoSemana: (porOcDep - porOcAnt) * ocSemana,
      qDep: qDep / nDepois, qAnt: qAnt / ocorrAntes, nDepois, previsto: pr.previsto ?? null });
  }
  return out;
}

/**
 * @param d {
 *   hoje, semanas,
 *   produtos: [{id, nome, categoria, preco, custo, qtd, fat, combo}],     // vendidos no período (56 dias)
 *   grade: [{produto_id, dow, hora, qtd, fat}],                            // vendas com horário (balcão/app)
 *   diasProd: [{produto_id, dia, qtd, preco}], dias: [{dia, fat}],         // para a elasticidade e o movimento
 *   cesta: { pedidos, porProduto: {id: n}, pares: [{a, b, n}] }, extras: {id: valor médio dos outros itens do pedido},
 *   margemCasa, promos: [promoções ativas com nome], vendasPromo, combos: [[ids]], parados: [{insumo, valor, dias, produtos:[id]}],
 *   previsao, historico, cobertura_ficha_pct, sem_ficha
 * }
 */
export function gerarSugestoes(d) {
  const dias = (d.dias ?? []).filter((x) => x.fat > 0);
  if (dias.length < 14) return [{ id: 'info:poucos', tipo: 'info', titulo: 'Poucos dados ainda', texto: `Só há ${dias.length} dia(s) de venda registrados. Com 2 semanas ou mais de vendas o sistema passa a calcular promoções, preços e combos com o lucro estimado de cada uma.` }];
  const hoje = d.hoje, semanas = Math.max(1, d.semanas ?? dias.length / 6);
  const movimento = new Map(dias.map((x) => [x.dia, x.fat]));
  const grade = d.grade ?? [], gradeCasa = grade;
  const margemCasa = d.margemCasa ?? 0.6;
  const emPromo = new Set((d.promos ?? []).map((p) => p.produto_id));
  const parado = new Map(); for (const s of d.parados ?? []) for (const id of s.produtos ?? []) if (!parado.has(id) || parado.get(id).valor < s.valor) parado.set(id, s);
  const candidatos = [], extrasOut = [];

  // efeito do calor no faturamento (histórico real de clima)
  const hist = d.historico ?? {}, comTempo = dias.filter((x) => hist[x.dia]?.max != null);
  const quentes = comTempo.filter((x) => hist[x.dia].max >= CALOR).map((x) => x.fat), amenos = comTempo.filter((x) => hist[x.dia].max < CALOR).map((x) => x.fat);
  const efeitoCalor = quentes.length >= 3 && amenos.length >= 3 ? pct((media(quentes) / media(amenos) - 1) * 100) : null;
  const janelas = janelasCandidatas({ grade, dias, previsao: d.previsao ?? [], hoje, efeitoCalor });

  const prods = (d.produtos ?? []).filter((p) => p.id != null && p.custo > 0 && p.preco > 0 && p.qtd >= 3 && !p.combo && p.custo < p.preco);
  const porId = new Map(prods.map((p) => [p.id, p]));
  const diasPorProd = new Map(); for (const x of d.diasProd ?? []) (diasPorProd.get(x.produto_id) ?? diasPorProd.set(x.produto_id, []).get(x.produto_id)).push(x);
  const gradePorProd = new Map(); for (const c of grade) (gradePorProd.get(c.produto_id) ?? gradePorProd.set(c.produto_id, []).get(c.produto_id)).push(c);

  for (const p of prods) {
    const el = estimarElasticidade(p, diasPorProd.get(p.id) ?? [], movimento);
    p.el = el;
    const semanal = p.qtd / semanas, lucroUn = p.preco - p.custo, margem = lucroUn / p.preco;
    const halo = (d.extras?.[p.id] ?? 0) * margemCasa * FRAC_NOVOS;
    const st = parado.get(p.id);
    // 1) Promoções por janela (não mexe em produto que já está em promoção)
    if (!emPromo.has(p.id)) for (const w of janelas) {
      if (w.clima && !(w.clima === 'gelado' ? GELADO : QUENTE).test(`${p.nome} ${p.categoria ?? ''}`)) continue;
      const fr = fracaoNaJanela(w, gradePorProd.get(p.id) ?? [], gradeCasa, dias);
      if (fr == null || fr <= 0) continue;
      const q0 = w.porSemana ? semanal * fr : semanal * fr * (w.fator ?? 1);
      if (q0 < 0.5) continue;
      const max = w.clima ? 15 : DESCONTO_MAX;
      const b = melhorDesconto({ q0, P0: p.preco, custo: p.custo, e: el.e, halo: w.fraca ? halo : 0, maximo: max });
      if (!b || b.ganho < (w.porSemana ? 20 : 15)) continue;
      if (!w.fraca && b.faixa[0] < 0) continue;   // desconto o dia todo, todo dia: só se nem no pior caso perder dinheiro
      const conf = w.clima ? (efeitoCalor != null && el.fonte === 'dados' ? 'media' : 'baixa') : confiancaDe(el);
      const score = b.ganho * 0.6 + b.faixa[0] * 0.4 + (st ? Math.min(40, st.valor * 0.05) : 0) + (w.fraca ? 5 : 0);
      candidatos.push({ score, produto_id: p.id, janela: w, sug: montarPromo(p, w, b, el, conf, st, hoje, q0, halo) });
    }
    // 2) Reajuste de preço: produto pouco sensível a preço e que vende bem
    if (!emPromo.has(p.id) && semanal >= 3) {
      let melhor = null;
      for (const sobe of confiancaDe(el) === 'baixa' ? [5] : [5, 10]) {   // sem dado próprio, reajuste pequeno
        const P1 = precoBonito(p.preco * (1 + sobe / 100), 'perto');
        if (P1 <= p.preco) continue;
        const s = simular({ q0: semanal, P0: p.preco, P1, custo: p.custo, e: el.e });
        const pess = simular({ q0: semanal, P0: p.preco, P1, custo: p.custo, e: el.e * 1.4 });
        if (pess.ganho > 0 && (!melhor || s.ganho > melhor.ganho)) melhor = { P1, ...s, pess: pess.ganho, otim: simular({ q0: semanal, P0: p.preco, P1, custo: p.custo, e: el.e * 0.6 }).ganho };
      }
      if (melhor && melhor.ganho >= 15) {
        const conf = confiancaDe(el), queda = pct((1 - melhor.m) * 100);
        candidatos.push({ score: melhor.ganho * 0.6 + melhor.pess * 0.4 - (conf === 'baixa' ? 10 : 0), produto_id: p.id, sug: {
          id: `preco:${p.id}:${melhor.P1}`, tipo: 'preco', nomes: [p.nome], confianca: conf, ganho_semana: r2(melhor.ganho), ganho_faixa: [r2(melhor.pess), r2(melhor.otim)],
          titulo: `💲 ${p.nome}: de ${brl(p.preco)} para ${brl(melhor.P1)}`,
          texto: `Vende ${um(semanal)} por semana${margem < 0.55 ? ` com margem de só ${pct(margem * 100)}%` : ''}. ${el.fonte === 'dados' ? 'Nas vendas do bar, a venda deste produto muda pouco com o preço' : `Pelo padrão de ${el.grupo}, a venda muda pouco com um aumento pequeno`}: com ${brl(melhor.P1 - p.preco)} a mais, mesmo que a venda caia uns ${Math.max(1, queda)}%, sobra mais dinheiro. Lucro estimado: +${reais(melhor.ganho)} por semana (entre ${reais(melhor.pess)} e ${reais(melhor.otim)}). Se a venda cair mais que isso, é só desfazer.`,
          acao: { tipo: 'preco', produto_id: p.id, preco_de: p.preco, preco: melhor.P1 },
        } });
      }
    }
  }

  // 3) Combo pela cesta: carro-chefe (muito pedido) + item de margem boa que quase nunca vai junto
  const cesta = d.cesta;
  if (cesta?.pedidos >= 150) {
    const pares = new Map((cesta.pares ?? []).map((x) => [`${Math.min(x.a, x.b)}-${Math.max(x.a, x.b)}`, x.n]));
    const ja = new Set((d.combos ?? []).map((l) => [...l].sort((a, b) => a - b).join('-')));
    const margens = prods.map((p) => (p.preco - p.custo) / p.preco).sort((a, b) => a - b), mMed = margens[Math.floor(margens.length / 2)] ?? 0.6;
    const ancoras = prods.filter((p) => (cesta.porProduto?.[p.id] ?? 0) / semanas >= 3).sort((a, b) => (cesta.porProduto[b.id] ?? 0) - (cesta.porProduto[a.id] ?? 0)).slice(0, 8);
    const combos = [];
    for (const A of ancoras) for (const B of prods) {
      if (A.id === B.id || (B.preco - B.custo) / B.preco < mMed || B.preco > A.preco * 2.5) continue;
      const k = `${Math.min(A.id, B.id)}-${Math.max(A.id, B.id)}`;
      if (ja.has(k)) continue;
      const nA = (cesta.porProduto[A.id] ?? 0) / semanas, r = (pares.get(k) ?? 0) / (cesta.porProduto[A.id] || 1);
      if (r > 0.35) continue;   // já vão juntos: combo só daria desconto para quem compraria igual
      const alvo = Math.min(0.5, r + Math.max(0.06, r * 0.6));
      for (const dc of [10, 15]) {
        const Pc = precoBonito((A.preco + B.preco) * (1 - dc / 100), 'baixo');
        if ((A.custo + B.custo) / Pc > CMV_ALVO) continue;
        const ganho = nA * ((alvo - r) * (Pc - A.preco - B.custo) - r * (A.preco + B.preco - Pc));
        if (ganho > 15) combos.push({ A, B, Pc, ganho, r, alvo, nA });
      }
    }
    // o melhor par
    const vistos = new Set();
    for (const melhor of combos.sort((a, b) => b.ganho - a.ganho)) {
      const { A, B, Pc, ganho, r, alvo, nA } = melhor;
      if (vistos.has(A.id + '-' + B.id) || vistos.size >= 1) continue;
      vistos.add(A.id + '-' + B.id);
      candidatos.push({ score: ganho * 0.5, produto_id: null, sug: {
        id: `combo:${A.id}-${B.id}:${Pc}`, tipo: 'combo', nomes: [A.nome, B.nome], confianca: 'media', ganho_semana: r2(ganho), ganho_faixa: [r2(ganho * 0.4), r2(ganho * 1.5)],
        titulo: `🤝 Combo ${A.nome} + ${B.nome} por ${brl(Pc)}`,
        texto: `${A.nome} está em ${um(nA)} pedidos por semana, mas só ${pct(r * 100)}% deles levam ${B.nome}, que tem margem de ${pct(((B.preco - B.custo) / B.preco) * 100)}%. Separados custam ${brl(A.preco + B.preco)}; o combo por ${brl(Pc)} ainda deixa ${brl(Pc - A.custo - B.custo)} de lucro. Se ${pct(alvo * 100)}% passarem a levar os dois, ganho de +${reais(ganho)} por semana, já descontando quem compraria os dois de qualquer jeito.`,
        acao: { tipo: 'combo', nome: `Combo ${A.nome} + ${B.nome}`.slice(0, 80), preco: Pc, itens: [{ produto_id: A.id, quantidade: 1 }, { produto_id: B.id, quantidade: 1 }] },
      } });
    }
  }

  // 4) Promoções que já estão valendo
  const custos = new Map((d.produtos ?? []).filter((p) => p.custo > 0).map((p) => [p.id, p.custo]));
  for (const a of avaliarPromocoes(d.promos ?? [], d.vendasPromo ?? [], custos, new Set(dias.map((x) => x.dia)))) {
    if (a.ganhoSemana <= -10) candidatos.push({ score: -a.ganhoSemana + 20, produto_id: a.produto_id, sug: {
      id: `pausar:${a.promocao_id}`, tipo: 'pausar', nomes: [a.nome], confianca: a.nDepois >= 6 ? 'alta' : 'media', ganho_semana: r2(-a.ganhoSemana), ganho_faixa: null,
      titulo: `⛔ A promoção de ${a.nome} está dando prejuízo`,
      texto: `Nos ${a.nDepois} dias de promoção (${brl(a.preco)}) saíram ${um(a.qDep)} por dia no horário dela, contra ${um(a.qAnt)} antes, a preço cheio. O lucro caiu ${reais(-a.ganhoSemana)} por semana${a.previsto != null ? ` (a previsão era +${reais(a.previsto)})` : ''}: o desconto não trouxe gente suficiente. Pausar devolve esse dinheiro.`,
      acao: { tipo: 'pausar', promocao_id: a.promocao_id },
    } });
    else if (a.ganhoSemana >= 10) extrasOut.push({ id: `ok:${a.promocao_id}`, tipo: 'dado', titulo: `✅ A promoção de ${a.nome} está funcionando`, texto: `Desde que começou, o lucro de ${a.nome} no horário da promoção subiu ${reais(a.ganhoSemana)} por semana (${um(a.qAnt)} → ${um(a.qDep)} por dia). Pode manter.`, ganho_semana: r2(a.ganhoSemana) });
  }

  // escolhe: no máximo 1 sugestão por produto e 2 por tipo de janela, ordenadas pelo lucro esperado
  candidatos.sort((a, b) => b.score - a.score);
  const usados = new Set(), porJanela = new Map(), escolhidos = [];
  for (const c of candidatos) {
    // combo é produto novo: pode usar item que tem outra sugestão (não mexe no preço dele), mas só um combo por vez
    if (c.produto_id != null && usados.has(c.produto_id)) continue;
    const jk = c.janela ? (c.janela.chave.startsWith('hh') ? 'hh' : c.janela.chave.replace(/\d.*/, '')) : c.sug.tipo;
    if ((porJanela.get(jk) ?? 0) >= 2) continue;
    escolhidos.push(c.sug); if (c.produto_id != null) usados.add(c.produto_id); porJanela.set(jk, (porJanela.get(jk) ?? 0) + 1);
    if (escolhidos.length >= 6) break;
  }

  // 5) Cuidados e dados (sem botão)
  const cuidados = [];
  const giroMed = media(prods.map((p) => p.qtd));
  for (const p of prods.filter((p) => p.qtd >= giroMed && (p.preco - p.custo) / p.preco < 0.5 && !escolhidos.some((s) => s.acao?.produto_id === p.id)).sort((a, b) => b.qtd - a.qtd).slice(0, 2)) {
    cuidados.push({ id: `cuidado:${p.id}`, tipo: 'cuidado', titulo: `⚠️ Não faça promoção de ${p.nome}`, texto: `Vende bem (${um(p.qtd / semanas)} por semana) mas deixa só ${brl(p.preco - p.custo)} por unidade (${pct(((p.preco - p.custo) / p.preco) * 100)}% de margem). Desconto aqui come o lucro; para vender o mesmo com menos desconto, prefira combo ou revise a ficha técnica.` });
  }
  for (const s of (d.parados ?? []).filter((s) => s.valor >= 150 && !escolhidos.some((e) => s.produtos?.includes(e.acao?.produto_id))).slice(0, 1)) {
    cuidados.push({ id: `parado:${s.insumo}`, tipo: 'dado', titulo: `📦 ${brl(s.valor)} parados em ${s.insumo}`, texto: `No ritmo atual o estoque dura ${s.dias > 365 ? 'mais de um ano' : s.dias + ' dias'}. Segure a próxima compra desse insumo${s.nomes?.length ? ` e puxe a venda de ${s.nomes.slice(0, 2).join(' ou ')}` : ''}.` });
  }
  if (efeitoCalor != null && Math.abs(efeitoCalor) >= 8) cuidados.push({ id: 'dado:calor', tipo: 'dado', titulo: `🌡️ Calor ${efeitoCalor > 0 ? 'ajuda' : 'atrapalha'}: ${efeitoCalor > 0 ? '+' : ''}${efeitoCalor}%`, texto: `Em ${quentes.length} dias de ${CALOR}° ou mais o bar fez em média ${brl(media(quentes))}, contra ${brl(media(amenos))} nos outros ${amenos.length} dias. ${efeitoCalor > 0 ? 'Em dia quente, gelo extra e bebida gelada em destaque.' : 'Em dia quente a casa esvazia: vale uma oferta para atrair.'}` });
  if (d.cobertura_ficha_pct != null && d.cobertura_ficha_pct < 90) cuidados.push({ id: 'info:ficha', tipo: 'info', titulo: 'Complete as fichas técnicas', texto: `Só ${d.cobertura_ficha_pct}% do faturamento tem custo cadastrado${d.sem_ficha?.length ? ` (faltam, por exemplo: ${d.sem_ficha.slice(0, 3).map((x) => x.nome).join(', ')})` : ''}. Sem o custo o sistema não calcula se uma promoção dá lucro, e esses produtos ficam fora das sugestões.` });
  if (!prods.length) cuidados.push({ id: 'info:semficha', tipo: 'info', titulo: 'Sem fichas técnicas para analisar', texto: 'Para calcular promoções pelo lucro é preciso o custo de cada produto (ficha técnica) e pelo menos 3 vendas por produto.' });
  if (!escolhidos.length && prods.length) cuidados.unshift({ id: 'info:nada', tipo: 'info', titulo: 'Nenhuma promoção daria lucro agora', texto: 'O sistema testou descontos de 5% a 30% em cada produto, nos horários e dias fracos, e nenhum se paga com o movimento atual. Às vezes a melhor promoção é não fazer promoção.' });

  // ordem na tela: primeiro o que tem botão (dinheiro na mesa), depois os avisos, depois os comentários dos números
  const comentarios = comentariosDosNumeros({ ...d, dias, semanas, prods, historico: hist, escolhidos });
  return [...escolhidos, ...extrasOut.slice(0, 2), ...cuidados.slice(0, 4), ...comentarios];
}

/**
 * Comentários dos números (sem botão): leitura do que aconteceu nas últimas 8 semanas, em frases curtas.
 * Cada comentário só aparece quando o dado é forte o bastante para valer a leitura (nada de "a diferença é pequena").
 * Recebe o mesmo `d` do motor, mais `prods` (já filtrados com custo), `semanas` e `escolhidos` (para não repetir produto).
 */
export function comentariosDosNumeros(d) {
  const out = [], prods = d.prods ?? [], dias = d.dias ?? [], semanas = d.semanas ?? 1;
  const comBotao = new Set((d.escolhidos ?? []).flatMap((s) => s.nomes ?? []));

  // 1) Carro-chefe de lucro e concentração: de onde vem o dinheiro
  const porLucro = prods.map((p) => ({ ...p, lucro: p.qtd * (p.preco - p.custo) })).sort((a, b) => b.lucro - a.lucro);
  const lucroTotal = porLucro.reduce((s, p) => s + p.lucro, 0);
  if (porLucro.length >= 5 && lucroTotal > 0) {
    const top = porLucro[0], top5 = porLucro.slice(0, 5).reduce((s, p) => s + p.lucro, 0);
    out.push({ id: 'dado:carro-chefe', tipo: 'dado', titulo: `🏆 ${top.nome} é o carro-chefe do lucro`,
      texto: `Deixou ${reais(top.lucro)} de lucro bruto em 8 semanas (${pct((top.lucro / lucroTotal) * 100)}% do lucro dos produtos com ficha).${porLucro.length >= 8 ? ` Os 5 primeiros somam ${pct((top5 / lucroTotal) * 100)}% de ${porLucro.length} produtos` : ''}: nunca pode faltar estoque deles, e o garçom deve oferecer primeiro.` });
  }

  // 2) Em alta e em queda: últimas 4 semanas contra as 4 anteriores (só produto com venda razoável)
  const fim = dias.map((x) => x.dia).sort().at(-1);
  if (fim) {
    const corte = somarDia(fim, -27), inicio = somarDia(fim, -55);
    const vol = new Map();
    for (const x of d.diasProd ?? []) {
      if (x.dia < inicio) continue;
      const v = vol.get(x.produto_id) ?? { rec: 0, ant: 0 };
      if (x.dia >= corte) v.rec += x.qtd; else v.ant += x.qtd;
      vol.set(x.produto_id, v);
    }
    const nome = new Map((d.produtos ?? []).map((p) => [p.id, p.nome]));
    const variacoes = [...vol.entries()].filter(([, v]) => v.ant >= 10 && v.rec + v.ant >= 25).map(([id, v]) => ({ id, nome: nome.get(id), v: (v.rec / v.ant - 1) * 100, ...v })).filter((x) => x.nome);
    const sobe = variacoes.filter((x) => x.v >= 30).sort((a, b) => b.v - a.v)[0], cai = variacoes.filter((x) => x.v <= -30).sort((a, b) => a.v - b.v)[0];
    if (sobe) out.push({ id: `dado:sobe:${sobe.id}`, tipo: 'dado', titulo: `📈 ${sobe.nome} está em alta: +${pct(sobe.v)}%`, texto: `Vendeu ${um(sobe.rec)} nas últimas 4 semanas contra ${um(sobe.ant)} nas 4 anteriores. Reforce o estoque e os insumos dele${comBotao.has(sobe.nome) ? '' : '; com a procura subindo, não é hora de dar desconto nele'}.` });
    if (cai) out.push({ id: `dado:cai:${cai.id}`, tipo: 'cuidado', titulo: `📉 ${cai.nome} caiu ${pct(-cai.v)}%`, texto: `Vendeu ${um(cai.rec)} nas últimas 4 semanas contra ${um(cai.ant)} nas 4 anteriores. Vale conferir se faltou insumo, se o preço mudou ou se a receita/apresentação piorou, e segurar a compra dos insumos dele até entender.` });
  }

  // 3) Melhor e pior dia da semana (média de faturamento)
  const porDow = new Map();
  for (const x of dias) { const k = dowDe(x.dia); if (k === 1) continue; (porDow.get(k) ?? porDow.set(k, []).get(k)).push(x.fat); }
  const mds = [...porDow.entries()].filter(([, l]) => l.length >= 2).map(([k, l]) => ({ k, m: media(l) })).sort((a, b) => b.m - a.m);
  if (mds.length >= 4) {
    const a = mds[0], b = mds.at(-1);
    out.push({ id: 'dado:dias', tipo: 'dado', titulo: `📅 ${NOME_DIA[a.k][0].toUpperCase() + NOME_DIA[a.k].slice(1)} é o dia mais forte; ${NOME_DIA[b.k]}, o mais fraco`,
      texto: `Média de ${reais(a.m)} por ${NOME_DIA[a.k]} contra ${reais(b.m)} por ${NOME_DIA[b.k]} (${um(a.m / Math.max(1, b.m))} vezes). Escala e compras devem seguir essa curva: equipe cheia e estoque reforçado no dia forte; no fraco, promoção de horário e evento (sinuca, música) para criar hábito.` });
  }

  // 4) Horário de pico (vendas com hora registrada)
  const porHora = new Map(); for (const c of d.grade ?? []) porHora.set(c.hora, (porHora.get(c.hora) ?? 0) + c.fat);
  const horas = [...porHora.entries()].filter(([, f]) => f > 0).sort((a, b) => b[1] - a[1]);
  const totH = horas.reduce((s, [, f]) => s + f, 0);
  if (horas.length >= 4 && totH > 0) {
    const [h1, f1] = horas[0], [h2, f2] = horas[1];
    const [a, b] = ordH(h1) < ordH(h2) ? [h1, h2] : [h2, h1];   // em ordem do turno (a madrugada vem depois das 23h)
    const juntas = ordH(b) - ordH(a) === 1;                      // horas vizinhas viram faixa; separadas, "Xh e Yh"
    out.push({ id: 'dado:pico', tipo: 'dado', titulo: juntas ? `⏰ Pico das ${a}h às ${(b + 1) % 24}h` : `⏰ Picos às ${a}h e às ${b}h`,
      texto: `As duas horas mais fortes (${h1}h e ${h2}h) fazem ${pct(((f1 + f2) / totH) * 100)}% do faturamento. Nesse horário ninguém da equipe deve estar repondo estoque nem fazendo produção: gelo, limão cortado e copos prontos antes.` });
  }

  // 5) Chuva: o que a chuva fez com o movimento (histórico real de clima)
  const hist = d.historico ?? {}, comTempo = dias.filter((x) => hist[x.dia]?.mm != null);
  const chuvosos = comTempo.filter((x) => hist[x.dia].mm >= 5).map((x) => x.fat), secos = comTempo.filter((x) => hist[x.dia].mm < 1).map((x) => x.fat);
  if (chuvosos.length >= 3 && secos.length >= 3) {
    const v = pct((media(chuvosos) / media(secos) - 1) * 100), chuvaHoje = (d.previsao?.[0]?.chuva ?? 0) >= 60;
    if (Math.abs(v) >= 8) out.push({ id: 'dado:chuva', tipo: 'dado', titulo: `🌧️ Chuva ${v < 0 ? 'derruba' : 'não derruba'} o movimento: ${v > 0 ? '+' : ''}${v}%`,
      texto: `Em ${chuvosos.length} dias de chuva (5 mm ou mais) a média foi ${reais(media(chuvosos))}, contra ${reais(media(secos))} em ${secos.length} dias secos.${chuvaHoje && v < 0 ? ' Hoje a previsão é de chuva: compre menos perecível, reforce o delivery e o petisco quente.' : ''}` });
  }

  // 6) Quem "puxa" consumo: o produto cujo pedido vem com mais coisa junto (ótima porta de entrada)
  const extras = d.extras ?? {};
  const puxa = prods.filter((p) => (d.cesta?.porProduto?.[p.id] ?? 0) / semanas >= 2 && extras[p.id] > 0).sort((a, b) => extras[b.id] - extras[a.id])[0];
  if (puxa) out.push({ id: `dado:puxa:${puxa.id}`, tipo: 'dado', titulo: `🧲 ${puxa.nome} puxa o resto do pedido`,
    texto: `Quem pede ${puxa.nome} gasta em média mais ${reais(extras[puxa.id])} em outras coisas no mesmo pedido, o maior valor da casa. É o produto certo para chamar gente (cardápio, Instagram, sugestão do garçom), mesmo com margem menor.` });

  // 7) Candidatos a sair do cardápio: vendem pouco E deixam pouco (o "cão" da engenharia de cardápio)
  if (prods.length >= 8) {
    const giroMed = media(prods.map((p) => p.qtd)), margens = prods.map((p) => (p.preco - p.custo) / p.preco).sort((a, b) => a - b), mMed = margens[Math.floor(margens.length / 2)];
    const caes = prods.filter((p) => p.qtd < giroMed * 0.4 && (p.preco - p.custo) / p.preco < mMed && !comBotao.has(p.nome)).sort((a, b) => a.qtd - b.qtd).slice(0, 3);
    if (caes.length) out.push({ id: 'dado:caes', tipo: 'cuidado', titulo: `🧹 Pensar em tirar do cardápio: ${caes.map((p) => p.nome).join(', ')}`,
      texto: `Vendem pouco (${caes.map((p) => um(p.qtd / semanas)).join(', ')} por semana) e deixam menos margem que a média da casa. Cada item parado prende insumo no estoque e deixa o cardápio mais lento de ler. Ou sobe o preço, ou troca por algo novo, ou sai.` });
  }

  // 8) CMV médio da casa: termômetro geral
  if (d.margemCasa != null && prods.length >= 5) {
    const cmv = pct((1 - d.margemCasa) * 100);
    out.push({ id: 'dado:cmv', tipo: cmv > 38 ? 'cuidado' : 'dado', titulo: `🧮 CMV médio da casa: ${cmv}%`,
      texto: `De cada R$ 100 vendidos, R$ ${cmv} vão no custo dos produtos (pela ficha técnica). ${cmv > 38 ? 'Está acima do que bares costumam buscar (uns 30% a 35%): olhe primeiro os itens que mais vendem com margem baixa.' : cmv < 25 ? 'Está baixo, ótimo: confira se as fichas estão completas (insumo esquecido deixa o custo menor do que é).' : 'Está numa faixa saudável para bar.'}` });
  }
  return out;
}

function montarPromo(p, w, b, el, conf, st, hoje, q0, halo) {
  const unidade = w.porSemana ? 'por semana' : 'no dia';
  const sens = el.fonte === 'dados' ? `nas vendas do bar, cada 10% a menos no preço vende uns ${pct(-el.e * 10)}% a mais` : `pelo padrão de ${el.grupo}, cada 10% a menos no preço vende uns ${pct(-el.e * 10)}% a mais; ainda não há promoção antiga deste produto para medir`;
  const onde = w.clima ? `${w.clima === 'gelado' ? '☀️' : '🧥'} ${w.nome}` : w.nome;
  const prazo = w.data ? (w.data === hoje ? 'só hoje' : 'só amanhã') : `por ${DURACAO_TESTE / 7} semanas (o sistema mede e avisa se não der certo)`;
  return {
    id: `promocao:${p.id}:${w.chave}:${b.P1}`, tipo: 'promocao', nomes: [p.nome], confianca: conf, ganho_semana: r2(b.ganho), ganho_faixa: [r2(b.faixa[0]), r2(b.faixa[1])], por_dia: !w.porSemana,
    titulo: `⚡ ${p.nome} a ${brl(b.P1)} — ${onde}`,
    texto: `${p.nome} sai ${um(q0)} ${unidade} ${w.dias || w.h1 != null ? 'nesse horário' : ''} a ${brl(p.preco)} e deixa ${brl(p.preco - p.custo)} por unidade. Com ${b.d}% de desconto ainda sobram ${brl(b.P1 - p.custo)}. Para empatar, a venda precisa subir ${pct(b.empate * 100)}%; a estimativa é +${pct((b.m - 1) * 100)}% (${sens})${w.fraca && halo > 0 ? ', e quem vem pela promoção pede outras coisas' : ''}. Lucro estimado: +${reais(b.ganho)} ${unidade} (entre ${reais(b.faixa[0])} e ${reais(b.faixa[1])}).${w.fraca && !w.clima ? ' No horário cheio o preço continua normal: o desconto não canibaliza o pico.' : ''}${st ? ` Ainda gira ${st.insumo}, que tem ${brl(st.valor)} parados no estoque.` : ''} Vale ${prazo}.`.replace(/\s+/g, ' '),
    acao: { tipo: 'promocao', produto_id: p.id, preco: b.P1, ...janelaPromo(w, hoje) },
  };
}
