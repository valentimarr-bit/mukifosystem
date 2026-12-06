// Versão e autoria do Mukifosystem (mostradas em Gestão › Sistema › Sobre). Ao entregar uma mudança relevante: subir `numero`, a data
// e o package.json (o teste confere os dois).
import { json } from './api.js';
import { usuarioLogado } from './auth.js';

export const VERSAO = { nome: 'Mukifosystem', numero: '0.3.0', data: '2026-12-06', local: 'Mukifo — Rua Mariante 627, Rio Branco, Porto Alegre' };
export const AUTORES = [
  { nome: 'V', papel: 'Criador e dono do Mukifosystem', telefone: '+5551996091650' },
  { nome: 'Claude (Anthropic)', papel: 'Desenvolvimento do código com inteligência artificial' },
];

export async function getSistemaInfo(request, env) {
  if (!(await usuarioLogado(request, env))) return json({ erro: 'Entre com seu nome e senha' }, 401);
  return json({ versao: VERSAO, autores: AUTORES });
}
