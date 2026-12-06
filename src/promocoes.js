// Sugestões de promoção e comentário de faturamento para o Início. Tudo sai de dados reais do bar:
// lucro de cada produto (ficha técnica), giro (quanto vende por semana), faturamento por dia/hora e o clima dos dias passados e a previsão.
// Funções puras: recebem os números e devolvem texto. Quem decide a promoção é o dono: aqui só se mostra o que os números dizem.
const NOME_DIA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const brl = (n) => 'R$ ' + Number(n).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const pct = (n) => Math.round(n);
const media = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);
const mediana = (l) => { const s = [...l].sort((a, b) => a - b), m = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
const dow = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const dBr = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7);
export const CALOR = 28;           // °C: a partir daqui o dia conta como "de calor"
export const CMV_ALVO_PROMO = 45;  // depois do desconto, o custo não passa de 45% do preço
const GELADO = /cerveja|chope|chopp|gin|t[oô]nica|caipir|drink|suco|sorvete|refri|[aá]gua|spritz|mojito|aperol|sem [aá]lcool|gelad/i;
const QUENTE = /caldo|sopa|fondue|whisk|vinho|cacha[cç]a|caf[eé]|quent[aã]o|conhaque|licor|por[cç][aã]o|pastel/i;

/** Classifica cada produto (com ficha técnica e vendas suficientes) pelo giro e pela margem, como na engenharia de cardápio. */
export function classificarProdutos(produtos, semanas) {
  const base = (produtos ?? []).filter((p) => p.lucro != null && p.qtd >= 3 && p.fat > 0).map((p) => {
    const preco = p.fat / p.qtd, custo = p.cmv / p.qtd;
    return { nome: p.nome, categoria: p.categoria ?? '', qtd: p.qtd, porSemana: p.qtd / Math.max(1, semanas), preco, custo, lucroUn: preco - custo, margem: (preco - custo) / preco, lucro: p.lucro, fat: p.fat };
  });
  const gMed = mediana(base.map((p) => p.qtd)), mMed = mediana(base.map((p) => p.margem));
  return base.map((p) => ({ ...p, classe: p.qtd >= gMed ? (p.margem >= mMed ? 'estrela' : 'cavalo') : (p.margem >= mMed ? 'quebra' : 'cao') }));
}

/** Maior desconto (de 5 em 5%, até 30%) que ainda deixa o custo em até CMV_ALVO_PROMO% do novo preço. */
export function descontoMaximo(preco, custo) {
  const minimo = custo / (CMV_ALVO_PROMO / 100);          // preço mínimo para o custo ficar dentro do alvo
  const d = Math.floor(((1 - minimo / preco) * 100) / 5) * 5;
  return Math.max(0, Math.min(30, d));
}

const casa = (re, p) => re.test(p.nome) || re.test(p.categoria);

/**
 * @param {object} d { hoje, produtos, dias:[{dia,fat}], hora:[{hora,fat}], semanas, cobertura_ficha_pct, sem_ficha, previsao:[{dia,max,chuva}], historico:{dia:{max,mm}} }
 * @returns {Array<{tipo:'promocao'|'cuidado'|'dado'|'info', titulo:string, texto:string}>}
 */
