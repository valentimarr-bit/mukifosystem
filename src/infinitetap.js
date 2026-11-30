// InfiniteTap: o celular do funcionário vira maquininha de cartão (app InfinitePay, aproximação).
//
// Fluxo: a equipe cobra "no celular" (venda.js, cobrar com celular: true) → iniciarTap cria um link de retorno
// de uso único (tap_token, 15 min, só o hash fica no banco) e devolve o deeplink do InfinitePay →
// o app abre tap.html?k=<token>&nsu=...&aut=... → a página manda tudo para retornoTap.
//
// MODELO DE SEGURANÇA: o retorno vem do celular, não dos servidores da InfinitePay. Por isso ele só é aceito
// quando traz o token de uso único criado por alguém logado da equipe para aquela cobrança exata (order_id
// igual ao id da cobrança). Cada pagamento fica em tap_pagamento com NSU único, e o Dono confere tudo na tela
// "Conferência InfiniteTap" (pagamentos.html) contra o extrato do app InfinitePay.
import { json } from './api.js';
import { hashToken } from './auth.js';
import { conferirQuitacao, diaDoTurno } from './venda.js';

const erro = (msg, status = 400) => json({ erro: msg }, status);
const r2 = (x) => Math.round(x * 100) / 100;
export const MSG_DESLIGADA = 'Maquininha no celular desligada';
const TOKEN_MIN = 15;

/** Configuração (não são segredos): ligado/desligado, InfiniteTag (sem $) e CNPJ da conta (só dígitos). */
export async function lerConfigTap(db) {
  const { results } = await db.prepare("SELECT chave, valor FROM configuracao WHERE chave IN ('infinitetap_ativo', 'infinitetap_handle', 'infinitetap_doc')").all();
  const m = Object.fromEntries(results.map((r) => [r.chave, r.valor]));
  return { ativo: m.infinitetap_ativo === 'sim', handle: m.infinitetap_handle ?? '', doc: m.infinitetap_doc ?? '' };
}

/** Só diz se está ligado (a tela de venda usa isso para mostrar o botão). */
export async function tapLigado(db) {
  return (await lerConfigTap(db)).ativo;
}

async function gravar(db, chave, valor) {
  await db.prepare('INSERT INTO configuracao (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor').bind(chave, valor).run();
}

/** GET/PUT /api/pagamentos/infinitetap — só o Dono. */
export async function rotearTapConfig(request, env, eu) {
  if (eu.papel !== 'superadmin') return erro('Só o Dono configura a maquininha no celular.', 403);
  if (request.method === 'GET') return json({ ...(await lerConfigTap(env.DB)), mensagem_ajuda: AJUDA });
  let c = {};
  try { c = await request.json(); } catch { /* vazio */ }
  const ativo = c?.ativo === true;
  const handle = String(c?.handle ?? '').trim().replace(/^\$+/, '');
  const doc = String(c?.doc ?? '').replace(/\D/g, '');
  if (ativo) {
    if (!/^[A-Za-z0-9_]{2,40}$/.test(handle)) return erro('Digite o InfiniteTag da conta (só letras, números e _, sem o $).');
    if (doc.length !== 14) return erro('Digite o CNPJ da conta do InfinitePay (14 números).');
  }
  await gravar(env.DB, 'infinitetap_ativo', ativo ? 'sim' : 'nao');
  if (handle || !ativo) await gravar(env.DB, 'infinitetap_handle', handle);
  if (doc || !ativo) await gravar(env.DB, 'infinitetap_doc', doc);
  return json({ ok: true, ...(await lerConfigTap(env.DB)) });
}

export const AJUDA = 'Cada celular precisa do app InfinitePay instalado e logado na conta do bar (o dono pode criar acesso para funcionários no app). Funciona em Android com NFC e iPhone XS ou mais novo.';

