// Promoções agendadas: funções puras (sem banco). Horário sempre no fuso de São Paulo.
//
// Janela = { dias, hora_inicio, hora_fim, data_inicio, data_fim }, todos opcionais (null = sem restrição).
// - dias: "2,3,4" (0=domingo … 6=sábado) ou lista de números; null = todos os dias.
// - hora_inicio / hora_fim: 'HH:MM'. Se hora_fim < hora_inicio, a janela cruza a meia-noite (ex.: 22:00–02:00).
// - data_inicio / data_fim: 'YYYY-MM-DD', inclusive.
//
// Regra da madrugada: numa janela que cruza a meia-noite, o pedaço depois da meia-noite pertence ao DIA EM QUE A JANELA COMEÇOU.
// Assim, "sexta 22:00–02:00" vale sexta às 22h–23h59 e sábado 00h–02h, e a checagem de dias e de datas usa a sexta.
// Não usamos diaDoTurno() (que vira às 6h) de propósito: ali a madrugada de qualquer janela iria para o dia anterior,
// inclusive a janela 00:00–02:00 que não cruza nada. Aqui só a janela que cruza a meia-noite tem essa regra.

const FUSO = 'America/Sao_Paulo';
const formatoSp = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** Data e minuto do dia, no horário de São Paulo, para um instante (Date). */
export function partesSp(agora = new Date()) {
  const p = Object.fromEntries(formatoSp.formatToParts(agora).map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}

/** 'HH:MM' → minutos desde 00:00 (ou o padrão quando vazio). */
const minutosDe = (hhmm, padrao) => {
  if (hhmm == null || hhmm === '') return padrao;
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
};

/** Dia da semana de uma data 'YYYY-MM-DD' (0=domingo). */
export function diaDaSemana(data) {
  const [y, m, d] = data.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Dia anterior de uma data 'YYYY-MM-DD'. */
export function diaAnterior(data) {
  const [y, m, d] = data.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** Lista de dias vira conjunto de números 0–6; null/vazio = todos. */
export function diasDe(dias) {
  if (dias == null || dias === '') return null;
  const l = Array.isArray(dias) ? dias : String(dias).split(',');
  const nums = [...new Set(l.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b);
  return nums.length ? nums : null;
}

/** O dia (data 'YYYY-MM-DD' do dia em que a janela começou) cai dentro dos dias da semana e das datas? */
function diaValido(janela, dia) {
  const dias = diasDe(janela.dias);
  if (dias && !dias.includes(diaDaSemana(dia))) return false;
  if (janela.data_inicio && dia < janela.data_inicio) return false;
  if (janela.data_fim && dia > janela.data_fim) return false;
  return true;
}

/** Agora está dentro da janela? Sem janela (null) vale sempre. */
export function dentroDaJanela(janela, agora = new Date()) {
  if (!janela) return true;
  const ini = minutosDe(janela.hora_inicio, 0), fim = minutosDe(janela.hora_fim, 24 * 60);
  const { data, min } = partesSp(agora);
  let dia = data;
  if (ini !== fim) {   // início = fim significa "o dia todo"
    if (fim > ini) {
      if (min < ini || min >= fim) return false;
    } else if (min >= ini) {
      dia = data;                 // noite que começou hoje
    } else if (min < fim) {
      dia = diaAnterior(data);    // depois da meia-noite: ainda é a noite de ontem
    } else {
      return false;               // entre o fim e o começo da janela
    }
  }
  return diaValido(janela, dia);
}

/** Produto com agenda (é uma promoção em si): vende só dentro da janela. Agenda vazia = sempre. */
export function dentroDaAgenda(agenda, agora = new Date()) {
  const janela = lerJanela(agenda);
  return janela ? dentroDaJanela(janela, agora) : true;
}

/** Texto guardado (JSON) → janela, ou null quando não há agenda ou o texto está quebrado. */
export function lerJanela(texto) {
  if (texto == null || texto === '') return null;
  if (typeof texto === 'object') return texto;
  try { return JSON.parse(texto) ?? null; } catch { return null; }
}

/**
 * Preço que vale agora. `promos` são as promoções do produto (já sem as inativas, ou com o campo ativo).
 * Se mais de uma promoção está valendo, ganha a menor. Sem promoção, volta o preço normal.
 * Devolve { preco, promo, preco_normal }: preco_normal é sempre o preço cheio do cadastro.
 */
export function precoDaHora(produto, promos = [], agora = new Date()) {
  const normal = produto?.preco_venda ?? null;
  let melhor = null;
  for (const pr of promos) {
    if (pr.ativo !== undefined && !pr.ativo) continue;
    if (!dentroDaJanela(pr, agora)) continue;
    const v = Number(pr.preco);
    if (Number.isFinite(v) && (melhor === null || v < melhor)) melhor = v;
  }
  if (melhor !== null) return { preco: melhor, promo: true, preco_normal: normal };
  return { preco: normal, promo: false, preco_normal: normal };
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Confere e arruma uma janela vinda da tela: { janela } ou { erro }. Tudo vazio vira null (sempre). */
export function validarJanela(corpo = {}) {
  const dias = diasDe(corpo.dias);
  const vazio = (v) => v === undefined || v === null || String(v).trim() === '';
  const ini = vazio(corpo.hora_inicio) ? null : String(corpo.hora_inicio).trim();
  const fim = vazio(corpo.hora_fim) ? null : String(corpo.hora_fim).trim();
  if ((ini && !fim) || (!ini && fim)) return { erro: 'Preencha os dois horários (de e até) ou deixe os dois vazios.' };
  if (ini && (!HORA.test(ini) || !HORA.test(fim))) return { erro: 'Horário inválido. Use o formato 18:00.' };
  if (ini && ini === fim) return { erro: 'O horário de início e o de fim não podem ser iguais.' };
  const di = vazio(corpo.data_inicio) ? null : String(corpo.data_inicio).trim();
  const df = vazio(corpo.data_fim) ? null : String(corpo.data_fim).trim();
  for (const d of [di, df]) if (d && (!DATA.test(d) || Number.isNaN(Date.parse(d + 'T00:00:00Z')))) return { erro: 'Data inválida.' };
  if (di && df && di > df) return { erro: 'A data final é antes da inicial.' };
  return { janela: { dias: dias ? dias.join(',') : null, hora_inicio: ini, hora_fim: fim, data_inicio: di, data_fim: df } };
}

/** Janela sem nenhuma restrição vira "sempre" (agenda NULL no banco). */
export const janelaVazia = (j) => !j || (!j.dias && !j.hora_inicio && !j.hora_fim && !j.data_inicio && !j.data_fim);