export function sugerirPromocoes(d) {
  const out = [], dias = (d.dias ?? []).filter((x) => x.fat > 0);
  if (dias.length < 14) return [{ tipo: 'info', titulo: 'Poucos dados ainda', texto: `Só há ${dias.length} dia(s) de venda registrados. Com 2 semanas ou mais de vendas o sistema passa a sugerir promoções com base no lucro, no giro e no clima.` }];
  const semanas = Math.max(1, dias.length / 6);
  const prods = classificarProdutos(d.produtos, semanas);
  const quebra = prods.filter((p) => p.classe === 'quebra').sort((a, b) => b.lucroUn - a.lucroUn);
  const estrelas = prods.filter((p) => p.classe === 'estrela').sort((a, b) => b.lucro - a.lucro);
  const cavalos = prods.filter((p) => p.classe === 'cavalo').sort((a, b) => b.qtd - a.qtd);
  const hoje = d.previsao?.[0], amanha = d.previsao?.[1];
  const quenteHoje = hoje && hoje.max >= CALOR, chuvaHoje = hoje && (hoje.chuva ?? 0) >= 60;
  const frioHoje = hoje && hoje.max <= 14;

  // 1) Clima de hoje + produto certo: só entre os que dão lucro e vendem pouco (promover sem perder dinheiro).
  const quer = quenteHoje ? GELADO : frioHoje ? QUENTE : null;
  const alvoClima = quer ? quebra.find((p) => casa(quer, p) && descontoMaximo(p.preco, p.custo) >= 5) : null;
  if (alvoClima) {
    const dm = Math.min(descontoMaximo(alvoClima.preco, alvoClima.custo), 15), novo = alvoClima.preco * (1 - dm / 100);
    out.push({ tipo: 'promocao', titulo: `${quenteHoje ? '☀️' : '🧥'} Previsão de ${hoje.max}° hoje: destaque ${alvoClima.nome}`,
      texto: `${alvoClima.nome} vende ${alvoClima.porSemana.toFixed(1).replace('.', ',')} por semana (giro baixo) mas deixa ${brl(alvoClima.lucroUn)} por unidade (${pct(alvoClima.margem * 100)}% de margem), combina com o tempo de hoje. Com ${dm}% de desconto (${brl(novo)}) ainda sobram ${brl(novo - alvoClima.custo)} por unidade.` });
  }
  // 2) Quebra-cabeça: lucro alto, giro baixo = onde a promoção cabe.
  for (const p of quebra.slice(0, alvoClima ? 1 : 2)) {
    if (p === alvoClima) continue;
    const dm = descontoMaximo(p.preco, p.custo); if (dm < 5) continue;
    const novo = p.preco * (1 - dm / 100);
    out.push({ tipo: 'promocao', titulo: `💡 Empurre ${p.nome}`,
      texto: `Rende ${brl(p.lucroUn)} por unidade (${pct(p.margem * 100)}% de margem) mas vende só ${p.porSemana.toFixed(1).replace('.', ',')} por semana, menos que a maioria. Ideia: oferta ou sugestão do garçom com até ${dm}% de desconto (${brl(novo)}): ainda sobram ${brl(novo - p.custo)} por unidade.` });
  }
  // 3) Combo: carro-chefe de lucro + um quebra-cabeça.
  const e = estrelas[0], q = quebra.find((x) => descontoMaximo(x.preco, x.custo) >= 5);
  if (e && q) {
    const preco = e.preco + q.preco, custo = e.custo + q.custo, dc = Math.min(10, descontoMaximo(preco, custo)), novo = preco * (1 - dc / 100);
    if (dc >= 5) out.push({ tipo: 'promocao', titulo: `🤝 Combo: ${e.nome} + ${q.nome}`,
      texto: `${e.nome} é o que mais dá lucro (${brl(e.lucro)} nos últimos 56 dias) e puxa a venda; ${q.nome} tem margem boa e gira pouco. Juntos custam ${brl(preco)}: por ${brl(novo)} (${dc}% off) o combo ainda deixa ${brl(novo - custo)} de lucro por venda.` });
  }
  // 4) Dia fraco da semana.
  const porDia = new Map();
  for (const x of dias) { const k = dow(x.dia); if (k === 1) continue; (porDia.get(k) ?? porDia.set(k, []).get(k)).push(x.fat); }
  const mediasDia = [...porDia.entries()].filter(([, l]) => l.length >= 2).map(([k, l]) => ({ k, m: media(l), n: l.length }));
  if (mediasDia.length >= 4) {
    const fraco = [...mediasDia].sort((a, b) => a.m - b.m)[0], outros = media(mediasDia.filter((x) => x.k !== fraco.k).map((x) => x.m));
    if (outros > 0 && fraco.m <= outros * 0.75) {
      const ref = quebra.find((x) => descontoMaximo(x.preco, x.custo) >= 5) ?? estrelas[0];
      out.push({ tipo: 'promocao', titulo: `📅 ${NOME_DIA[fraco.k][0].toUpperCase() + NOME_DIA[fraco.k].slice(1)} é o dia mais fraco${dow(d.hoje) === fraco.k ? ' (hoje!)' : ''}`,
        texto: `Média de ${brl(fraco.m)} por ${NOME_DIA[fraco.k]} nas últimas ${fraco.n} semanas, ${pct((1 - fraco.m / outros) * 100)}% abaixo da média dos outros dias (${brl(outros)}). Ideia: uma promoção fixa só nesse dia${ref ? `, usando ${ref.nome} (margem de ${pct(ref.margem * 100)}%)` : ''}, para criar hábito.` });
    }
  }
  // 5) Horário fraco antes do pico.
  const ord = (h) => (h < 6 ? h + 24 : h);   // o turno passa da meia-noite: 0h vem depois das 23h
  const horas = (d.hora ?? []).filter((h) => h.fat > 0);
  if (horas.length >= 4) {
    const pico = [...horas].sort((a, b) => b.fat - a.fat)[0], fracas = horas.filter((h) => ord(h.hora) < ord(pico.hora) && h.fat <= pico.fat * 0.35);
    if (fracas.length) {
      const h1 = Math.min(...fracas.map((h) => h.hora)), h2 = Math.max(...fracas.map((h) => h.hora)) + 1, soma = fracas.reduce((s, h) => s + h.fat, 0) / fracas.length;
      out.push({ tipo: 'promocao', titulo: `🍻 Happy hour das ${h1}h às ${h2}h`,
        texto: `Nesse horário o bar vende em média ${brl(soma / dias.length)} por hora em cada dia de venda, contra ${brl(pico.fat / dias.length)} no pico (${pico.hora}h). Uma oferta curta antes do pico enche o salão mais cedo${estrelas[0] ? ` sem mexer no ${estrelas[0].nome}, seu carro-chefe` : ''}.` });
    }
  }
  // 6) O que o clima fez com o faturamento nos últimos dias (histórico real).
  const hist = d.historico ?? {}, comTempo = dias.filter((x) => hist[x.dia]?.max != null);
  const quentes = comTempo.filter((x) => hist[x.dia].max >= CALOR).map((x) => x.fat), outrosT = comTempo.filter((x) => hist[x.dia].max < CALOR).map((x) => x.fat);
  if (quentes.length >= 3 && outrosT.length >= 3) {
    const a = media(quentes), b = media(outrosT), v = pct((a / b - 1) * 100);
    out.push({ tipo: 'dado', titulo: `🌡️ Calor ${v >= 0 ? 'ajuda' : 'atrapalha'}`, texto: `Em ${quentes.length} dias de ${CALOR}° ou mais o bar fez em média ${brl(a)}; nos outros ${outrosT.length} dias, ${brl(b)} (${v >= 0 ? '+' : ''}${v}%). ${v >= 8 ? 'Em dia quente, gelo e bebida gelada merecem destaque.' : v <= -8 ? 'Em dia quente a casa esvazia: vale uma oferta para atrair.' : 'A diferença é pequena.'}` });
  }
  const chuvosos = comTempo.filter((x) => (hist[x.dia].mm ?? 0) >= 5).map((x) => x.fat), secos = comTempo.filter((x) => (hist[x.dia].mm ?? 0) < 1).map((x) => x.fat);
  if (chuvosos.length >= 3 && secos.length >= 3) {
    const a = media(chuvosos), b = media(secos), v = pct((a / b - 1) * 100);
    out.push({ tipo: 'dado', titulo: `🌧️ Chuva ${v >= 0 ? 'não derruba' : 'derruba'} o movimento`, texto: `Em ${chuvosos.length} dias de chuva (5 mm ou mais) a média foi ${brl(a)}, contra ${brl(b)} em ${secos.length} dias secos (${v >= 0 ? '+' : ''}${v}%).${chuvaHoje && v <= -10 ? ' Hoje a previsão é de chuva: pense numa oferta de delivery ou combo para quem vier.' : ''}` });
  }
  if (chuvaHoje && !out.some((o) => /Chuva/.test(o.titulo))) out.push({ tipo: 'dado', titulo: '🌧️ Chuva prevista hoje', texto: `Probabilidade de ${hoje.chuva}%. Ainda não há dias de chuva suficientes no histórico para dizer o efeito no faturamento.` });
  // 7) Cuidados: o que NÃO promover.
  for (const p of cavalos.slice(0, 2)) if (p.margem < 0.5) out.push({ tipo: 'cuidado', titulo: `⚠️ Não faça promoção de ${p.nome}`, texto: `Vende bem (${p.porSemana.toFixed(1).replace('.', ',')} por semana) mas rende só ${brl(p.lucroUn)} por unidade (${pct(p.margem * 100)}% de margem; custo ${brl(p.custo)} para preço de ${brl(p.preco)}). Desconto aqui come o lucro; vale rever o preço ou a ficha técnica.` });
  if (d.cobertura_ficha_pct != null && d.cobertura_ficha_pct < 90) out.push({ tipo: 'info', titulo: 'Complete as fichas técnicas', texto: `Só ${d.cobertura_ficha_pct}% do faturamento tem custo cadastrado${d.sem_ficha?.length ? ` (faltam, por exemplo: ${d.sem_ficha.slice(0, 3).map((x) => x.nome).join(', ')})` : ''}. Sem a ficha o sistema não sabe se uma promoção dá lucro.` });
  if (!prods.length) out.push({ tipo: 'info', titulo: 'Sem fichas técnicas para analisar', texto: 'Para sugerir promoção com base em lucro é preciso o custo de cada produto (ficha técnica) e pelo menos 3 vendas por produto.' });
  return out.slice(0, 7);
}

/** Frase com o faturamento dos períodos anteriores, para fechar a mensagem de boas-vindas. Termina com uma pergunta de desafio. */
export function comentarioFaturamento({ hoje, mes, mesAnterior, anoAnterior, melhor }) {
  const partes = [];
  if (mes > 0 && mesAnterior > 0) {
    const v = pct((mes / mesAnterior - 1) * 100);
    partes.push(`Neste mês, até ontem, o bar faturou ${brl(mes)}: ${v >= 0 ? v + '% a mais' : Math.abs(v) + '% a menos'} que no mesmo período do mês passado (${brl(mesAnterior)}).`);
  }
  if (mes > 0 && anoAnterior > 0) {
    const v = pct((mes / anoAnterior - 1) * 100);
    partes.push(`Em relação ao mesmo período de um ano atrás (${brl(anoAnterior)}), é ${v >= 0 ? v + '% a mais' : Math.abs(v) + '% a menos'}.`);
  }
  if (melhor?.fat > 0) partes.push(`O melhor ${NOME_DIA[dow(hoje)].split('-')[0]} das últimas semanas rendeu ${brl(melhor.fat)} (${dBr(melhor.dia)}). Será que hoje a gente chega lá?`);
  return partes.join(' ');
}