/** Deeplink do InfiniteTap. Valor em centavos (inteiro); result_url volta com order_id, nsu e aut. */
export function deeplinkTap({ centavos, debito, cid, resultUrl, handle, doc }) {
  const q = new URLSearchParams({
    amount: String(centavos), payment_method: debito ? 'debit' : 'credit', installments: '1',
    order_id: cid, result_url: resultUrl, app_client_referrer: 'Mukifo', handle, doc_number: doc, af_force_deeplink: 'true',
  });
  return 'infinitepaydash://infinitetap-app?' + q.toString();
}

const tokenNovo = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** POST /api/venda/cobrancas/:id/tap/iniciar — gera o link de uso único e devolve o deeplink. */
export async function iniciarTap(db, url, cid, eu) {
  const cfg = await lerConfigTap(db);
  if (!cfg.ativo) return erro(MSG_DESLIGADA, 409);
  const c = await db.prepare('SELECT id, forma, valor, status, via_celular FROM cobranca WHERE id = ?').bind(cid).first();
  if (!c) return erro('Cobrança não encontrada.', 404);
  if (!c.via_celular) return erro('Esta cobrança não é do celular.', 409);
  if (c.status !== 'pendente') return erro(c.status === 'paga' ? 'Essa cobrança já foi paga.' : 'Essa cobrança já foi cancelada.', 409);
  const token = tokenNovo();
  await db.prepare(`INSERT INTO tap_token (token_hash, cobranca_id, operador, expira_em) VALUES (?, ?, ?, datetime('now', '+${TOKEN_MIN} minutes'))`)
    .bind(await hashToken(token), cid, eu.nome).run();
  const centavos = Math.round(c.valor * 100);
  const deeplink = deeplinkTap({ centavos, debito: c.forma === 'debito', cid, resultUrl: `${url.origin}/tap.html?k=${token}`, handle: cfg.handle, doc: cfg.doc });
  return json({ ok: true, deeplink, valor: r2(c.valor), valor_centavos: centavos, minutos_validade: TOKEN_MIN });
}

/** Lê o valor que o app devolveu. Com vírgula ou ponto é reais; só dígitos é centavos (o que mandamos). Null = não veio. */
export function valorDoRetorno(v) {
  if (v == null || String(v).trim() === '') return { valor: null, presente: false };
  const s = String(v).trim();
  if (/^\d+(\.\d{1,2})$/.test(s) || /^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s) || /^\d+,\d{1,2}$/.test(s)) {
    const n = Number(s.replace(/\.(?=\d{3})/g, '').replace(',', '.'));
    return { valor: Number.isFinite(n) ? r2(n) : null, presente: true };
  }
  if (/^\d+$/.test(s)) return { valor: r2(Number(s) / 100), presente: true };
  return { valor: null, presente: true };
}

/** Parâmetros que voltaram do app: só texto, sem o token, com limite de tamanho. */
function limparParams(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return {};
  const out = {};
  for (const [k, v] of Object.entries(p).slice(0, 40)) {
    if (k === 'k' || v == null || typeof v === 'object') continue;
    out[String(k).slice(0, 40)] = String(v).slice(0, 200);
  }
  return out;
}

/** Falha pelo que voltou: erro explícito ou status de cancelamento/recusa. */
const FALHA = /cancel|recus|negad|fail|erro|declin/i;

