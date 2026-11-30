// Login com Google (Google Identity Services): confere o token (ID token) que o Google devolve.
// Usado pela equipe (src/auth.js) e pelos clientes (src/clientes.js). Um só cliente OAuth serve aos dois.
const CERTIFICADOS = 'https://www.googleapis.com/oauth2/v3/certs';
const UMA_HORA = 3600 * 1000;
let certs = null, certsAte = 0;   // chaves públicas do Google, guardadas neste aparelho (isolate) por 1 hora

/** Chave de cliente do login com Google: GOOGLE_CLIENT_ID, ou o cliente Web do Gmail (o mesmo cliente OAuth, com a origem do site autorizada). */
export const clienteGoogle = (env) => env.GOOGLE_CLIENT_ID || env.GMAIL_CLIENT_ID || null;

/** Chaves públicas do Google (JWKS). Sem resposta válida, devolve null e o login é recusado. */
export async function certificadosGoogle(agora = Date.now()) {
  if (certs && agora < certsAte) return certs;
  const j = await fetch(CERTIFICADOS).then((r) => r.json()).catch(() => null);
  if (!j?.keys) return null;
  certs = j; certsAte = agora + UMA_HORA;
  return certs;
}

const b64uParaBytes = (x) => Uint8Array.from(atob(x.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(x.length / 4) * 4, '=')), (c) => c.charCodeAt(0));
const decodificar = (x) => JSON.parse(new TextDecoder().decode(b64uParaBytes(x)));

/** Confere a assinatura do token e as regras (emissor, app, validade). Devolve { sub, email, nome } ou null.
 * O e-mail só vem se o Google confirmou que ele é da pessoa (email_verified). */
export async function verificarGoogle(credential, clientId, jwks, agora = Date.now()) {
  const [h, p, s] = String(credential ?? '').split('.'); if (!s) return null;
  let cab, dados; try { cab = decodificar(h); dados = decodificar(p); } catch { return null; }
  const jwk = jwks?.keys?.find((k) => k.kid === cab.kid); if (!jwk || cab.alg !== 'RS256') return null;
  const chave = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', chave, b64uParaBytes(s), new TextEncoder().encode(`${h}.${p}`)))) return null;
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(dados.iss) || dados.aud !== clientId || !(dados.exp * 1000 > agora) || !dados.sub) return null;
  return { sub: String(dados.sub), email: dados.email_verified === true ? String(dados.email ?? '').toLowerCase() || null : null, nome: String(dados.name ?? '').slice(0, 40) };
}
