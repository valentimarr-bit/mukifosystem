// Worker principal do Mukifo.
// Arquivos estáticos (public/) são servidos antes de chegar aqui; este código responde às rotas /api/*.
import { sincronizar, canaisLigados } from './canais.js';
import { processarFila, configurado as whatsConfigurado } from './whatsapp.js';
import { expirarPendentes } from './cliente.js';
import { fecharVencidas } from './cancelamento.js';
import { diaDoTurno } from './venda.js';
import { json, rotearApi } from './api.js';
import { prepararBanco } from './banco/preparar.js';
import { identificarAtor, deveRegistrar, registrar } from './auditoria.js';
import { portaria } from './portaria.js';

const VERSAO = '0.2.0';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/saude') {
      let banco = 'ainda não configurado (fase 2)';
      if (env.DB) {
        try {
          await prepararBanco(env.DB);
          const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM insumo').first();
          banco = `conectado (${r.n} insumos)`;
        } catch {
          banco = 'conectado, mas não consegui montar as tabelas (veja os logs)';
        }
      }
      return json({ ok: true, sistema: 'Mukifo', versao: VERSAO, banco, hora: new Date().toISOString() });
    }

    if (url.pathname.startsWith('/api/')) {
      try {
        if (env.DB) await prepararBanco(env.DB); // primeiro acesso monta as tabelas e carrega a planilha
        // auditoria: quem agiu e o que enviou são lidos ANTES (o logout apaga a sessão; o corpo só pode ser lido uma vez)
        const auditar = env.DB && deveRegistrar(request, url);
        let ator = null, corpo = null;
        if (auditar) {
          try { corpo = await request.clone().json(); } catch { /* sem corpo */ }
          ator = await identificarAtor(request, env, corpo);
        }
        const resp = (await rotearApi(request, env, url, ctx)) ?? json({ erro: 'Rota não encontrada' }, 404);
        if (auditar && resp.ok && /^\/api\/(auth\/(entrar|primeiro-acesso|redefinir|google)|conta\/(cadastro|entrar|google|redefinir))$/.test(url.pathname)) {
          try {   // no login o ator só é conhecido na resposta: quem entrou conta como ele mesmo
            const r = await resp.clone().json();
            if (r.usuario) ator = { tipo: 'equipe', nome: r.usuario.nome, papel: r.usuario.papel };
            else if (r.cliente) ator = { tipo: 'cliente', nome: r.cliente.nome, papel: null };
          } catch { /* mantém o ator anterior */ }
        }
        if (auditar) {
          const tarefa = registrar(env, { ator, request, url, status: resp.status, corpo });
          if (ctx?.waitUntil) ctx.waitUntil(tarefa); else await tarefa;
        }
        return resp;
      } catch (e) {
        console.error(e);
        return json({ erro: 'Erro interno. Tente de novo; se continuar, avise o responsável.' }, 500);
      }
    }

    // Páginas de gestão: só para quem tem login (e o módulo). O resto segue para os arquivos estáticos.
    if (env.DB) { try { await prepararBanco(env.DB); } catch (e) { console.error('preparar banco (portaria):', e.message); } }   // se falhar, a portaria nega
    const porta = env.DB ? await portaria(request, env, url) : null;
    if (porta) return porta;

    return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Não encontrado', { status: 404 });
  },
  /** Todo minuto: busca pedidos novos do iFood/99Food e manda alguns convites de WhatsApp da fila. */
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    ctx.waitUntil((async () => {
      try { await prepararBanco(env.DB); } catch (e) { console.error('preparar banco (cron):', e.message); }
      // Uma leitura diz se há canal ou fila de WhatsApp ligados. Desligados (o caso normal), o cron só expira os pedidos.
      const [, lidas] = await Promise.all([
        expirarPendentes(env.DB).catch((e) => console.error('expirar pedidos:', e.message)),
        env.DB.prepare("SELECT chave, valor FROM configuracao WHERE chave LIKE 'canal_%' OR chave = 'whats_ativo'").all().catch(() => ({ results: [] }))]);
      const cfg = Object.fromEntries(lidas.results.map((r) => [r.chave, r.valor]));
      if (canaisLigados(cfg, env)) { try { await sincronizar(env.DB, env); } catch (e) { console.error('sincronizar canais:', e.message); } }
      // Uma vez por hora: fecha comandas esquecidas de turnos que já acabaram (só as sem pagamento e sem baixa).
      if (new Date().getUTCMinutes() === 7) { try { await fecharVencidas(env.DB, diaDoTurno()); } catch (e) { console.error('fechar comandas vencidas:', e.message); } }
      if (cfg.whats_ativo === 'sim' && whatsConfigurado(env)) { try { await processarFila(env.DB, env); } catch (e) { console.error('fila whatsapp:', e.message); } }
    })());
  },
};
