# Retomar em outra conversa (29/11/2026)

Cole isto no início da nova conversa: **"Leia `docs/retomar-conversa.md` e `docs/continuar.md` e continue."**

## Situação
- Repo `valentimarr-bit/mukifosystem`; site https://mukifosystem.camarim.workers.dev.
- Branch `seguranca` = **PR #9, ainda sem merge**. Nada da última semana está no ar até o merge (o dono precisa tocar em Merge ou dizer "pode fazer o merge").
- O PR traz: logins dono/gerente/atendente, página de gestão atrás de login, troca de senha obrigatória, limite de tentativas, vários pedidos no app do cliente, botão voltar, cancelamento com histórico, senha esquecida por WhatsApp/e-mail, velocidade e QR rápido.
- `docs/roteiro.md` foi atualizado hoje (fases 13–15 novas, ideias no fim). Falta rodar `npm run manual` e `npm test`, e fazer commit/push na `seguranca`.

## Depois do merge (passos do dono)
1. Abrir o site e entrar como Dono. Sem e-mail cadastrado não há recuperação pelo site: use o e-mail do Dono ("Esqueci a senha") ou a chave técnica de emergência.
2. Conta → "Criar logins iniciais" (Gerente e Atendente com 123456; cada um troca no 1º acesso).
3. Depois de criar o Dono, pode apagar `CODIGO_PRIMEIRO_ACESSO` na Cloudflare.
4. Configurar `IZAPIA_API_KEY`/`IZAPIA_SID` e/ou `RESEND_API_KEY`/`EMAIL_REMETENTE`. Deixar `LOGIN_DEMO` sem valor.
5. Conferir em Cloudflare → D1 → mukifo → Location; medir o tempo real do QR e olhar o cabeçalho `cf-placement`.

## Regras do projeto (resumo do CLAUDE.md)
- Tudo em português do Brasil; telas simples, botões grandes.
- Trabalhar em branch + PR; `main` publica sozinha.
- A cada mudança no sistema: `docs/manual.md`, linha nova no topo de `docs/alteracoes.md`, `npm run manual`. Nova migração → `npm run sql:embutir`.
- No fim da sessão: atualizar `docs/andamento.md` e `docs/decisoes.md`.
- `npm test` precisa passar (181 testes na última contagem).

## Detalhes técnicos que importam
- Dono = `papel='superadmin'`; atendente = `papel='gerente'` + `cargo='atendente'`.
- API usa só Bearer token; cookie `mk_equipe` serve só para o portão das páginas (`src/portaria.js`).
- `wrangler.jsonc`: `run_worker_first` começa com `"/api/*"`; placement smart.
- Cancelamento: `src/cancelamento.js`, tabela `cancelamento`, módulo `cancelar`.
- QR de retirada: `MKF1.<pedidoId>.<chave>.<remessa>`.

## Pendências e ideias (ver roteiro)
- Pedir ao dono: contagem de estoque, Pix/banco, proposta Getnet, hortifruti, fotos, piloto.
- Decidir: gerente vê telefone completo ou mascarado (hoje completo).
- Possíveis próximos trabalhos: app Android da DX8000; modo offline; Pix automático; CMV real; previsão do tempo nas compras; carrinho no Zaffari; pedido a fornecedor por WhatsApp.
- Itens de velocidade restantes em `public/cliente.html`: tirar `fotos.js` do `<head>`, polling encadeado com trava, links sem `.html`.
- Corrigir no documento de comparação com bares (Claude Docs, slug 876f4c3a-ed98-435a-84d9-841f710634c5): divisão de conta e fechamento de caixa **já existem**.
