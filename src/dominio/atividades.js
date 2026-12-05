// Atividades da pré-operação: quem chega a que horas. Função pura, sem banco.
//
// Cada atividade tem minutos (já calculados para o dia), horário limite ('HH:MM'), prioridade (1 = primeiro)
// e a lista de quem pode fazer (vazia = qualquer um). O cálculo anda de trás para frente:
// a atividade de maior prioridade pega o horário mais perto do limite, com a pessoa que fica livre mais tarde
// (a "mais livre"); cada pessoa passa a estar ocupada a partir do começo dessa atividade.
// A chegada de cada pessoa é o começo da primeira atividade dela.

export const hhmm = (min) => { const m = Math.max(0, Math.round(min)); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const minutos = (t) => { if (t === null || t === undefined || String(t).trim() === '') return null; const [h, m] = String(t ?? '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };

/** Minutos da atividade no dia: tarefa = fixos; produção = quantidade × minutos por unidade (arredonda para cima). */
export function minutosDoDia(a, quantidade) {
  if (a.tipo === 'producao') return Math.ceil(Math.max(0, Number(quantidade) || 0) * (Number(a.minutos_por_unidade) || 0));
  return Math.max(0, Number(a.minutos) || 0);
}

/** A atividade vale nesse dia da semana (0 = domingo)? dias = "2,3" ou lista; vazio = todos. */
export function valeNoDia(a, diaSemana) {
  if (a.dias == null || a.dias === '') return true;
  const l = Array.isArray(a.dias) ? a.dias : String(a.dias).split(',');
  return l.map(Number).includes(diaSemana);
}

/**
 * @param {{id:any, nome:string, minutos:number, limite:string, prioridade:number, pessoas:number[]}[]} atividades
 * @param {{id:number, nome:string}[]} pessoas
 * @returns {{ total_min:number, geral:string|null, pessoas:{id,nome,chegada,minutos}[], plano:{atividade,nome,pessoa,inicio,fim}[], sem_pessoa:string[] }}
 */
export function horarioDeChegada(atividades, pessoas) {
  const livre = new Map(pessoas.map((p) => [p.id, Infinity]));   // a partir de quando (para trás) a pessoa já está ocupada
  const carga = new Map(pessoas.map((p) => [p.id, 0]));
  const plano = [], semPessoa = [];
  const ordem = atividades.filter((a) => a.minutos > 0)
    .sort((a, b) => (a.prioridade ?? 5) - (b.prioridade ?? 5) || (minutos(b.limite) ?? 0) - (minutos(a.limite) ?? 0) || b.minutos - a.minutos);
  // procura: em quantas atividades restantes, com lista de quem pode, a pessoa é necessária (no empate, deixa livre quem é mais procurado)
  const procura = new Map(pessoas.map((p) => [p.id, 0]));
  for (const a of ordem) for (const id of a.pessoas ?? []) if (procura.has(id)) procura.set(id, procura.get(id) + 1);
  for (const a of ordem) {
    for (const id of a.pessoas ?? []) if (procura.has(id)) procura.set(id, procura.get(id) - 1);
    const lim = minutos(a.limite) ?? 18 * 60;
    const podem = (a.pessoas?.length ? a.pessoas : pessoas.map((p) => p.id)).filter((id) => livre.has(id));
    if (!podem.length) { semPessoa.push(a.nome); continue; }
    let melhor = null;
    for (const id of podem) {
      const fim = Math.min(lim, livre.get(id)), ini = fim - a.minutos;
      const empate = melhor && ini === melhor.ini && (procura.get(id) < procura.get(melhor.id) || (procura.get(id) === procura.get(melhor.id) && carga.get(id) < carga.get(melhor.id)));
      if (!melhor || ini > melhor.ini || empate) melhor = { id, ini, fim };
    }
    livre.set(melhor.id, melhor.ini); carga.set(melhor.id, carga.get(melhor.id) + a.minutos);
    plano.push({ atividade: a.id, nome: a.nome, pessoa: melhor.id, inicio: hhmm(melhor.ini), fim: hhmm(melhor.fim), ini: melhor.ini });
  }
  const lista = pessoas.filter((p) => carga.get(p.id) > 0).map((p) => ({ id: p.id, nome: p.nome, chegada: hhmm(livre.get(p.id)), chegada_min: livre.get(p.id), minutos: carga.get(p.id) }))
    .sort((a, b) => a.chegada_min - b.chegada_min);
  return {
    total_min: plano.reduce((s, x) => s + (minutos(x.fim) - x.ini), 0),
    geral: lista.length ? lista[0].chegada : null,
    pessoas: lista.map(({ chegada_min, ...r }) => r),
    plano: plano.sort((a, b) => a.ini - b.ini).map(({ ini, ...r }) => r),
    sem_pessoa: semPessoa,
  };
}

/** "2 h 10" / "45 min". */
export function duracao(min) { const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h${m ? ' ' + String(m).padStart(2, '0') : ''}` : `${m} min`; }
