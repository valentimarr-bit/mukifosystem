# Alterações do sistema

Uma linha por alteração, mais recente em cima. Toda mudança entra aqui **e** no `docs/manual.md`; depois rode `npm run manual`.
Formato: `- AAAA-MM-DD — o que mudou (onde ver no sistema)`.

- 2026-11-30 — **Quem vê o quê**: o painel de permissões virou uma tabela (linhas = módulos, colunas = logins ativos, caixinhas que salvam na hora, menu da pessoa com Marcar tudo / Desmarcar tudo / Voltar ao padrão do cargo, linha Resumo); a coluna Sistema (todos) substituiu o card "Módulos do sistema" (aba Conta, só o Dono)
- 2026-11-29 — Esqueci a senha pelo e-mail para toda a equipe (botão na tela Entrar; código de 6 números, 10 minutos; cada login tem e-mail em Conta; Dono liga o Gmail do bar em Conta → E-mail do sistema, com Brevo e Resend de reserva)
- 2026-11-29 — **Promoção do Kit dos Guri (whisky)**: a cópia "KIT DOS GURI (WHISKY) PROMO" virou promoção pausada do KIT DOS GURI (WHISKY), como as outras 5 (Produtos → Editar → Promoção → Ativar).
- 2026-11-29 — **Fotos em 4:3 com ajuste de enquadramento (migração 0039)**: toda foto sai no formato 4:3 do cardápio; ao escolher ou tirar foto abre **Ajustar foto** (arrastar, pinça, roda do mouse, barra Tamanho de cabe inteira a 4×, Girar, Centralizar, prévia do app); a original fica guardada e **Ajustar enquadramento** reabre no recorte salvo. **Enviar várias fotos** entra centralizada, sem editor (`/gestao.html`, Fotos e Produtos → Editar, `/compras/`, `/cliente.html`; API `/api/fotos/:tipo/:id/original`).
- 2026-11-29 — **Promoções convertidas (migração 0038)**: os 6 produtos PROMO (Mukifo, Jagerbomb, Kurtz n' Coke, Kit dos Guri, Litrão Brahma e Litrão Original) viraram promoção pausada do produto normal, com o preço do PROMO, e saíram do cardápio (ficaram arquivados, histórico preservado). Para ligar: abra o produto → 🏷️ Promoção → marque dias e horário → Ativar (`/gestao.html`).
- 2026-11-29 — **Venda desligada para o app do cliente e combo com item arquivado**: com o módulo Venda desligado pelo Dono, o app do cliente mostra o aviso "Pedidos desligados" e não aceita pedido novo nem recarga (quem já pagou segue normal); combo com item arquivado some do cardápio e não pode ser vendido (balcão e app) (`/cliente.html`, Conta → Módulos do sistema, Combos).
- 2026-11-29 — **Promoções agendadas**: no editar do produto, seção 🏷️ Promoção (preço promocional, dias da semana, horário de/até que pode passar da meia-noite, datas opcionais, Pausar/Ativar/Apagar) e "Só aparece em" para produto que é promoção; cardápio e venda usam o preço da hora (America/Sao_Paulo), o cardápio do cliente mostra o preço antigo riscado, a lista de produtos mostra 🏷️ Promoção agora (`/gestao.html`, `/cliente.html`, migração 0037, API `/api/produtos/:id/promocoes`, `/api/produtos/:id/agenda`, `/api/promocoes/:id`).
- 2026-11-29 — **Módulos do sistema ligados e desligados pelo Dono**: na aba Conta, card "Módulos do sistema" (só o Dono) com um interruptor por módulo; desligado some para todo mundo (inclusive o Dono): do menu, das abas e permissões, e a API recusa com "Este módulo está desligado pelo dono." (`/api/modulos`).
- 2026-11-29 — **Excluir produto vira arquivar**: no editar do produto, botão vermelho "Excluir produto". Se nunca foi vendido, é apagado de vez; se já foi vendido, vai para **Arquivados** (some do cardápio, venda, lista de compras e canais, mas continua no histórico e no CMV). Em Produtos e lucro, "Ver arquivados" lista os arquivados com botão **Restaurar**. A foto do produto aparece dentro do editar, com "Trocar foto" e "Tirar foto" (Produtos e lucro → Editar).
- 2026-11-29 — **App do cliente abre mais rápido e gasta menos celular**: a tela de pedidos só pede os dados do servidor de novo depois que a resposta anterior chegou, e as fotos não travam a abertura da tela; os atalhos 🏆 e 🎱 do topo abrem as páginas direto (`/cliente.html`).
- 2026-11-26 — **Leitura do QR mais rápida**: a câmera fica aberta entre um cliente e outro (pausa enquanto o resultado está na tela), lê várias vezes por segundo, o leitor do iPhone já vem carregado, e pedido de 1 item sai numa ida só ao servidor (`/venda.html`, aba Retirada).
- 2026-11-26 — **Sistema mais rápido**: servidor perto do banco de dados, acompanhamento do pedido e Produção com bem menos consultas, cardápio em paralelo, Produção sem redesenhar à toa (`/cliente.html`, `/producao.html`).
- 2026-11-26 — **Segurança e acessos**: gestão só com login (`/entrar.html`), cargos Dono/Gerente/Atendente, tela inicial por cargo (`/inicio.html`), senha provisória obrigatória de trocar, bloqueio após 5 erros, recuperação do dono pelo código; demonstração desligada.
- 2026-11-26 — **Cancelar pedido com histórico**: gerentes cancelam pela Produção com motivo, devolução (saldo ou balcão) e estoque; tudo fica em "📜 Cancelados" (`/producao.html`, migração 0034, permissão "Cancelar pedidos").
- 2026-11-26 — **Voltar do celular no app do cliente**: volta para onde estava (setor, carrinho, pedido) em vez de sair do app (`/cliente.html`).
- 2026-11-26 — **Vários pedidos ao mesmo tempo no app do cliente**: o cardápio não trava com um pedido aberto; botão 🧾 no topo alterna entre os QRs e o cardápio (`/cliente.html`).
- 2026-11-26 — **Esqueci a senha pelo WhatsApp**: o código de 6 dígitos agora também vai pelo WhatsApp do bar (izapia), além do e-mail (`/cliente.html`).
- 2026-11-26 — **Correção**: no "Entrar" do app do cliente, o campo "Celular ou e-mail" abria só o teclado de números; agora abre o teclado com letras e @ (`/cliente.html`).
- 2026-11-26 — **Zerar testes também zera os pontos dos clientes** (aba Conta).
- 2026-11-26 — **Sem níveis no app do cliente**: saiu o cartão "suba de nível", o nível no botão da conta e a tela de níveis (`/cliente.html`).
- 2026-11-26 — **Zerar testes**: botão na aba Conta (só superadmin) que apaga pedidos, cobranças, carteira e caixa de teste, mantendo cadastros e histórico.
- 2026-11-25 — **Login de demonstração**: botão "Só quero ver" na entrada, com todas as telas liberadas; vem ligado e desliga com `LOGIN_DEMO=nao` na Cloudflare (tela de login).
- 2026-11-25 — **Placar online da sinuca** (Hall da Fama): jogos, vitórias, aproveitamento e sequência por período, com modo TV (`/placar.html`, `/placar.html?tv=1`).
- 2026-11-25 — **Ranking de toda a sinuca**: jogos da mesa, confirmados pelo adversário ou pelo balcão, entram no mesmo score dos campeonatos (`/sinuca.html`, `/mesas.html`).
- 2026-11-25 — **Título especial por jogador** (ex.: "Pinky e Cérebro" 🐭🧠) no lugar do nível, pelo botão 🏅 na lista de inscritos (`/torneio.html`).
- 2026-11-25 — **Fotos**: corte quadrado do centro e envio de várias fotos de uma vez, pelo nome do arquivo (Gestão → Fotos).
- 2026-11-24 — **LGPD no WhatsApp**: só recebe convite quem aceitou (caixa opcional no cadastro e opção em Minha conta), com registro de aceite e revogação.
- 2026-11-24 — **Campeonato**: convite por WhatsApp automático pela izapia (fila, ritmo, teto por dia e recusa) na mesa do campeonato (`/torneio.html`).
- 2026-11-24 — **iFood e 99Food**: pedidos das plataformas entram na Produção, baixam estoque e a plataforma é avisada do andamento (`/canais.html`).
- 2026-11-24 — **Manual do sistema**: botão "📖 Manual" na gestão abre `/manual.html`, gerado de `docs/manual.md` e deste arquivo.
- 2026-11-24 — **Monitor de Pix**: aprova Pix que cai direto na chave, por aviso do celular ou da API do banco (`/pix.html`).
- 2026-11-24 — **Notas fiscais (NFC-e)**: emissão pronta para ligar, desligada por padrão (`/fiscal.html`).
- 2026-11-24 — **Nota fiscal nas contas a pagar**: chave, número, CNPJ, anexo e consulta na Receita (Financeiro → Contas a pagar).
- 2026-11-24 — **Fila da sinuca**: entrada com cadastro e localização, chamada, aviso de término e conduta (`/sinuca.html`, `/mesas.html`).
- 2026-11-24 — **Lista de compras "Pelo estoque"**: novo botão em Recomendado.
- 2026-11-24 — **Gateways de pagamento** plugáveis (Mercado Pago, Woovi) e tabela comparativa com Getnet (`/pagamentos.html`).
- 2026-11-24 — **Campeonato de sinuca**: modalidades, inscrição por Pix, chave, placar ao vivo e ranking (`/campeonato.html`, `/torneio.html`).
- 2026-11-24 — **App do cliente**: a primeira tela passou a ser o login.
- 2026-11-25 — **Campeonato justo**: score por jogador (estilo Elo) e níveis, chave por nível ou cabeças de chave, divisão em séries e repescagem por recompra (balcão ou saldo), configuráveis por modalidade.
- 2026-11-24 — **Chave do campeonato nova**: árvore com linhas ligando os jogos, caminho do vencedor destacado, campeão no fim, abas por fase, zoom, "Ao vivo agora" e seguir um jogador; atualiza sem piscar nem perder a posição. Na mesa da equipe, bloco "Agora" e painel grande de placar ao tocar num jogo.
- 2026-11-24 — **Correção**: os botões − e + do placar na mesa do campeonato davam "Rota não encontrada" (o número da partida ia codificado). Também protegido o botão de entrega dos pedidos de iFood/99Food.
