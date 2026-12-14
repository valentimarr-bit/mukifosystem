// Regras da CLT para a escala de folgas (funções puras, sem banco).
// Cada aviso diz o que está errado, o artigo da lei e se foi desconsiderado (extra, dia marcado ou CLT desligada na tela).
//
// Leis usadas (conferidas em 14/12/2026):
// - Emenda Constitucional 141/2026 (fim da escala 6x1): a partir de 16/12/2026, 42 h por semana e duas folgas de 24 h por semana
//   (uma de preferência no domingo); a partir de 16/12/2027, 40 h por semana. Antes: 44 h e uma folga (CF art. 7º, XIII e XV).
// - CLT art. 58 e 59: 8 h normais por dia e no máximo 2 h extras (total 10 h), com acordo e 50% a mais.
// - CLT art. 66: 11 h de descanso entre o fim de um dia e o começo do outro.
// - CLT art. 67 e OJ 410 do TST: a folga semanal não pode passar do 7º dia (no máximo 6 dias seguidos de trabalho).
// - CLT art. 71: mais de 6 h → intervalo de 1 h a 2 h; de 4 h a 6 h → 15 min. Acordo/convenção coletiva pode baixar para 30 min (art. 611-A, III).
// - CLT art. 73: trabalho entre 22 h e 5 h é noturno (20% a mais e hora de 52 min 30 s).
// - Lei 10.101/2000, art. 6º (comércio): a folga cai num domingo pelo menos 1 vez a cada 3 semanas.
// - CLT art. 386: empregada mulher que trabalha no domingo tem folga em domingo a cada 15 dias.
// - Lei 605/1949, art. 9º e Súmula 146 do TST: trabalho em feriado → pagar em dobro ou dar folga em outro dia.
// - CLT art. 134: férias em até 3 partes, uma com 14 dias ou mais e as outras com 5 dias ou mais; não podem começar
//   nos 2 dias antes de feriado ou da folga semanal. Art. 137: férias fora do prazo são pagas em dobro.

export const DIA_MIN = 1440;
const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** Limites que valem na data (a lei mudou em 16/12/2026 e muda de novo em 16/12/2027). */
export const MARCOS = [
  { desde: '0000-01-01', semanal: 44, folgas: 1, lei: 'CF art. 7º, XIII e XV' },
  { desde: '2026-12-16', semanal: 42, folgas: 2, lei: 'EC 141/2026 (fim da 6x1)' },
  { desde: '2027-12-16', semanal: 40, folgas: 2, lei: 'EC 141/2026 (fim da 6x1)' },
];
export function regrasNaData(iso) {
  let r = MARCOS[0];
  for (const m of MARCOS) if (iso >= m.desde) r = m;
  return r;
}

// ---- datas e horas ----
const utc = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const somarDias = (iso, n) => new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10);
export const diaDaSemana = (iso) => new Date(utc(iso)).getUTCDay();   // 0 = domingo
export const segundaDa = (iso) => somarDias(iso, -((diaDaSemana(iso) + 6) % 7));
export const diasEntre = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export function listaDias(de, ate) { const out = []; for (let d = de; d <= ate; d = somarDias(d, 1)) out.push(d); return out; }

