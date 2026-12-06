// Relatório gerencial: atraso de cada bebida/prato contra o tempo padrão de preparo. Puro: recebe as linhas já lidas do banco.
const r1 = (x) => Math.round(x * 10) / 10;
export const MAX_MIN = 180;   // acima disso é pedido esquecido aberto: fica fora

/**
 * `linhas` = [{ nome, padrao (min), real (min), quem, hora }] — um item preparado cada.
 * Atrasou = real passou do padrão. Devolve resumo por produto, por pessoa, por hora e os piores casos.
 */
export function resumirAtrasos(linhas) {
  const ok = linhas.filter((l) => Number.isFinite(l.real) && l.real >= 0 && l.real <= MAX_MIN && l.padrao > 0);
  const juntar = (chave) => {
    const m = new Map();
    for (const l of ok) {
      const k = chave(l) ?? '—', x = m.get(k) ?? { nome: k, feitos: 0, atrasados: 0, soma_real: 0, soma_atraso: 0, pior: 0, padrao: l.padrao };
      const atraso = l.real - l.padrao;
      x.feitos++; x.soma_real += l.real;
      if (atraso > 0) { x.atrasados++; x.soma_atraso += atraso; x.pior = Math.max(x.pior, atraso); }
      m.set(k, x);
    }
    return [...m.values()].map((x) => ({ nome: x.nome, feitos: x.feitos, atrasados: x.atrasados, pct: Math.round((x.atrasados / x.feitos) * 100),
      media_real: r1(x.soma_real / x.feitos), padrao: r1(x.padrao), atraso_medio: x.atrasados ? r1(x.soma_atraso / x.atrasados) : 0, pior: r1(x.pior) }))
      .sort((a, b) => b.atrasados - a.atrasados || b.pct - a.pct || a.nome.localeCompare(b.nome, 'pt-BR'));
  };
  const total = ok.length, atrasados = ok.filter((l) => l.real > l.padrao).length;
  return {
    itens: total, atrasados, pct: total ? Math.round((atrasados / total) * 100) : 0,
    por_produto: juntar((l) => l.nome),
    por_pessoa: juntar((l) => l.quem || 'Sem registro de quem fez'),
    por_hora: juntar((l) => (l.hora == null ? null : String(l.hora).padStart(2, '0') + 'h')).sort((a, b) => a.nome.localeCompare(b.nome)),
    piores: ok.filter((l) => l.real > l.padrao).sort((a, b) => (b.real - b.padrao) - (a.real - a.padrao)).slice(0, 10)
      .map((l) => ({ nome: l.nome, quem: l.quem || null, dia: l.dia, padrao: r1(l.padrao), real: r1(l.real), atraso: r1(l.real - l.padrao) })),
  };
}