/** POST /api/venda/tap/retorno — público (a página tap.html chama). Só o token de uso único autoriza. */
export async function retornoTap(db, corpo) {
  const k = String(corpo?.k ?? '');
  if (k.length < 20) return erro('Link inválido.', 400);
  const hash = await hashToken(k);
  const t = await db.prepare(`SELECT token_hash, cobranca_id, operador, usado_em, (expira_em <= datetime('now')) AS expirado
                              FROM tap_token WHERE token_hash = ?`).bind(hash).first();
  if (!t) return erro('Link inválido.', 400);
  if (t.usado_em) return json({ erro: 'Este link já foi usado.', situacao: 'usado' }, 410);
  if (t.expirado) return json({ erro: 'Este link venceu. Cobre de novo no celular.', situacao: 'expirado' }, 410);
  const p = limparParams(corpo?.params);
  if (p.order_id !== t.cobranca_id) return erro('Este pagamento não é desta venda.', 400);

  const usar = db.prepare("UPDATE tap_token SET usado_em = datetime('now') WHERE token_hash = ? AND usado_em IS NULL").bind(hash);
  const ja = await db.prepare('SELECT cobranca_id, situacao FROM tap_pagamento WHERE nsu = ?').bind(p.nsu ?? '').first();
  if (ja) {
    if (ja.cobranca_id !== t.cobranca_id) return erro('Esse pagamento já está ligado a outra venda.', 409);
    await usar.run();
    return json({ ok: true, situacao: ja.situacao === 'revisar' ? 'revisar' : 'ja_registrado', mensagem: ja.situacao === 'revisar' ? 'Valor diferente, confira no app InfinitePay' : 'Pagamento já registrado.' });
  }
  const c = await db.prepare('SELECT id, pedido_id, valor, status FROM cobranca WHERE id = ?').bind(t.cobranca_id).first();
  const falhou = !!(p.error || p.erro) || FALHA.test(String(p.status ?? p.result ?? ''));
  const tem = !!(p.nsu && p.aut);
  if (!tem || falhou) {   // não concluído: a cobrança segue pendente
    await usar.run();
    return json({ ok: true, situacao: 'nao_concluido', mensagem: 'Pagamento não concluído' });
  }
  const v = valorDoRetorno(p.amount);
  const divergente = v.presente && (v.valor == null || Math.abs(v.valor - c.valor) > 0.005);
  const situacao = c.status !== 'pendente' || divergente ? 'revisar' : 'confirmado';
  const base = [
    db.prepare(`INSERT INTO tap_pagamento (nsu, cobranca_id, aut, bandeira, valor_informado, situacao, operador, dados) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(p.nsu, t.cobranca_id, p.aut, p.brand ?? p.bandeira ?? null, v.valor, situacao, t.operador, JSON.stringify(p)),
    usar,
  ];
  if (situacao === 'confirmado') {
    base.push(db.prepare("UPDATE cobranca SET status = 'paga', paga_em = datetime('now'), operador = 'InfiniteTap' WHERE id = ? AND status = 'pendente'").bind(t.cobranca_id));
  }
  await db.batch(base);
  if (situacao === 'revisar') {
    const motivo = c.status !== 'pendente' ? 'Essa venda já foi fechada ou cancelada. Confira no app InfinitePay.' : 'Valor diferente, confira no app InfinitePay';
    return json({ ok: true, situacao, mensagem: motivo, valor: c.valor, valor_informado: v.valor });
  }
  const comanda = await conferirQuitacao(db, c.pedido_id, t.operador);
  return json({ ok: true, situacao, mensagem: 'Pagamento aprovado', valor: c.valor, aut: p.aut, nsu: p.nsu, comanda });
}

/** GET /api/pagamentos/infinitetap/conferencia?dia=AAAA-MM-DD — só o Dono. */
export async function conferenciaTap(db, url) {
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('dia') ?? '') ? url.searchParams.get('dia') : diaDoTurno();
  const { results } = await db.prepare(
    `SELECT t.nsu, t.aut, t.bandeira, t.valor_informado, t.situacao, t.operador, t.criado_em, c.valor, c.forma, c.status AS status_cobranca, p.numero, p.mesa
     FROM tap_pagamento t JOIN cobranca c ON c.id = t.cobranca_id JOIN pedido p ON p.id = c.pedido_id
     WHERE p.dia = ? ORDER BY t.criado_em DESC, t.nsu LIMIT 500`).bind(dia).all();
  const confirmados = results.filter((r) => r.situacao === 'confirmado');
  return json({ dia, total: r2(confirmados.reduce((s, r) => s + r.valor, 0)), quantidade: confirmados.length, revisar: results.filter((r) => r.situacao === 'revisar').length, pagamentos: results });
}