/** 'HH:MM' → minutos do dia, ou null se não for hora válida. */
export function minutos(h) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(h ?? '').trim());
  if (!m) return null;
  const hh = Number(m[1]), mm = Number(m[2]);
  return hh < 24 && mm < 60 ? hh * 60 + mm : null;
}
export const horas = (min) => {
  const h = Math.floor(Math.abs(min) / 60), m = Math.round(Math.abs(min) % 60);
  return (min < 0 ? '-' : '') + (m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`);
};
const dataBr = (iso) => `${NOMES_DIA[diaDaSemana(iso)]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Minutos noturnos (22h às 5h) entre `ini` e `fim`, contados a partir da meia-noite do dia da entrada (fim pode passar de 1440). */
export function minutosNoturnos(ini, fim) {
  let n = 0;
  for (let base = -DIA_MIN; base <= fim; base += DIA_MIN) {
    for (const [a, b] of [[base, base + 5 * 60], [base + 22 * 60, base + DIA_MIN]]) n += Math.max(0, Math.min(fim, b) - Math.max(ini, a));
  }
  return n;
}

/** Conta do turno: começo e fim (minutos desde a meia-noite do dia; saída antes da entrada = vira a noite), tempo bruto, trabalhado e noturno. */
export function contaTurno(t) {
  const ini = minutos(t?.entrada), s = minutos(t?.saida);
  if (ini == null || s == null) return null;
  const fim = s > ini ? s : s + DIA_MIN;
  const intervalo = Math.max(0, Math.round(Number(t.intervalo_min) || 0));
  const bruto = fim - ini;
  return { ini, fim, bruto, intervalo, trabalhado: Math.max(0, bruto - intervalo), noturno: minutosNoturnos(ini, fim) };
}

const TRABALHA = (t) => t?.tipo === 'trabalho';

// ---- verificação ----
/**
 * Confere a escala. Entrada:
 * - funcionarios: [{ id, nome, contrato: 'clt'|'extra', domingo_quinzenal, admissao }]
 * - dias: [{ funcionario_id, dia, tipo: 'trabalho'|'folga'|'falta'|'atestado', entrada, saida, intervalo_min, ignorar_clt }]
 *   (pode trazer dias antes de `de` para conferir dias seguidos, domingos e descanso entre jornadas)
 * - ferias: [{ id, funcionario_id, inicio, fim, ignorar_clt }]
 * - de, ate: período mostrado (só sai aviso desses dias); hoje; feriado(iso) → { nome } | null; ignorarTudo (CLT desligada na tela)
 * Saída: [{ nivel: 'erro'|'atencao'|'info', regra, funcionario_id, dia, texto, lei, ignorado }]
 *   erro = fere a lei; atencao = pode, mas com condição (acordo, pagar a mais); info = só para saber.
 */
export function verificarEscala({ funcionarios = [], dias = [], ferias = [], de, ate, hoje, feriado = () => null, ignorarTudo = false }) {
  const avisos = [];
  for (const f of funcionarios) {
    const extra = f.contrato === 'extra';
    const meus = new Map(dias.filter((d) => d.funcionario_id === f.id).map((d) => [d.dia, d]));
    const minhasFerias = ferias.filter((x) => x.funcionario_id === f.id).sort((a, b) => a.inicio.localeCompare(b.inicio));
    const emFerias = (iso) => minhasFerias.find((x) => iso >= x.inicio && iso <= x.fim);
    const marcado = (d) => !!meus.get(d)?.ignorar_clt;
    // `junto`: os dias que fazem parte do mesmo aviso (a semana, os dias seguidos, os domingos). Cada dia marcado "sem CLT" perdoa um dia a mais:
    // o aviso fica desconsiderado quando os dias marcados cobrem o `excesso` (ex.: 6 dias na semana com 1 marcado = ok; 7 dias com 1 marcado = ainda fere).
    const add = (nivel, regra, dia, texto, lei, junto = null, excesso = 1) => {
      if (dia && (dia < de || dia > ate)) return;
      const ignorado = ignorarTudo || extra || (junto ? junto.filter(marcado).length >= excesso : !!(dia && marcado(dia)));
      avisos.push({ nivel, regra, funcionario_id: f.id, dia, texto, lei, ignorado });
    };
    const inicio = [...meus.keys(), de].sort()[0];

    // 1) Cada dia de trabalho
    let seguidos = [], domingos = [];
    for (const dia of listaDias(inicio, ate)) {
      const t = meus.get(dia);
      if (!TRABALHA(t)) {
        seguidos = [];
        if (diaDaSemana(dia) === 0) domingos = [];
        continue;
      }
      seguidos.push(dia);
      if (seguidos.length >= 7) add('erro', 'dias_seguidos', dia, `${seguidos.length}º dia seguido de trabalho (${dataBr(dia)}): a folga da semana não pode passar do 7º dia.`, 'CLT art. 67 e OJ 410 do TST', seguidos, seguidos.length - 6);
      if (diaDaSemana(dia) === 0) {
        domingos.push(dia);
        if (f.domingo_quinzenal && domingos.length >= 2) add('erro', 'domingo_mulher', dia, `${domingos.length}º domingo seguido trabalhando (${dataBr(dia)}): empregada mulher folga um domingo a cada 15 dias.`, 'CLT art. 386', domingos, domingos.length - 1);
        else if (!f.domingo_quinzenal && domingos.length >= 3) add('erro', 'domingo', dia, `${domingos.length}º domingo seguido trabalhando (${dataBr(dia)}): a folga tem que cair num domingo pelo menos 1 vez a cada 3 semanas.`, 'Lei 10.101/2000, art. 6º', domingos, domingos.length - 2);
      }
      const c = contaTurno(t);
      if (!c) { add('erro', 'horario', dia, `${dataBr(dia)}: falta a hora de chegada ou de saída.`, ''); continue; }
      const fx = emFerias(dia);
      if (fx) add('erro', 'ferias', dia, `${dataBr(dia)}: está de férias (${fx.inicio.slice(8)}/${fx.inicio.slice(5, 7)} a ${fx.fim.slice(8)}/${fx.fim.slice(5, 7)}) e está escalado para trabalhar.`, 'CLT art. 129');
      if (c.trabalhado > 10 * 60) add('erro', 'jornada_10h', dia, `${dataBr(dia)}: ${horas(c.trabalhado)} de trabalho. O máximo é 10h (8h + 2h extras).`, 'CLT art. 59');
      else if (c.trabalhado > 8 * 60) add('atencao', 'hora_extra', dia, `${dataBr(dia)}: ${horas(c.trabalhado - 480)} de hora extra (passa de 8h). Precisa de acordo e pagar 50% a mais, ou banco de horas.`, 'CLT art. 59; CF art. 7º, XVI');
      if (c.trabalhado > 6 * 60) {
        if (c.intervalo < 30) add('erro', 'intervalo', dia, `${dataBr(dia)}: mais de 6h de trabalho pede 1h de intervalo (tem ${c.intervalo} min).`, 'CLT art. 71');
        else if (c.intervalo < 60) add('atencao', 'intervalo_reduzido', dia, `${dataBr(dia)}: intervalo de ${c.intervalo} min. Menos de 1h só vale se a convenção ou acordo coletivo permitir (mínimo 30 min).`, 'CLT art. 71 e 611-A, III');
        else if (c.intervalo > 120) add('atencao', 'intervalo_longo', dia, `${dataBr(dia)}: intervalo de ${horas(c.intervalo)}. Mais de 2h só com acordo escrito.`, 'CLT art. 71');
      } else if (c.trabalhado > 4 * 60 && c.intervalo < 15) add('erro', 'intervalo', dia, `${dataBr(dia)}: de 4h a 6h de trabalho pede 15 min de intervalo (tem ${c.intervalo} min).`, 'CLT art. 71, § 1º');
      const fer = feriado(dia);
      if (fer) add('atencao', 'feriado', dia, `${dataBr(dia)} é feriado (${fer.nome}): pagar em dobro ou dar folga em outro dia.`, 'Lei 605/1949, art. 9º; Súmula 146 do TST');
      // Descanso entre jornadas: do fim de ontem até o começo de hoje.
      const ontem = meus.get(somarDias(dia, -1));
      const co = TRABALHA(ontem) ? contaTurno(ontem) : null;
      if (co) {
        const descanso = c.ini + DIA_MIN - co.fim;
        if (descanso < 11 * 60) add('erro', 'interjornada', dia, `${dataBr(dia)}: só ${horas(Math.max(0, descanso))} de descanso desde a saída do dia anterior. O mínimo é 11h.`, 'CLT art. 66', [dia, somarDias(dia, -1)]);
      }
    }

    // 2) Cada semana (segunda a domingo) que cruza o período
    for (let seg = segundaDa(de); seg <= ate; seg = somarDias(seg, 7)) {
      const dom = somarDias(seg, 6), regra = regrasNaData(dom);
      const semana = listaDias(seg, dom);
      const trabalhados = semana.filter((d) => TRABALHA(meus.get(d)));
      const total = trabalhados.reduce((s, d) => s + (contaTurno(meus.get(d))?.trabalhado ?? 0), 0);
      const ultimo = trabalhados.at(-1) ?? dom;
      const diaAviso = ultimo < de ? de : ultimo > ate ? ate : ultimo;
      const noturno = trabalhados.reduce((s, d) => s + (contaTurno(meus.get(d))?.noturno ?? 0), 0);
      if (noturno > 0) add('info', 'noturno', diaAviso, `Semana de ${seg.slice(8)}/${seg.slice(5, 7)}: ${horas(noturno)} entre 22h e 5h. Paga adicional noturno de 20%, e cada hora noturna conta como 52 min 30 s.`, 'CLT art. 73');
      if (total > regra.semanal * 60) add('atencao', 'semana_horas', diaAviso, `Semana de ${seg.slice(8)}/${seg.slice(5, 7)}: ${horas(total)} de trabalho, passa do limite de ${regra.semanal}h (${horas(total - regra.semanal * 60)} de hora extra).`, regra.lei, trabalhados,
        // desconsiderado quando, tirando os dias marcados "sem CLT", a semana cabe no limite
        trabalhados.filter(marcado).length && total - trabalhados.filter(marcado).reduce((s, d) => s + (contaTurno(meus.get(d))?.trabalhado ?? 0), 0) <= regra.semanal * 60 ? 0 : 99);
      // Folgas: só confere semana que está toda montada no período mostrado (dias em branco contam como folga).
      const folgas = 7 - trabalhados.length - semana.filter((d) => d < de || d > ate).length;
      if (seg >= de && dom <= ate && folgas < regra.folgas) {
        add('erro', 'folgas_semana', diaAviso, `Semana de ${seg.slice(8)}/${seg.slice(5, 7)}: ${folgas === 0 ? 'nenhuma folga' : `só ${folgas} folga`}. A lei pede ${regra.folgas === 2 ? 'duas folgas por semana (uma de preferência no domingo)' : 'uma folga por semana'}.`, regra.lei, trabalhados, regra.folgas - folgas);
      }
    }

    // 3) Férias
    const folgaOuDomingo = (iso) => meus.get(iso)?.tipo === 'folga' || (!meus.has(iso) && diaDaSemana(iso) === 0);
    for (const fx of minhasFerias) {
      if (fx.fim < de || fx.inicio > ate) continue;
      const dias = diasEntre(fx.inicio, fx.fim) + 1;
      const addF = (nivel, regra, texto, lei) => {
        const ignorado = ignorarTudo || extra || !!fx.ignorar_clt;
        avisos.push({ nivel, regra, funcionario_id: f.id, dia: fx.inicio, ferias_id: fx.id, texto, lei, ignorado });
      };
      if (dias < 5) addF('erro', 'ferias_curta', `Férias de ${dias} dia${dias > 1 ? 's' : ''}: cada parte precisa ter pelo menos 5 dias.`, 'CLT art. 134, § 1º');
      for (const n of [1, 2]) {
        const d = somarDias(fx.inicio, n), fer = feriado(d);
        if (fer || folgaOuDomingo(d)) {
          addF('erro', 'ferias_inicio', `Férias começando ${dataBr(fx.inicio)}: não podem começar nos 2 dias antes de ${fer ? `feriado (${fer.nome})` : 'folga semanal ou domingo'}.`, 'CLT art. 134, § 3º');
          break;
        }
      }
    }
    // Partes de férias do mesmo período (pelo período de concessão se tem admissão; senão, pelo ano em que começam)
    const grupoDe = (fx) => {
      if (!f.admissao) return fx.inicio.slice(0, 4);
      let k = 0;
      while (aniversario(f.admissao, k + 2) <= fx.inicio) k++;
      return `p${k}`;
    };
    const grupos = new Map();
    for (const fx of minhasFerias) { const g = grupoDe(fx); grupos.set(g, [...(grupos.get(g) ?? []), fx]); }
    for (const partes of grupos.values()) {
      const tamanhos = partes.map((x) => diasEntre(x.inicio, x.fim) + 1), soma = tamanhos.reduce((a, b) => a + b, 0);
      const ultima = partes.at(-1);
      if (ultima.fim < de || ultima.inicio > ate) continue;
      const addG = (nivel, regra, texto, lei) => avisos.push({ nivel, regra, funcionario_id: f.id, dia: ultima.inicio, ferias_id: ultima.id, texto, lei,
        ignorado: ignorarTudo || extra || partes.some((x) => x.ignorar_clt) });
      if (partes.length > 3) addG('erro', 'ferias_partes', `Férias divididas em ${partes.length} partes: o máximo é 3.`, 'CLT art. 134, § 1º');
      if (soma > 30) addG('erro', 'ferias_30', `${soma} dias de férias no mesmo período: o máximo é 30.`, 'CLT art. 130');
      if (partes.length > 1 && !tamanhos.some((t) => t >= 14) && (partes.length >= 3 || 30 - soma < 14)) addG('erro', 'ferias_14', 'Quando as férias são divididas, uma das partes precisa ter 14 dias ou mais.', 'CLT art. 134, § 1º');
    }
    // Prazo das férias: com admissão, avisa quando o prazo para tirar está correndo e ainda faltam dias marcados.
    if (f.admissao && hoje && !extra) {
      for (let k = 0; aniversario(f.admissao, k + 1) <= hoje; k++) {
        const ini = aniversario(f.admissao, k + 1), limite = somarDias(aniversario(f.admissao, k + 2), -1);
        if (limite < hoje) continue;   // períodos antigos: não dá para saber o que já foi tirado antes do sistema
        const marcadas = minhasFerias.filter((x) => x.inicio >= ini && x.inicio <= limite).reduce((s, x) => s + diasEntre(x.inicio, x.fim) + 1, 0);
        if (marcadas >= 30) continue;
        const faltam = diasEntre(hoje, limite);
        avisos.push({ nivel: faltam <= 90 ? 'atencao' : 'info', regra: 'ferias_prazo', funcionario_id: f.id, dia: null,
          texto: `Férias: precisa tirar até ${limite.slice(8)}/${limite.slice(5, 7)}/${limite.slice(0, 4)} (faltam ${30 - marcadas} dias marcados). Depois disso, paga em dobro.`,
          lei: 'CLT art. 134 e 137', ignorado: ignorarTudo });
      }
    }
  }
  const ordem = { erro: 0, atencao: 1, info: 2 };
  return avisos.sort((a, b) => (a.ignorado - b.ignorado) || ordem[a.nivel] - ordem[b.nivel] || String(a.dia ?? '').localeCompare(String(b.dia ?? '')));
}

/** Mesma data, `anos` depois (29/02 vira 28/02 em ano comum). */
export function aniversario(iso, anos) {
  const [y, m, d] = iso.split('-').map(Number);
  const ano = y + anos, ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return `${ano}-${String(m).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

/** Chave para comparar avisos antes e depois de uma mudança. */
export const chaveAviso = (a) => `${a.funcionario_id}|${a.regra}|${a.dia ?? ''}|${a.ferias_id ?? ''}`;

/** Avisos de "fere a lei" que a mudança criou (estavam fora antes e não estão desconsiderados). */
export function errosNovos(antes, depois) {
  const tinha = new Set(antes.filter((a) => a.nivel === 'erro' && !a.ignorado).map(chaveAviso));
  return depois.filter((a) => a.nivel === 'erro' && !a.ignorado && !tinha.has(chaveAviso(a)));
}

/** Resumo de cada pessoa na semana: horas trabalhadas, dias de trabalho, folgas. */
export function resumoSemana(dias, funcionarioId, seg) {
  const semana = listaDias(seg, somarDias(seg, 6)).map((d) => dias.find((x) => x.funcionario_id === funcionarioId && x.dia === d));
  const trab = semana.filter(TRABALHA);
  return { minutos: trab.reduce((s, t) => s + (contaTurno(t)?.trabalhado ?? 0), 0), dias: trab.length, folgas: 7 - trab.length };
}
