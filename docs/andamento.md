# Andamento

## 2026-12-15 — Ficha técnica no menu e "Recomendação"
- Feito: item 📋 Ficha técnica no ☰ Menu (Estoque e compras), via #fichas → aba Produtos; "Recomendado" renomeado para "Recomendação" nos rótulos (chave interna do módulo continua `recomendado`). Menu: Telão → Painel de senhas (TV), iFood e 99 → Plataformas de delivery, Posição do estoque → Estoque. O dono pediu para manter BALCÃO e KDS como estão.

## 2026-12-15 — Ingredientes e insumos + ☰ Menu único (branch `ingredientes-e-menu`)
- Feito: cadastro de ingredientes (`src/ingredientes.js`, `public/ingredientes.js`, migração 0061: `controla_estoque`, `controla_cmv`; "Beneficiado" reaproveita `producao_propria`). Controla estoque desligado tira o item de `/api/estoque`, da lista de compras e dos alertas; controla CMV desligado tira o custo da ficha em `src/desempenho.js`. ☰ Menu refeito (`public/menu.js`): busca, colunas por categoria, ★ Favoritos e 🕘 Histórico (localStorage `mkFavoritos`, `mkHistorico`). A Gestão não tem mais barra de grupos/abas, só título.
- Próximo: reforma dos botões tela por tela, começando por Estoque, Cardápio e Relatórios (regras: 1 botão principal por tela; editar/excluir na linha; filtros numa linha; ação rara no ⋮; sem ação repetida). Depois PDV (Balcão, Salão, KDS).
- Em aberto: conferir o visual do painel do menu no celular e no PC (não foi aberto no navegador); `docs/decisoes.md` ainda sem a decisão do menu único.

## 2026-12-07 — Sinuquinha, o joguinho do caixa (branch `sinuquinha-do-caixa`)
- Feito: `public/sinuquinha.html` (jogo inteiro num arquivo, sem API nem banco; placar e ajustes no `localStorage` do aparelho: `sinuca-rec`, `sinuca-placar`, `sinuca-look`, `sinuca-fis`, `sinuca-maluca`). Entrada no `menu.js` (🎱 Jogos → 🎮 Sinuquinha, `modulos: []`, todos veem). Física com deslize → rolamento, giro (seguida/puxada/lateral), 7 formatos de mesa, 2 jogadores, Mesa maluca. A página recalcula o tamanho da mesa quando a barra ☰ Menu entra em cima. Manual e alterações atualizados.
- Próximo (ideia do dono, não feito): ligar o jogo à gamificação dos gestores (XP, chefão da semana) e liberar o jogo só quando não houver pedido na fila.

## 2026-12-07 — sugestões inteligentes e botão Implementar (branch `sugestoes-inteligentes`)
- Feito: `src/dominio/sugestoes.js` (motor puro: elasticidade por regressão log-log com encolhimento para a referência da categoria, `simular`/`melhorDesconto` com ponto de empate e faixa pessimista/otimista, janelas happy hour/dia fraco/clima, reajuste, combo pela cesta, `avaliarPromocoes`, estoque parado); `src/sugestoes.js` (consultas, `POST /api/inicio/sugestoes/aplicar` e `/desfazer`; o servidor recalcula a sugestão pelo id, a tela não manda preço); `migrations/0060` (`sugestao_aplicada`: desfazer e lucro previsto); `public/inicio.html` (selos de ganho/confiança, botão, Ui.confirmar, Desfazer). Se o motor falhar, o Início volta para `sugerirPromocoes` antigo. Teste: `test/sugestoes.test.js`.
- Próximo: medir também os reajustes de preço aplicados (hoje só as promoções são avaliadas); mostrar um histórico "previsto × real" das sugestões aplicadas.

## 2026-12-06 — conferência das telas: menu em cima à esquerda (branch `menu-canto`)
- Feito: conferidas as 28 telas a 390 px (barra presente, ☰ Menu em x=12/y=8, sem rolagem lateral, sem flutuante). `menu.js` prende a barra no topo quando o `body` é flex/grid (tap, confirmar-email) e remove `#mkFab`/`#mkBtnVisual` deixados por script antigo em cache. `_headers`: `menu.js`, `tema.js`, `entrar.js`, `ui.js` com `no-cache`.

## 2026-12-06 — Relatórios e atrasos no preparo (branch `relatorios`)
- Feito: `migrations/0059` (`pedido.preparo_por`, `item_pedido.pronto_por`, gravados no KDS por `anotarQuem` em `src/producao.js`); `src/dominio/atrasos.js` + `src/relatorios.js` (`GET /api/relatorios/gerencial`, só quem tem Desempenho ou Financeiro); `public/relatorios.html` (abas Vendas, Vendas por produto, Gerencial; Vendas e Produtos usam `/api/desempenho`); menu com grupo 📑 Relatórios e ⚙️ Configurações. Teste: `test/relatorios.test.js`.
- Em aberto: o dono vai dizer os grupos e subgrupos do menu (lista enviada na conversa). "Quem fez" depende de cada pessoa entrar com o próprio login no KDS.

## 2026-12-06 — KDS: receita só depois de Começar a preparar (branch `kds-receita`)
- Feito: `public/producao.html` não mostra receita (nem botão por item) na coluna RECEBIDO; `cartao0` ganhou o parâmetro `recuado` (separado de `comReceita`). Teste em `test/producao_leitura.test.js`.

## 2026-12-06 — percentuais automáticos e barra do menu (branch `menu-e-percentuais`)
- Feito: `calendario.percentuais` (feriado, véspera, jogo, grenal; −100 a +200, passo 25; padrão 25/25/25/50); `ajustesAutomaticos` somado aos ajustes manuais em `carregarFatores` (recomendado, lista e alertas); avisos mostram o %. `atividades.html` e `impressao.html` chamam `Menu.barra()`; teste confere a barra nas telas da equipe. A pedido do dono, saíram todos os botões flutuantes: `menu.js` não tem mais `flutuante()` (a barra de cima liga sozinha em toda tela com login) e `tema.js` não cria mais o 🎨 (virou “🎨 Visual” no rodapé do menu).
- Próximo: o dono conferir os percentuais com a realidade do bar.

## 2026-12-06 — feriados que contam e jogos da dupla Gre-Nal (branch `feriados-jogos`)
- Feito: `migrations/0058` (tabela `jogo_time` + `configuracao.calendario`); `src/dominio/calendario.js` (marcas do dia: feriado, véspera, jogo; avisos de compra; validação); rotas `GET/PUT /api/previsao/calendario`, `POST/DELETE /api/previsao/jogos`, `GET /api/previsao/avisos`; Início com marcas no comparativo e no clima; aviso na lista de compras (Gestão e `/compras/`). Teste: `test/feriados_jogos.test.js`.
- Decisão: os jogos são **cadastrados pelo gestor** (sem serviço pago de tabela de futebol). Feriado é guardado pelo nome (a data muda a cada ano).
- Próximo: usar a véspera e o jogo também no cálculo do recomendado (hoje o gestor ainda anota o +25% à mão); pensar em outros times/esportes só se o dono pedir.
## 2026-12-06 — mapa 2D do salão (branch `salao-mapa`)
- Feito: `migrations/0057` (`mesa_salao.pos_x/pos_y` + `configuracao.salao_grade`); `validarMapa`/`lerGrade` em `src/dominio/salao.js`; `PUT /api/salao/mapa` (só gerente); `GET /api/salao/mesas` devolve `grade` e `x/y`; tela Salão com Mapa/Lista e modo "Arrumar o mapa" (toca a mesa, toca a casa). Teste: `test/salao_mapa.test.js`.
- Próximo: o dono desenhar o salão de verdade; talvez marcar balcão, porta e paredes no mapa.
- Em aberto: jogos do Inter e do Grêmio na previsão de compra e no comparativo de dias (pedido do dono; falta escolher de onde vem a tabela de jogos).

## 2026-12-06 — ☰ Menu em todas as telas (branch `menu-em-todas`)
- Feito: a pedido do dono, o botão flutuante vale para 100% das telas (saiu a lista `STAFF` de `public/menu.js`; todas as páginas carregam `entrar.js` + `menu.js`). Continua aparecendo só com login da equipe. Substitui a decisão antiga de deixar o Torneio sem o botão. Teste novo em `test/ux_telas.test.js`.
- Em aberto: conferir no Telão (TV) e no Placar se o botão atrapalha; dá para arrastar para um canto.
## 2026-12-06 — prioridade Alta/Média/Baixa e produtos em ordem alfabética (branch `prioridade-alfabetica`)
- Feito: em Tarefas e produções › Nova atividade, a prioridade mostra Alta (1), Média (5) e Baixa (9); o servidor continua guardando 1 a 9 (valores antigos caem no nível mais próximo). A lista "Item produzido" é ordenada sem contar acento. Sem migração. 405 testes passando.
- Próximo: o dono definir níveis e regra de promoção do medidor de mesquinhez (`docs/medidor-mesquinhez.md`); só depois dá para codar.
- Em aberto: a lista de pratos da "Comida da equipe" ainda não está ordenada.

## 2026-12-06 — frases do dia + roda, promoções com dados reais, aba Sistema (branch `frases-do-dia`)
- Feito: `public/frases.js` (365 frases + roda de cordas), `src/promocoes.js` (sugestões e comentário de faturamento), `src/inicio.js` (`insight` com faturamento e `promocoes`), `src/versao.js` + `GET /api/sistema/info`, aba **Sistema** na Gestão (`public/sistema.js`). Sem migração. Testes: `test/frases_promocoes.test.js`. Corrigidos: happy hour na madrugada; Perdas por dia do turno.
- Próximo: o dono revisar as frases e os limites (45%, 28°); "salve do dia" entre colegas e ranking da roda (precisam de migração); push/WhatsApp para alertas.
- Em aberto: roda é por aparelho (trocar de celular zera).

## 2026-12-05 — aviso de falta de estoque + perdas e CMV (branch `alertas-perdas`)
- Feito: `src/alertas_estoque.js` (`GET /api/estoque/alertas`: acabou / vai faltar antes da próxima compra / alerta, com quanto comprar), faixa no Início e na aba Estoque com botão "Gerar lista pelo estoque"; `src/perdas.js` (`POST /api/perdas`, `GET /api/perdas`), aba **Perdas** na Gestão (`public/perdas.js`): registrar perda por motivo, teórico × real por item, CMV e produtos caros. Sem migração. Teste: `test/alertas_perdas.test.js`.
- Próximo: o dono confirmar a referência de CMV (35%) e se quer aviso também por push/WhatsApp; testar no celular do bar.
- Em aberto: o aviso hoje só aparece nas telas (não avisa sozinho com a tela fechada); perda em item de produção própria (xarope) baixa só o próprio item.

## 2026-12-05 — correção do torneio.html
- Feito: a Mesa do campeonato estava em branco em produção (meu erro no commit da vitória do campeonato: faltou `</style>`). Corrigido, com teste que varre todas as telas.

## 2026-12-05 — UX/UI em todas as telas
- Feito: `ui.css`/`ui.js` em todas as telas da equipe e do cliente; 18 `confirm()` trocados pelo quadro do sistema (`Ui.perguntar`); avisos fixos embaixo passaram para o topo; botões de 40 px subiram para 44 px; testes em `test/ux_telas.test.js` conferem tudo (inclusive que o JavaScript de cada tela continua válido). 383 testes passando.
- Próximo: testar no celular do bar; auditar a tela de Gestão por dentro (1270 linhas, ainda com muito estilo repetido).
- Em aberto: o `prompt()` do título especial no torneio continua do navegador (precisa de campo de texto no quadro).

## 2026-12-04 — UX das telas e menu flutuante
- Feito: as 3 etapas de `docs/plano-ux.md` (KDS, BALCÃO, Salão), `public/ui.css` e `public/ui.js`, menu flutuante “☰ Menu” por categoria em todas as telas da equipe, criar/tirar mesa só gerente (servidor e tela). 378 testes passando.
- Próximo: testar no celular do bar (cronometrar as 3 tarefas do plano); ajustar limites; ver o menu do Saipos de verdade (não consegui abrir na tela do dono).
- Em aberto: o menu ainda não aparece nas telas do cliente (de propósito).

## 2026-12-05 — pendências do documento
- Feito: promoção no BALCÃO, imprimir tarefas de amanhã ao fechar o caixa, meta do dia/medalhas, clima no endereço do bar (Open-Meteo; Windy não serve: só previsão e paga).
- Em aberto: item 6 (tipos de máquina) e item 7 (“otimizar”) — dependem de resposta; PRs antigos #26, #28–#31, #33, #35, #42 com conflito; Pix automático depende de gateway e segredos.

## 2026-12-05 — campeonato avança e chama + início
- Feito: vitória + chave + próximos jogos + 📣 Chamar (push) no campeonato (migração 0056); boas-vindas motivacional e tabela das últimas semanas no início.
- Próximo: testar em aparelho real (push exige VAPID); itens abertos em `docs/perguntas-upgrade.md`.

Atualize no fim de cada sessão. Mais recente em cima.

## 2026-12-05 — Salão completo (branch `salao-completo`)
**Feito:** `migrations/0055` (`pedido.garcom`); `src/dominio/salao.js` (`dividirConta` em centavos); rotas `transferir`, `juntar` (apaga a comanda de origem depois de mover os itens; recusa se já tem cobrança), `garcom`, `garcons` e `conta` (para imprimir/dividir); quadro de ações na `salao.html`; `venda.html?comanda=ID&valor=X` preenche a parte de quem vai pagar.

## 2026-12-05 — módulo Salão (branch `salao-mesas`, empilhada em `embalagem-cmv`)
**Feito:** `migrations/0054` `mesa_salao`; `src/salao.js` (`/api/salao/mesas`, `/abrir`, DELETE só de mesa livre); módulo `salao` em `modulos.js` (padrão Gestor e Caixa); `public/salao.html`; `venda.html?comanda=ID` abre a conta da mesa. A conta da mesa é comanda do BALCÃO com `mesa` = nome (nada de venda duplicado).
**Em aberto:** dividir por item (hoje é divisão igual), taxa de serviço, reservas.

## 2026-12-05 — embalagem por canal no CMV (branch `embalagem-cmv`, parte da branch `upgrade-mukifo`)
**Feito:** `migrations/0053` (`ficha_tecnica.canal`: todos | salao | delivery); `darBaixa` filtra pelo canal do pedido (tem linha em `pedido_externo` = delivery); `cmv()` e o CMV do Desempenho aceitam canal; bloco "Embalagem" no cadastro do produto; `cmv_delivery` em `/api/produtos`.
**Decisão:** previsão de compras e estoque partem do salão (a embalagem do delivery fica de fora até haver volume de delivery). Importação por planilha de fichas continua gravando canal `todos`.
**Em aberto:** cardápio do app/BALCÃO não distingue "pra viagem": app do cliente conta como salão.

## 2026-12-05 — upgrade do MUKIFO UPGRADE.docx (branch `upgrade-mukifo`)
**Feito**
- Renomes: BALCÃO, KDS, Tarefas e produções, Impressora (menu e títulos); item de menu "Entregar pedido do app" removido (aba Retirada do BALCÃO).
- Cargos: `NOME_CARGO` = Superadmin / Gestor / Caixa (`atendente`) / Operacional (novo, módulos `producao` + `atividades`). Ids internos não mudaram.
- `migrations/0050`: `atividade.opcional`, `atividade.foto_modo`, `atividade_feita.foto_b64`. Rota `GET /api/atividades/:id/foto?dia=`. Tela com foto (reduzida a 800 px no celular), "Ver outro dia" e imprimir amanhã.
- `migrations/0051` `categoria_setor` + `/api/impressao/categorias` + caixa "Categorias e impressora" em Produtos.
- `migrations/0052` `previsao_ajuste` + `src/previsao.js` + `src/dominio/previsao.js`; `estoqueMinimo`/`painelEstoque` aceitam `fatores` (um por dia, terça…domingo); caixa "Feriados e dias de chuva" na aba da lista.
- `src/inicio.js` (`/api/inicio/resumo`: clima Open-Meteo no servidor, porque a CSP bloqueia chamada do navegador; últimas 3 semanas só para quem vê números) e saudação/frase em `public/inicio.html`.
- Testes: `test/lote_e.test.js` (6).
**Em aberto (ver relatório de perguntas)**
- Item 6 (tipos de maquininha), item 7 ("otimizar"), gamificação da página inicial, imprimir tarefas de amanhã automaticamente ao fechar o caixa (hoje é um botão), promoção em destaque também no BALCÃO.

## 2026-12-04 — lote D: pedidos e telas (branch `lote-d-pedidos`, em cima do lote C)
**Feito**
- `migrations/0049_pedidos_telas.sql`: `pedido.estimado_min`, `preparo_pessoas`, `produto.setor`, `item_pedido.impresso_em`.
- D1: `public/espera.js` (`fator`, `pelaFila`, origem `fila`); `venda.js` (`filaDoDia`, `gravarEstimativa` na quitação; `esperaDoDia(db, comFila)`); status do app devolve `pronto_previsto`.
- D2: `src/telao.js` (`GET /api/telao`, público, só números) e `public/telao.html`.
- D3: `src/impressao.js` (`/api/impressao*`, `setorDe`), `public/rawbt.js` (cupom ESC/POS 58 mm, comprovante), `public/impressao.html`; setor no produto.
- D4: `por_hora_dia` em `src/desempenho.js`, tabela hora × dia e CSV no Desempenho.
- Testes: `test/lote_d.test.js` (3), `test/telao.test.js`, `test/desempenho_hora_dia.test.js`.
**Em aberto**
- Impressão: confirmar marca/modelo das impressoras e testar uma impressão pelo RawBT antes de usar no bar.

## 2026-12-04 — lote C: cardápio e fichas (branch `lote-c-cardapio`)
**Feito**
- `migrations/0048_cardapio_fichas.sql`: `grupo_opcional`, `opcional`, `produto_grupo`, `item_pedido.pai_id`, `ficha_producao`, `insumo.rendimento`, `produto.interno`, `espera_margem_min`.
- `src/dominio/opcionais.js` (regras), `src/opcionais.js` (`/api/opcionais*`, `carregarGrupos`, `escolha`); `venda.js` (`comandosLinha`, `somarDemanda`, linhas com opcionais por `item_id`); `cliente.js` (pedido com `opcionais`); `producao.js` (filhos dentro do pai; `/api/producao/ajustes`); retirada leva os filhos junto.
- `src/producao_insumo.js` passa a baixar os ingredientes da `ficha_producao`; `registrarCompra` usa ele nos itens de produção própria.
- Comida da equipe: `/api/atividades/comida` (tipo `interno` com custo) e linha no resumo do mês.
- Telas: `public/adicionais.js` (aba nova), janela de escolha em `cliente.html` e `venda.html`, receita de produção em `public/insumo.js`, ajustes no topo da Produção.
- C5 (cardápio com categorias à esquerda): não mexido; a gestão já agrupa por categoria e o celular não tem espaço para duas colunas — conferir com o dono.
- Testes: `test/lote_c.test.js` (7). Listas antigas de migração em 3 testes atualizadas até a 0048.

## 2026-12-04 — lote B: atividades da casa (branch `lote-b-atividades`)
**Feito**
- `migrations/0047_atividades.sql`: `equipe_pessoa`, `atividade`, `atividade_pessoa`, `atividade_feita` (única por atividade e dia).
- `src/dominio/atividades.js` (`horarioDeChegada`, `minutosDoDia`, `valeNoDia`), `src/atividades.js` (rotas `/api/atividades*`, `/api/equipe*`), `src/producao_insumo.js` (entrada da produção e desfazer por lançamento contrário; já lê `ficha_producao` do lote C quando existir).
- Módulo `atividades`; rota liberada também para quem tem `producao` (marcar FEITO), cadastro só com `atividades`.
- Tela `public/atividades.html`; resumo "Amanhã" no Caixa do dia (`public/financeiro.js`).
- Desvio do plano: o cadastro ficou dentro da própria tela de Atividades (aba ⚙️), não numa aba da gestão — tudo num lugar só no celular.
- Testes: `test/atividades.test.js` (5).

## 2026-12-04 — lote A da lista do dono: fornecedor e insumo (branch `lote-a-fornecedor`)
**Feito**
- `migrations/0046_fornecedor_confianca.sql` (no plano era 0045; a 0045 virou o aviso por WhatsApp — **lotes B, C e D passam a 0047, 0048 e 0049**): `confianca` e `entrega_dias` em `fornecedor` e `insumo`; tabela `insumo_fornecedor` preenchida com o principal e com os nomes de `outros_fornecedores` (sem acento/maiúscula); folgas por confiança em `configuracao`.
- `src/dominio/estoque.js`: `FOLGA_CONFIANCA`, `diasExtras`, `estoqueMinimo(..., extras)`; `painelEstoque` aceita `folgaConfianca` e devolve `antecedencia*`. NULL/razoável = igual à planilha (teste intacto).
- `src/dominio/compras.js` (`historicoCompras`), `src/insumos.js` (`/api/insumos/:id`, `/fornecedores`, `/principal`, `/compras`, `/api/estoque/folgas`), `GET /api/fornecedores/:id/insumos`. Banco montado do zero liga os "outros" na hora (`ligarOutros`), porque lá o seed roda depois das migrações.
- Telas: `public/insumo.js` (janela do item), linha do Estoque clicável, ⏰ no Recomendado e no cupom, campos e selo em Fornecedores, "Folga extra por confiança".
- Testes: `test/lote_a.test.js` (6).
**Próximo**
- Lote B (atividades da pré-operação), migração 0047.

## 2026-12-04 — pedir sem cadastro + "Me avisa no WhatsApp" (branch `whats-aviso-pedido`)
**Feito**
- Feedback de uso no bar lotado: cadastro obrigatório espanta cliente. O app do cliente abre no cardápio (sem login na primeira vez) e o celular no pedido é opcional (se digitado, tem que ser válido; o limite de pedidos não pagos segue pelo aparelho/rede).
- `migrations/0045_whats_aviso_pedido.sql`: `pedido.whats_aviso`, tabelas `whats_aviso_codigo` e `contato_whats` (lista de números confirmados; `novidades_em` + texto aceito = consentimento).
- `src/whats_aviso.js`: `POST/GET /api/cliente/pedidos/:id/whats` (chave do pedido, 503 sem `WHATSAPP_NUMERO`, 5 por hora), `confirmarAvisoPedido` (chamado pelo webhook antes do código de conta), `sairDasNovidades` (mensagem "SAIR"), `enviarWhats` (Meta oficial → izapia → nada).
- `src/push.js`: `avisarPedido` também manda WhatsApp nas etapas `pronto` e `item`.
- Tela: cartão no QR do pedido pago (`public/cliente.html`).
- Testes: `test/whats_aviso.test.js` (4).
**Em aberto**
- Ligar em produção: além dos três segredos da confirmação, `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_ID`. Não testado com a Meta real.
- Tela na gestão para ver/exportar `contato_whats` (lista validada) — ainda não existe.

## 2026-12-02 — app da sinuca com Diretor (branch `sinuca-app`)
**Feito**
- `/sinuca-app` (`public/sinuca-app.html`): entra com Google; início com Campeonato, Fila e Ranking; painel do Diretor e "Passar o cargo".
- `public/sinucaapp.js`: modo app (barra própria, links para fora viram Início, troca o login da equipe pela conta do cliente nas telas do Diretor).
- `src/diretor_sinuca.js`: `GET /api/sinuca-app/eu` (o primeiro vira Diretor, `INSERT OR IGNORE`), `GET /api/sinuca-app/pessoas`, `POST /api/sinuca-app/diretor`; `gestorDaSinuca` libera `/api/campeonato/gestao` e `/api/sinuca/gestao` para o Diretor, menos WhatsApp e local do bar.
- Portaria: `/torneio` e `/mesas` abrem sem cookie da equipe só com `?app=sinuca` (a API confere).
- Testes: `test/sinuca_app.test.js` (5). Plano dos lotes A–D segue no PR #33, sem código ainda.
**Em aberto**
- Antes de divulgar: o dono abre `/sinuca-app` primeiro (vira Diretor). A localização do bar para a fila é marcada pela equipe em `/mesas.html`.
- Confirmar no Google Cloud que a origem do site está autorizada no cliente OAuth (o botão Google do app do cliente já usa o mesmo).

## 2026-11-30 — cobrar no celular (InfiniteTap)
**Feito**
- `migrations/0044_infinitetap.sql`: `cobranca.via_celular`; tabelas `tap_token` (só o hash, 15 min, uso único) e `tap_pagamento` (NSU único, aut, valor informado, situação `confirmado`/`revisar`, operador, dados sem o token).
- `src/infinitetap.js`: config (`infinitetap_ativo/handle/doc`), deeplink em centavos, `iniciarTap`, `retornoTap` (valida token, order_id, NSU, valor; idempotente), conferência (`GET /api/pagamentos/infinitetap/conferencia`, só Dono).
- `src/venda.js`: cobrar com `celular: true` (só débito/crédito, sem maquininha); `POST /api/venda/cobrancas/:id/tap/iniciar`; `POST /api/venda/tap/retorno` público (fora do módulo e do login; `ROTAS_SEM_EMAIL`). Maquininhas devolvem `celular`.
- Telas: botão 📱 Cobrar no celular em `public/venda.html` (com "Abrir no celular de novo" nas pendentes); `public/tap.html` (retorno); configuração e conferência em `public/pagamentos.html`.
- Auditoria: rótulos novos; o campo `k` (token) vai mascarado.
- Testes: `test/infinitetap.test.js` (13). Migração 0044 em todas as listas de teste.
**Em aberto**
- Não testado no celular real: o formato exato do retorno do InfinitePay (nomes de parâmetros `nsu`, `aut`, `amount`, erro) e a unidade do `amount` (o código lê dígitos puros como centavos e, em dúvida, manda para conferência). Testar com uma cobrança de R$ 1,00.
- Links de loja na tela de venda são de busca genérica (Play) e do site; confirmar as lojas oficiais.
- `InfiniteTag`: a validação aceita letras, números e `_` (2 a 40). Confirmar o formato real.

## 2026-11-30 — confirmação de e-mail (branch `email-confirmacao`)
**Feito**
- `migrations/0043_email_confirmacao.sql`: `email_confirmado_em` em `cliente` e `usuario`; tabela `email_confirmacao` (só o hash do token, validade 48 h, uso único).
- `src/confirmar_email.js`: envio do link (`enviarConfirmacao`, nunca lança erro), confirmação (`POST /api/email/confirmar`), reenvio (até 3 por hora por conta), Google verificado confirma na hora.
- Gatilhos: cadastro de cliente, troca de e-mail do cliente, primeiro acesso do dono, criação de login, troca de e-mail pelo dono e pela própria pessoa. Reenvio: `POST /api/conta/email/reenviar`, `POST /api/auth/email/reenviar`, `POST /api/usuarios/:id/reenviar-confirmacao` (só dono).
- Telas: `public/confirmar-email.html` (pública), cartão amarelo em `public/cliente.html`, faixa em `public/menu.js`, coluna E-mail em `public/gestao.html` (Conta).
- Testes: `test/email_confirmacao.test.js` (16). Dois testes antigos de contagem de e-mail (`cliente_email`, `recuperar_email`) zeram o registro de envios depois do cadastro inicial.
**Em aberto**
- Conferir no ar: o link do e-mail usa `URL_PUBLICA` (se definido) ou a origem do pedido.

## 2026-11-30 — confirmar celular pelo WhatsApp (branch `whats-confirmar`)
**Feito**
- `migrations/0042_whats_confirmar.sql`: `cliente.celular_verificado_em` e tabela `whats_codigo`.
- `src/whats_confirmar.js`: `POST /api/conta/whats/codigo` (503 sem `WHATSAPP_NUMERO`, 5 por hora), `GET /api/conta/whats/status`, webhook `GET/POST /api/whatsapp/webhook` (token, assinatura HMAC, 9º dígito, celular de outra conta vira `em_uso`).
- Tela `public/cliente.html` (cartão "Seu celular", oferta depois do cadastro) e selo ✅ WhatsApp em `public/cadastros.js`.
- Testes: `test/whats_confirmar.test.js` (12). Manual seção 13; roteiro marcado "feito (falta ligar)".
**Em aberto**
- Ligar em produção: número dedicado, app na Meta, webhook assinado no campo messages, três segredos.
- Riscos: o número do bar não pode estar no WhatsApp do celular; a Meta pode mudar a forma do campo `from` no Brasil (o 9º dígito já é tolerado).

## 2026-11-30 — entrar com Google na equipe (branch `login-google`)
**Feito**
- `src/google.js`: verificação do ID token do Google (movida de `clientes.js`), chaves públicas guardadas 1 h, `clienteGoogle(env)` = `GOOGLE_CLIENT_ID` ou `GMAIL_CLIENT_ID`.
- `POST /api/auth/google` (equipe): só e-mail verificado de login ativo cadastrado; não cria login; zera a senha provisória (o Google confirma a pessoa); auditoria "Entrou com Google"; limite de tentativas por IP.
- Tela Entrar e diálogo de entrada com o botão oficial; app do cliente usa a mesma chave.
- Testes: `test/login_google.test.js` (chave RSA local, certificados simulados).
**Em aberto**
- Sem migração: não há `google_sub` na equipe; o vínculo é pelo e-mail (único no banco). Se o dono trocar o e-mail de um login, o Google deixa de entrar nele até o novo e-mail ser o do Google.
- Confirmar no Google Cloud a origem `https://mukifosystem.camarim.workers.dev` no cliente OAuth.

## 2026-11-30 — conta do cliente só por e-mail (branch `cliente-email`)
**Feito**
- Cadastro: nome, e-mail e senha obrigatórios; celular opcional. Login só por e-mail. Conta antiga só com celular entra para cadastrar o e-mail: enquanto não cadastra, as demais ações respondem 409 `faltaEmail`; `GET/PUT /api/conta/eu` seguem liberados. Trecho marcado `REMOVER quando não houver mais cliente sem e-mail`.
- "Esqueci a senha" do cliente só por e-mail (código de 10 min, limites por e-mail e IP, 503 sem provedor). Sem migração: usa as colunas `reset_*` da 0015. O código do balcão (`codigo-senha`) segue funcionando.
- Testes: `test/cliente_email.test.js` (12). Testes antigos de cadastro por celular atualizados; teste de recuperação pelo WhatsApp removido.
**Próximo**
- Upgrade "Confirmar pelo WhatsApp" (anotado em `roteiro.md`).

## 2026-11-29 (3) — no ar + recuperar senha por e-mail
**Feito**
- PRs #9, #11 e #12 no ar (segurança, velocidade, pedidos do Julinho, ajuste de fotos 4:3, promoção do Kit dos Guri com o nome de produção).
- "Esqueci a senha" por e-mail para todos os logins (código de 6 dígitos, 10 min). Provedor principal: Gmail do bar conectado pelo Dono (OAuth, `gmail.send`); reserva Brevo/Resend. Migração 0041.

**Próximo (dono)**
- Google Cloud: projeto, Gmail API, consentimento "Em produção", cliente OAuth Web com retorno `/api/email/google/retorno`; `GMAIL_CLIENT_ID`/`GMAIL_CLIENT_SECRET` na Cloudflare; Conta → Conectar Gmail → Enviar teste.
- Cadastrar o e-mail de cada login (Conta).

## 2026-11-29 — Fotos em 4:3 com ajuste (branch j-fotos)
- Feito: migração 0039 (`original_b64`, `original_mime`, `enquadramento`); `src/fotos.js` com `GET/PUT /api/fotos/:tipo/:id/original` (login); `public/fotos.js` com `Fotos.ajustar` (editor em tela cheia, 800 × 600), geometria pura testável e `novaFoto`/`ajustarFoto`/`enviar`; gestão (Produtos → Editar e aba Fotos) com Ajustar enquadramento; miniaturas 4:3. `test/fotos_original.test.js` e `test/fotos_geometria.test.js`; `npm test` com 232 passando.
- Em aberto: editor não foi visto num celular de verdade; cliente.html e compras já mostravam 4:3 e não mudaram.

## 2026-11-29 — Promoções agendadas (branch j-promocao)
- Feito: migração 0037 (`promocao`, `produto.agenda`); `src/dominio/promocao.js` (janela, madrugada, menor preço); `src/promocao.js` (rotas); cardápio, venda no balcão e pedido do cliente usam o preço da hora; "Só aparece em"; seção 🏷️ Promoção no editar; badge na lista; cliente vê o preço antigo riscado. `test/promocao.test.js` (10 testes); `npm test` com 207 passando.
- Em aberto: canais (iFood/99Food) não mexem no preço (vem da plataforma); comanda já aberta mantém o preço que entrou; telas do editar e do cliente não foram vistas no navegador.

## 2026-11-29 — Módulos ligados e desligados pelo Dono (branch j-modulos)
- Feito: `modulos_desligados` em `configuracao`; `modulosDe(u, desligados)` tira o desligado de todos; `GET /api/modulos` (qualquer logado) e `PUT /api/modulos` (só Dono); guarda da API com a mensagem própria; card na Conta; painel de permissões mostra os desligados; testes em `test/modulos_desligados.test.js`.
- Decisão em aberto: cardápio público segue aberto mesmo com Venda desligado (documentado no manual).

## 2026-11-29 (2) — pedidos do Julinho (PR #11)
Plano e revisão por Opus; execução por Haiku em branches `j-*` juntadas em `julinho`.
**Feito**
- Excluir produto = arquivar (`ativo = 0`) se já foi usado; apaga só o que nunca foi usado; "Ver arquivados" + Restaurar. Foto dentro do Editar.
- Módulos ligados/desligados só pelo Dono (`configuracao.modulos_desligados`, `GET/PUT /api/modulos`). Venda desligada também fecha o app do cliente (pedido novo e recarga recusados; pedidos já pagos seguem). Combo com item arquivado sai do cardápio.
- Promoções agendadas (migração 0037): preço por dias/horário/datas; "agenda" para produto-promoção. Migração 0038 converteu 6 itens PROMO em promoção **pausada** no produto normal e arquivou as cópias.
- 218 testes passando.

**Próximo (dono)**
- Em cada um dos 6 produtos (Mukifo, Jagerbomb 700ml, Kurtz n' Coke 700ml, Kit dos Guri, Brahma litrão, Original 1L): Editar → Promoção → marcar dias/horário → Ativar.
- Desligar Combos na aba Conta, se quiser.
- Confirmar: Kit das Guria × Kit dos Guri, Kit Duvidoso, litrões da promo são 1 unidade.
- Testar no celular: excluir/restaurar, foto no editar, promoção aparecendo "de R$ X por R$ Y".

## 2026-11-29 — velocidade do app do cliente
Plano e revisão por Opus; execução por Haiku (pedido do dono: "o Opus manda e os Haiku executam").
**Feito**
- PR #10 (`velocidade-cliente`, base `seguranca`): `fotos.js` fora do `<head>`; acompanhamento de pedidos e Pix da carteira com `setTimeout` encadeado + trava e limite de 12 s; atalhos `/campeonato` e `/sinuca` sem `.html`. 181 testes passando.
- Documento de comparação com bares (Claude Docs 876f4c3a…): "dividir a conta" marcado como existente (tabela, listas e gráfico das 14 ideias). Fechamento de caixa não aparecia como falta.

**Próximo**
- Dono: merge do PR #9 e depois do #10 (o #10 passa a apontar para `main` sozinho). Testar no celular: pedido → Pix → etapa mudando, também com o app em segundo plano.
- Passos pós-merge em `docs/retomar-conversa.md`.

## 2026-11-26 — segurança, acessos e desempenho
Plano feito por Opus (segurança e desempenho) e executado por Haiku em lotes paralelos (branches `seg-*`, `perf-*`, `r-*` juntadas em `seguranca`).
**Feito**
- Demonstração desligada/somente leitura; XSS da Venda; erro 500 sem detalhe; cabeçalhos de segurança (CSP etc.) em `public/_headers`.
- Migração 0035 (`usuario.cargo`, `usuario.trocar_senha`, tabela `tentativa`); cargos Dono/Gerente/Atendente (`src/dominio/modulos.js`: `papelDe`, `PADRAO_ATENDENTE`, `moduloDaRota(p, m)` com lista); rotas de gestão exigem login e módulo.
- Login: troca obrigatória de senha provisória, limite de tentativas, `POST /api/auth/recuperar` (dono pelo código), cookie `mk_equipe`, `PUT /api/usuarios/:id` (ativo/cargo/senha).
- Portaria das páginas (`src/portaria.js` + `run_worker_first`, que precisa incluir `/api/*`). `/` → `/entrar.html` ou `/inicio.html`.
- Telas: `/entrar.html`, `/inicio.html`, `public/menu.js` (barra única em todas as páginas), aba Conta com cargos, "Criar logins iniciais", redefinir senha, desativar.
- Desempenho: smart placement, memo do login por requisição, status do pedido do app (~10 → ~3 idas ao banco), produção só lê, cron expira vencidos, trava/visual/cardápio com menos consultas, índice das fotos (0036), produção não redesenha sem mudança.
**Próximo / em aberto**
- Depois do deploy: medir `/api/cliente/pedidos/:id` em produção e conferir `cf-placement` no cabeçalho; ver a região do D1.
- Plano de desempenho, lote "depois" (`public/cliente.html`): fotos.js fora do `<head>`, polling com setTimeout encadeado, links sem `.html` (evitar 307).
- Decidir se o gerente vê o celular completo dos clientes (hoje vê).
- Devolução automática pelo gateway no cancelamento.

## 2026-11-26 — cancelar pedido
**Feito**
- `src/cancelamento.js`: `POST /api/pedidos/:id/cancelar` { motivo, estorno: saldo|por_fora|nenhum, devolver_estoque } e `GET /api/cancelamentos?dias=`; tabela `cancelamento` (migração 0034); módulo `cancelar` (padrão ligado). Estorna saldo (carteira_mov 'estorno'), devolve estoque (movimento 'ajuste' ao contrário da baixa), tira os pontos. Cliente recebe `cancelado_pelo_bar`.
**Próximo / em aberto**
- Devolução automática pelo gateway (hoje "devolvido no balcão" é manual) e saída no caixa do turno; cancelar NFC-e se já emitida.

## 2026-11-26 — app do cliente: senha, vários pedidos, voltar
**Feito**
- "Esqueci a senha" manda o código pelo WhatsApp (izapia) e/ou e-mail (Resend); botão "Mandar código" na tela de recuperar.
- Vários pedidos abertos ao mesmo tempo: `localStorage['mukifo_pedido_app']` virou lista (aceita o formato antigo); todos são consultados, só o da tela é desenhado; alerta de etapa por pedido.
- Botão voltar do celular: `history.pushState` a cada passo para dentro; `popstate` sobe um degrau.
**Próximo / em aberto**
- Ligar `IZAPIA_API_KEY`/`IZAPIA_SID` (e/ou `RESEND_API_KEY`/`EMAIL_REMETENTE`) na Cloudflare para o código de senha sair sozinho.

## 2026-11-26 — login do cliente por e-mail
**Feito**
- No "Entrar" do app do cliente o campo "Celular ou e-mail" tinha `inputmode="tel"` (só números no celular). Agora troca: teclado de telefone ao criar conta, teclado de e-mail ao entrar/recuperar.

## 2026-11-26 — zerar métricas
**Feito**
- "Zerar testes" (Conta, superadmin) agora também zera `ponto_mov` e os pontos de todos os clientes. Teste atualizado.
**Próximo**
- Depois de publicar, o superadmin aperta o botão em Gestão → Conta para limpar os pedidos e métricas de teste no banco de produção.

## 2026-11-25 — ranking e placar da sinuca
**Feito**
- Score Elo, níveis, formatos de chave, séries e repescagem por recompra no campeonato; título especial por jogador (migração 0032).
- Ranking de toda a sinuca: `sinuca_resultado` (migração 0033), resultado informado por quem jogou e confirmado pelo adversário ou pelo balcão; mesma dupla conta 6 jogos por dia; peso opcional `sinuca_peso_mesa`.
- Placar online `/placar.html` (API pública `GET /api/sinuca/placar?periodo=&ordem=`), com modo TV (`?tv=1`).
- Fotos: corte quadrado e envio em lote.
**Próximo / em aberto**
- Aviso por push ao adversário pedindo confirmação do resultado (hoje ele vê ao abrir o app).
- Colocar o link do placar na TV do bar e testar o `?tv=1` na tela real.
- Prêmio por nível; formatos extras de campeonato (dupla eliminação, grupos, duplas).

## 2026-11-24 — login e deploy só pelo site
**Feito**
- Código enviado ao GitHub (`main`).
- Login (`migrations/0003_usuarios.sql`, `src/auth.js`, `public/entrar.js`): o primeiro acesso, com `CODIGO_PRIMEIRO_ACESSO`, cria o **superadmin**; ele troca a senha, adiciona gerentes e passa o cargo (só um superadmin por vez). Gestão (aba Conta) e app de compras usam o mesmo login. `ADMIN_TOKEN` virou chave de emergência.
- Banco se monta sozinho: `wrangler.jsonc` sem `database_id` (o deploy cria o D1) e o Worker aplica migrações + seed no primeiro acesso. Seed agrupado em 20 comandos (limites do D1). Testado no D1 local do wrangler com banco vazio.
- 25 testes passando.
- Estoque: colunas clicáveis para ordenar (Item, Tem, Mínimo, Comprar, Situação); 1º toque ordena, 2º inverte, 3º volta ao normal.
- **Alertas de estoque** (`migrations/0005_alerta_estoque.sql`, `PUT /api/alertas`): aba **Alertas** na gestão, onde se define por item com quantas embalagens avisar. No Estoque, item em alerta (atual ≤ nível) ganha destaque, faixa no topo e filtro "só em alerta". Ainda não alimenta a lista de compras nem manda aviso fora da tela.
- **Editar produtos** (aba Produtos e lucro): criar, trocar nome/preço/"dá baixa no estoque", montar a ficha (ingredientes e quantidades) e desativar (`src/produtos.js`, `test/produtos.test.js`). Renomear mantém o histórico de vendas ligado ao produto, mas o nome precisa continuar igual ao do sistema de vendas.
- **Dado a corrigir (planilha antiga):** "Promo Caipirinha Dose Dupla" tem Limão Taiti = 25 kg na ficha (provável 0,25). Infla CMV (R$ 154,94), mínimos e lista de compras. Corrigir pela tela de edição.
- **Fotos** de produtos (149) e insumos (78): aba **Fotos** na gestão (grade com "só os que faltam", escolher/tirar foto, botão "Procurar no Google", remover). A foto é reduzida no navegador (640 px, JPEG) e guardada no D1 (`migrations/0004_fotos.sql`, `src/fotos.js`, `public/fotos.js`). Miniaturas em Estoque, Produtos e na lista de compras do celular. Leitura pública, envio/remoção exigem login.
- Corrigido: `/favicon.ico` dava erro 500 (faltava `assets.binding = "ASSETS"`).
- Seletor de **visual** (Escuro, Claro, Vinho, Alto contraste) na gestão e no app de compras (`public/tema.js`, salvo no aparelho). Cores via variáveis CSS; para criar um tema novo basta acrescentar uma linha em `TEMAS`. Falta alinhar ao Armant 360 (sem acesso ao repo) e às cores reais do Mukifo (logo).

**Próximo**
- Publicar pelo painel da Cloudflare (README → "Publicar") e criar o segredo `CODIGO_PRIMEIRO_ACESSO`.
- Aplicar a interface do Armant 360 com as cores do Mukifo (falta acesso ao repo `cscarmant/armant360` e as cores/logo do Mukifo).

**Em aberto**
- Se a criação automática do D1 falhar no build da Cloudflare: criar o D1 `mukifo` no painel e pôr o `database_id` no `wrangler.jsonc`.

## 2026-11-23 (3ª sessão) — app de compras no celular
**Feito**
- Migração `0002_lista_compras.sql` (lista_compras, item_lista).
- API de listas: gerar (segunda/quinta), marcar/ajustar item, adicionar esquecido, finalizar → compra por fornecedor + entrada no estoque + preço real atualizado.
- App `/compras/` (PWA instalável): marca com um toque (vibra), ✎ para quantidade/valor pago, ocultar comprados, funciona sem internet com fila de envio, sincroniza entre celulares a cada 20 s.
- 15 testes passando (inclui o fluxo da lista).

**Próximo**
- Repo no GitHub: https://github.com/valentimarr-bit/mukifosystem (o `origin` já está configurado; falta `git push -u origin main` pelo terminal).
- Subir o D1 no PC (README → "Banco de dados") + abrir `/compras/` no celular e instalar.

## 2026-11-23 (2ª sessão) — fase 2
**Feito**
- Dados da planilha extraídos (`scripts/extrair_planilha.py` → `seed/planilha.json`): 78 insumos, 87 fichas, 19 fornecedores, 31 dias de vendas.
- Regras de cálculo em `src/dominio/estoque.js`. **14 testes passando**: médias, consumo por dia, mínimos de segunda/quinta, baixa pela ficha, sugestão, situação e CMV batem com a planilha recalculada (78 itens).
- `seed/seed.sql` (149 produtos: 87 com ficha + 62 vendidos sem ficha).
- API: estoque, lista de compras, produtos/CMV, importar relatório, contagem, compras (escritas com senha).
- Página `/gestao.html`: estoque, lista de compras (imprime em 58 mm e copia para WhatsApp), produtos e lucro, registrar relatório e contagem.

**Próximo**
- No PC: criar o D1, migrar, `npm run seed`, `wrangler secret put ADMIN_TOKEN`, deploy (README → "Banco de dados").
- Primeira contagem real do estoque pela página.
- Importar o extrato da adquirente (depende de saber qual é e do acesso).
- Fase 3: app Android da DX8000.

**Atenção**
- Preços dos insumos ainda são as ESTIMATIVAS da planilha; o CMV só fica real depois de registrar compras com valor.
- `npm run seed` apaga tudo: só para carga inicial.

## 2026-11-23
**Feito**
- Repositório criado: Worker + página inicial + `/api/saude`, modelo de dados D1 (`migrations/0001_inicial.sql`), planilha antiga em `legado/planilha/`.
- Prompts (`prompt-pos.md`, `prompt-celular.md`), roteiro, perguntas do hortifruti, guia de colaboração.
- Maquininhas identificadas: 2× Ingenico AXIUM DX8000 (vermelhas).

**Próximo**
- Rodar `gh repo create` + `npm run deploy` (ver README) e conectar Workers Builds.
- Fase 2: criar o D1 e o importador (planilha + histórico + extrato da adquirente).

**Em aberto**
- Confirmar a adquirente (Getnet?).
- Qual app/sistema gera o relatório de vendas (`docs/historico-pos.md`).
- Acesso ao app/portal da adquirente.
- Logo do Mukifo (arquivo original ou print do @mukifopoa).
- Respostas do hortifruti (`docs/hortifruti-perguntas.md`).
- Provedor de Pix/cartão para o app do celular.

## Sessão: módulo de venda + app do cliente
- **Venda no balcão** (`/venda.html`): produtos por categoria (categorias sugeridas automaticamente 1 vez; o gerente ajusta no editor de produto), botões grandes com preço, várias comandas abertas, dividir a conta, cobrança por forma (Pix/débito/crédito/dinheiro) com **escolha da maquininha por cobrança** (padrão ou equilibrar; superadmin configura na aba Conta). Fechou o pagamento → comanda vira venda e dá baixa no estoque pela ficha técnica (uma vez só).
- **Navi (maquininhas POS)**: ainda NÃO integrado. `src/pagamentos/navi.js` é um stub: o operador passa o valor na maquininha escolhida e toca "Recebido ✓". Falta: documentação/API do Navi + segredos `NAVI_API_URL` e `NAVI_TOKEN`.
- **App do cliente** (`/cliente.html`): cardápio, nome + celular, Pix copia-e-cola com valor exato. **Pedido só entra na fila depois de pago**; não pago vence em 15 min.
- **Segurança**: preço sempre vem do servidor; QR de retirada com segredo de 128 bits (só o hash fica no banco), uso único (atualização atômica), vale só no dia do turno; o balcão recusa pedido não pago, vencido, de outro dia ou já usado; limite de pedidos não pagos por celular (2) e por aparelho/rede (6); a consulta de status exige a chave do pedido (erro idêntico para "não existe" e "chave errada"); aviso automático de pagamento só vale com assinatura HMAC (`PAGAMENTO_WEBHOOK_SECRET`).
- **Pendente**: confirmação AUTOMÁTICA do Pix (hoje o balcão toca "Pix recebido ✓" depois de ver o dinheiro no banco). Precisa de um provedor Pix (banco/PSP com cobrança e webhook) ou do Navi; o endpoint `/api/cliente/pagamento/webhook` já existe e confere a assinatura.
- Importar o relatório de vendas de um dia que já tem vendas lançadas aqui retorna 409 (evita contar em dobro no estoque); use `forcar` só se souber o que faz.

## Combos
- Aba **Combos** na gestão: combo = produto vendável (categoria "Promoções e kits") formado por outros produtos; custo e lucro calculados pelos componentes; ao vender, o estoque baixa pela ficha de cada produto do combo (sem combo dentro de combo). Combos antigos da planilha (KIT…) continuam como produtos comuns com ficha própria.
- Limitação: o cálculo de estoque mínimo por histórico de vendas ainda não "abre" combos.
- **Pergunta em aberto (Pix):** em qual conta/banco o Pix cai? Define o provedor para confirmação automática (webhook).

## Trava de estoque (não vender o que não tem)
- Balcão e app do cliente recusam item sem estoque (409 com mensagem simples). Produto esgotado aparece "ESGOTADO" e desabilitado; com 5 ou menos aparece "restam N".
- Reserva: itens de comandas abertas e de pedidos do app ainda não pagos (até vencer) contam como comprometidos, para dois operadores não venderem a última unidade duas vezes. Comanda esquecida aberta reserva estoque: cancele-a.
- Combos conferem o estoque pelos ingredientes dos produtos que levam.
- A trava só vale para ingredientes **já contados ou com entrada** (compra/ajuste/produção). Vendas sozinhas não contam; por isso, **antes da primeira contagem nada trava**. Depois da contagem passa a travar.
- Superadmin liga/desliga em Conta → "Trava de estoque" (padrão: ligada).

## Estoque recomendado e "Recomendado" (antiga lista de compras sugerida)
- Cada item pode ter **estoque recomendado** (quanto o bar quer ter; aba Níveis). Em branco = cálculo automático pelo histórico de vendas.
- A aba antes chamada "Lista de compras" na gestão agora é **Recomendado**: compra recomendada = recomendado − o que tem agora (as vendas feitas aqui já baixaram o estoque). A **lista de compras** propriamente dita é a que vai para o celular (/compras), gerada a partir do recomendado.
- API: `PUT /api/recomendados`; `/api/estoque` e `/api/lista-compras` trazem `estoque_recomendado`, `auto_*`, `tem`, `recomendado`.

## Desempenho (relatórios e indicadores)
- Aba **Desempenho** na gestão (`GET /api/desempenho?de=&ate=`, exige login): faturamento, vendas, ticket médio, itens por venda, lucro bruto estimado e margem (pela ficha técnica), perdas/diferenças de contagem, compras, estoque esgotado/em alerta; comparação com o período anterior; faturamento por dia, horário de pico, média por dia da semana, mais vendidos, quem mais dá lucro, margem baixa, categorias, formas de pagamento, por maquininha, origem da venda, vendidos sem ficha e um bloco "O que olhar".
- Relatório importado (1 linha por dia) soma no faturamento, mas não conta em nº de vendas, ticket nem horário.
- Próximos indicadores sugeridos: CMV real (consumo contado ÷ faturamento), giro/cobertura de estoque em dias, ruptura (horas com item esgotado), tempo de atendimento, cortesias/descontos, ranking por operador, previsão de demanda por dia/clima, fechamento de caixa por turno.

## Botões grandes e otimização
- Toda a interface com alvos de toque ≥ 48 px e fonte 16 px (gestão, venda, cliente, compras, início com botões grandes).
- Banco: índices novos (migração 0011) para pedidos, itens, cobranças, movimentos, fichas, combos.
- Cardápio público com cache de 5 s (alivia o D1 quando muitos clientes abrem); a trava de estoque continua conferida no servidor a cada item. Tela do balcão ignora o cache.
- Criação de pedido do app: 1 consulta para todos os produtos (antes 1 por item). `public/_headers` com cache para scripts estáveis.
- Fotos já saem com cache de 1 ano (URL leva a versão).
- Ideias futuras: PWA/offline para o app do cliente e para a venda; compactar fotos no envio em WebP; medir tempos com o plugin backend-performance-review.

## Financeiro e Excel em tudo
- Aba **Financeiro** (gestão): **Caixa do turno** (qualquer usuário logado: vendido por forma, sangria/suprimento, dinheiro esperado × contado, fechamento com diferença), e, só superadmin: **Resultado do mês** (faturamento − taxas − CMV − despesas fixas/variáveis, margens, ponto de equilíbrio por mês e por dia), **Contas a pagar** (cadastro, "Paguei", repetir todo mês), **Fluxo de caixa** (5 semanas: entra pelos prazos/taxas × sai pelas contas; vencidas) e **Taxas** (% , fixa e dias por forma).
- API: `/api/financeiro/*` (migração 0012: `despesa`, `taxa_pagamento`, `caixa_mov`, `caixa_fechamento`).
- Aba **Excel**: para cada cadastro há **Baixar modelo** (com aba "Como preencher"), **Exportar Excel** e **Importar Excel**. Planilhas: fornecedores, insumos, produtos, fichas técnicas, combos, contagem de estoque, compras, despesas, taxas e vendas (só exportar). Botões também aparecem nas abas Produtos, Contas a pagar e Taxas.
- Importação: o arquivo é conferido por inteiro; se houver erro, **nada é gravado** e a tela lista as linhas com problema. Há prévia (novos × atualizados) antes de "Aplicar". Célula em branco = não muda o que já existe. Só o superadmin importa. Máx. 5.000 linhas por vez.
- API: `GET /api/planilhas`, `GET /api/planilhas/:id`, `POST /api/planilhas/:id[?simular=1]`. A leitura do .xlsx é feita no navegador (SheetJS em `public/vendor/`, carregado só ao clicar).

### Como alimentar com os donos (ordem)
1. Fornecedores → 2. Insumos (embalagem, conteúdo, preço, estoque recomendado) → 3. Produtos (preço e categoria) → 4. Fichas técnicas → 5. Combos → 6. Contagem de estoque (primeira contagem completa; liga a trava de verdade) → 7. Taxas (maquininhas/Pix) → 8. Despesas fixas (aluguel, luz, folha, internet…) marcando "repete todo mês".
- Taxas e prazos reais vêm do contrato de cada maquininha; sem eles o resultado do mês mostra taxa zero.

## Clientes, pontos, produção, avisos e permissões
- **Recomendado separado:** cada insumo tem `estoque_recomendado_segunda` e `_quinta` (aba Níveis; planilha de insumos). Aba Recomendado tem os botões "de segunda" e "de quinta". Em branco = automático pelo histórico.
- **Fornecedores:** aba própria (nome, como pedir, contato, CNPJ, endereço, prazo, pedido mínimo, ativo). Não apaga fornecedor com itens ou compras: desative.
- **Conta do cliente** (`/cliente.html`): criar conta (nome, celular, e-mail opcional, senha, aceite dos termos) ou entrar; bloqueio de 10 min após 5 senhas erradas. **Google:** pronto no código, liga ao definir o secret `GOOGLE_CLIENT_ID`. **Celular por SMS e e-mail por código** precisam de um serviço de envio (fica para quando escolherem). Quem tem conta não digita nome/celular e ganha pontos.
- **Pontos:** 1 ponto por R$ 1 pago, só depois do pagamento confirmado, uma vez por pedido. Balcão pode ligar a venda a um cliente pelo celular (`POST /api/venda/comandas/:id/cliente`; botão na tela de venda ainda não existe).
- **Níveis** (por pontos acumulados, nunca caem): Caramelo 🐕 0 · Pão de Queijo 🧀 150 · Cuia de Chimarrão 🧉 400 · Pastel de Feira 🥟 800 · Churrasco de Domingo 🍖 1.500 · Samba no Pé 🪘 2.500 · Onça-Pintada 🐆 4.000 · Nota de 200 💸 6.000. Ajuste os números em `src/dominio/niveis.js`. **Prêmios/benefícios por nível ainda não definidos** (pergunta para os donos).
- **Área de clientes** na gestão: busca, nível, pontos, histórico, ajuste de pontos (superadmin), desativar conta.
- **Tela de Produção** (`/producao.html`): só pedidos do app já pagos; mostra o número (C1, C2…), nome, minutos de espera e a **receita de cada item** (combo mostra a receita de cada produto). Botões "Começar a preparar" e "Pronto". O pedido **sai da tela quando o QR é lido no balcão**. O app não tem comanda: é pagar e pedir.
- **Aviso que vibra:** ao tocar em "Começar a preparar" o celular do cliente vibra (app aberto) e recebe notificação push (app instalado/fechado). Push exige as chaves: rode `node scripts/gerar_vapid.mjs` e cadastre `VAPID_PUBLICA` e `VAPID_PRIVADA` como secrets. Vibração: Android sim; iPhone não permite vibrar por página, só o som/vibração padrão da notificação (precisa instalar na tela inicial).
- **App nativo:** o site já é instalável (manifest + service worker). App de loja (Android/iOS) = embrulhar com Capacitor; exige conta Google Play (US$ 25) e Apple (US$ 99/ano).
- **Painel de permissões** (Conta → superadmin): marque quais módulos cada gerente enxerga (venda, produção, caixa, estoque, recomendado, produtos, combos, níveis, fotos, registrar, fornecedores, clientes, desempenho, financeiro, excel). O **servidor também barra** rotas desses módulos (403). Padrão do gerente: tudo menos desempenho, financeiro e Excel. Superadmin sempre vê tudo.
- Migração `0013_clientes_e_dias`.

## 24/11 — Limpar lista, visual da casa, modo teste, otimização
- **Lista de compras**: botão "🗑 Limpar" + confirmação "Tem certeza?" (mostra quantos itens e quantos já marcados). `POST /api/listas/:id/limpar` cancela a lista aberta (não mexe no estoque).
- **Visual da casa**: `GET/PUT /api/visual` (leitura pública, gravação só superadmin; valores inválidos viram padrão). Painel de personalização em `tema.js`.
- **Modo teste** (Gestão → Conta, só superadmin; `GET/PUT /api/teste`): pagamento do balcão e do app entra na hora (cobrança com operador `teste`), trava de estoque, limite de pedidos pendentes e bloqueio de login do cliente desligados; faixa laranja "MODO TESTE" em todas as telas. ⚠ As vendas de teste entram nos relatórios — desligue antes de abrir ao público.
- **Otimização** (medido localmente com 30 mil movimentos de estoque; produção/D1 não medida): migração `0014` — `WHERE tipo='venda' AND referencia=?` (a cada venda) fazia SCAN da tabela inteira, agora usa índice; saldo por insumo lido só no índice (covering). Sondagem do app/produção/venda pausa com a aba escondida; `tema.js` duplicado removido do venda; cache de scripts/ícones/vendor.

## 24/11 (tarde) — Troco, histórico, gerar lista
- **Cobrança em dinheiro** (`venda.html`): campo "Valor recebido", atalhos de notas (exato/10/20/50/100/200) e troco na hora ("Falta R$…" se for menos). Cálculo só na tela; o sistema continua registrando o valor cobrado. Após cobrar, o troco fica 15 s na tela.
- **Histórico de pedidos**: aba "Histórico" na Venda (`GET /api/venda/historico?dia=`): todos os pedidos do dia (balcão e app) com hora, status, itens, forma de pagamento, total e cancelados; seletor de data.
- **App de compras**: botão fixo "🛒 Gerar" — compara estoque recomendado × estoque atual, manda comprar a diferença por fornecedor (segunda ou quinta); avisa que substitui a lista atual.
- **Produção também mostra vendas de balcão**: antes só pedidos do app pagos entravam; venda de balcão nasce "entregue" e nunca aparecia. Agora fica na produção do dia (🍸 balcão / 📱 app) até marcar "Pronto"; o status no banco não muda (só preparo_em/pronto_em), sem aviso por push (não há cliente do app).
- **Leitura do QR na retirada**: a câmera usa o leitor nativo quando existe e, no iPhone/Safari/computador, a biblioteca jsQR (`public/vendor/jsqr.min.js`, carregada só quando precisa). Ao ler pela câmera ou por leitor USB/Bluetooth (digita o código + Enter), o sistema confere E já dá a baixa (entrega) — o pedido sai da produção na hora. O botão "Conferir código" continua mostrando antes de entregar.
- **Produção em kanban**: 3 colunas — 📥 RECEBIDO · 🔥 EM PRODUÇÃO (preparando e "pronto" esperando o QR) · ✅ ENTREGUE (últimos 30 do dia: app com QR lido, balcão marcado pronto). `GET /api/producao` agora devolve também `entregues`.
- **Desempenho — tempos por etapa e mais indicadores**: cada pedido já grava a hora de cada etapa (criado → pago → começou a preparar → pronto → retirado). `GET /api/desempenho` agora devolve `tempos` (média, mediana, 90% até e mais lento de: atendimento até pagar, fila, preparo, retirada, pago→entregue, pedido inteiro; geral/balcão/app; média por hora; 5 mais lentos; % acima de 10 min; variação vs. período anterior) e `operadores`/`clientes` (vendas por operador, pedidos de cadastrados, novos clientes, pontos dados). Esperas > 180 min ficam fora das médias. O Histórico da Venda mostra os tempos pedido a pedido. Só entram na fila/preparo os pedidos que passaram pela tela de Produção.
- **Esqueci minha senha (cliente)**: link na tela de entrada → celular/e-mail + código de 6 dígitos + senha nova. O código vem (a) da equipe: Gestão → Clientes → cliente → "Gerar código de recuperação" (uso único, 15 min, 5 tentativas), ou (b) por e-mail se os secrets `RESEND_API_KEY` e `EMAIL_REMETENTE` (Resend) estiverem configurados — sem eles só o balcão funciona. Só o hash do código é guardado (migração `0015`). Ao trocar a senha, as sessões antigas caem e o bloqueio por tentativas zera. `esqueci` responde igual exista a conta ou não.
- **Cliente vê só o NÍVEL** (decisão do dono: ele não deve saber quanto está gastando): as respostas da conta do cliente não trazem mais pontos, "faltam X", barra de progresso, mínimos por nível, regra "1 ponto por R$ 1" nem valores dos pedidos; a tela mostra nível, frase, nome do próximo nível e a lista de níveis. Pontos continuam sendo guardados e aparecem só na gestão.
- **Aviso de preparo chama a atenção** (`cliente.html`): quando o pedido muda para "preparando" (laranja) ou "pronto" (verde), o app abre tela cheia PISCANDO (alterna a cor a cada 0,25 s), com texto grande, vibração repetida a cada 2,2 s, bipe e tela mantida acesa, até o cliente tocar "Entendi" (ou 25 s). Se a tela estava apagada/em outro app, a notificação push (que agora fica na tela até tocar) abre o app e a tela pisca na hora. Limite do navegador: não dá para piscar a lanterna/LED do celular nem vibrar no iPhone — isso só no app nativo (Capacitor).
- **Registro de atividades por login (aba "Atividades", só superadmin)**: tudo que muda algo no sistema é gravado — quem (login da equipe, cliente ou visitante), quando (horário de Brasília), o quê (frase em português, ex.: "Cobrou a venda"), o que foi enviado (resumo sem senhas, códigos, chaves nem fotos), resultado (✔ ou erro 4xx) e um pedaço do hash do IP para distinguir aparelhos. Também os logins, inclusive tentativas com senha errada. Consultas (GET) não entram. Filtros por pessoa, data, texto e "só erros"; tabela "Por pessoa" com ações, erros e último login. Guarda 180 dias (migração `0016`, `src/auditoria.js`; gravação em segundo plano, nunca derruba a operação). `GET /api/auditoria` responde 403 a quem não é superadmin.
- **"Seus últimos pedidos" (cliente)** mostra o que foi pedido (ex.: "2× A lá minuta carne"), sem preço nem total. Na aba Atividades, tentativas de login erradas passam a contar na pessoa certa (mesmo nome), para enxergar tentativa de invasão.

## Tempo de espera estimado (ao pedir)
- Migração `0017_tempo_preparo` (precisa ser aplicada no D1 de produção): `produto.tempo_preparo_min`.
- A média do dia é estatística formada sozinha: pago_em → pronto_em dos últimos 10 pedidos de hoje, tempos gravados pelo avanço das etapas no kanban da produção. Mínimo de 3 pedidos; senão vale o tempo do produto (o mais demorado + 1 min por unidade extra); sem tempo no produto, o padrão geral (Conta → Tempo de espera, 5 min).
- Aparece no app do cliente (barra do carrinho) e na venda; campo "Tempo de preparo" no cadastro do produto.

## Avisos conforme o pedido
- Migração `0018_pronta_entrega` (aplicar no D1): `produto.pronta_entrega` (checkbox no cadastro do produto).
- `src/textos.js`: um único produto em produção → "Seu Gin Tônica começou a ser preparado"; vários → "Seu pedido…"; itens de pronta entrega → "Já pode buscar no balcão: Heineken". Usado no push e na tela piscante do app (vem em `textos` no status do pedido).

## Entrega parcial (REP n)
- Migração `0019_entrega_parcial` (aplicar no D1): `item_pedido.entregue_qtd`, `pedido.remessa`.
- Leitura do QR na venda: pedido de 1 item/1 unidade dá a baixa direto; senão abre a lista com caixas (e quantidade) para marcar o que está saindo. Se algo ficar faltando: o pedido continua aberto, marcador **REP 1/2/…**, e o QR muda (`MKF1.id.chave.remessa`) — o QR antigo é recusado. O app do cliente troca o QR sozinho no próximo ciclo de atualização (4 s) e mostra o que já saiu e o que falta.
- Produção mostra só o que falta (quantidade restante) e o selo REP n. Todos os itens entregues → pedido entregue.

## Carteira do cliente (saldo pré-pago)
- Migração `0020_carteira` (aplicar no D1): `cliente.saldo`, `carteira_mov` (extrato), `recarga`.
- Cliente: Conta → "💳 Sua carteira": adiciona saldo (R$ 5–500, teto R$ 1000) por Pix; entra quando o balcão toca "Pix recebido ✓" (aba Retiradas, bloco "Recargas de saldo") — crédito único (índice único). No modo teste credita na hora. No pedido: botão "Pagar com saldo" quando o saldo cobre; débito atômico.
- Equipe: Gestão → cliente → "Carteira" lança +/− com motivo (recarga em dinheiro, estorno).
- Contabilidade: recarga NÃO é venda; a venda entra quando o pedido é pago com saldo (cobrança forma pix, operador "saldo"). Saldo de cliente é dinheiro a devolver: conversar com o contador (regras de estorno/validade).
- Apple Pay / Google Pay para recarregar: precisa de gateway com carteira digital (pendente de escolher gateway). O webhook do gateway pode chamar `confirmarRecarga`.

## Pronto por item (produção)
- Migração `0021_item_pronto`: `item_pedido.pronto_em`. Cada item do cartão tem "✔ Item pronto" (e "desfazer"). Marcar um item já inicia o preparo; ao marcar o último item de produção, o pedido vira PRONTO e o cliente é avisado. Itens "pronta entrega" não têm botão (entregues no balcão). Enquanto faltam itens, o cliente recebe o aviso "Seu <item> está pronto". O botão "Pronto" do pedido inteiro continua e marca todos os itens.
- Rota: `POST /api/producao/:pedido/item/:item/pronto` `{pronto: true|false}`.

- Retirada na venda: removidos o campo de digitar código e o botão "Conferir código". A aba abre a câmera sozinha; o QR (`MKF1.id.chave.remessa`) é lido pela câmera (leitor nativo ou jsQR) e confere/dá baixa. Verificado: o QR gerado pelo app é decodificado pelo jsQR.

- Leitura do QR abre um popup que ocupa quase a tela toda (letras grandes, itens em lista, botões altos, botão Fechar); vale para entrega total, parcial e erro.

- Gestão no celular (≤760px): cabeçalho e títulos de tabela deixam de ser fixos (antes cobriam os produtos); estoque vira cartões (item, Tem / Recomendado / Comprar, situação) com os títulos de ordenação como botões redondos no topo.

- Celular, passada geral (testado com Chrome em 390 px contra o app local): menu da gestão em uma linha que rola (antes ocupava 5 linhas); botão flutuante 🎨 removido de venda/produção/cliente/compras (cobria botões — o editor de design fica em Gestão → Conta); painel do pedido na venda mais baixo, sem texto de ajuda quando vazio; cabeçalho da produção enxuto.

- Todas as tabelas da gestão ordenam pelo título (toque = crescente, de novo = decrescente; ▲▼). `public/ordenar.js`: entende R$, %, datas dd/mm e texto; linhas de total ficam no fim; vazio vai para o fim; mantém a ordem quando a tabela é redesenhada. O estoque mantém a própria ordenação (data-ordem); `data-sem-ordem` na tabela desliga.

- Botões Baixar modelo / Exportar / Importar de Produtos e Fichas saíram da aba Produtos; ficam só na aba Excel (que já os tinha).

- Menu da gestão em 5 grupos (📦 Estoque · 🍹 Cardápio · 💰 Resultado · 👥 Clientes · ⚙️ Sistema) com abas do grupo numa segunda linha; Venda/Produção fixos no topo. O <nav id=navAbas> original fica escondido e continua mandando (permissões e lógica não mudaram).
- Desempenho: nova caixa "Desempenho por produto" (sempre visível): todos os produtos vendidos no período com Qtd, vs período anterior, faturamento, % do total, custo, lucro e margem; ordenável pelo título. Servidor: `produtos` em /api/desempenho.

- App do cliente: card "Fila de pedidos" (depois de pago, até ficar pronto): posição ("3º da fila"), quantos pedidos na frente, quantos em produção agora e a espera estimada (média do dia ou tempo padrão). Fila = pedidos pagos de hoje (app + balcão) ainda não prontos, por ordem de pagamento. `fila` e `espera` vêm em GET /api/cliente/pedidos/:id.

## App do cliente: login primeiro
- Sem conta salva e sem pedido em andamento, a primeira tela é o login/cadastro (`primeiroLogin`); após entrar vai ao cardápio. Sessão fica salva no aparelho (`mukifo_conta`), então só pede uma vez. O botão Voltar some nessa tela inicial.
- Acesso por usuário: cliente vê o próprio perfil/nível/carteira; equipe usa o login do gestão (perfis definem os módulos). Obrigatoriedade ainda só no front: o servidor não recusa pedido sem conta (pendente, se quiser exigir).

## Campeonato de sinuca (v1)
- Migração `0022_campeonato`: `campeonato` → `modalidade` (nome, taxa, vagas, % de prêmio) → `inscricao` (Pix, carteira, balcão ou grátis) → `partida`.
- `src/dominio/chaves.js`: gerador de mata-mata (folgas na 1ª rodada, disputa de 3º com 4+ jogadores), pontos por colocação (100/70/50/40/25/15/10) e divisão do prêmio (o que sobra fica com a casa).
- `src/campeonato.js`: rotas públicas `/api/campeonato` (lista, modalidade, ranking, minhas, inscrever) e da equipe `/api/campeonato/gestao/*` (módulo `campeonato`, padrão para gerente): criar, inscrever no balcão, confirmar Pix, cancelar (devolve à carteira só o que saiu dela), sortear, placar ao vivo, finalizar, corrigir resultado (enquanto a próxima partida não começou).
- Telas: `public/campeonato.html` (jogador: inscrição com Pix/saldo, chave e placar ao vivo, ranking) e `public/torneio.html` (equipe, link "Campeonato →" no gestão). 🎱 no topo do app do cliente.
- Pendente: webhook do gateway chamar `confirmarInscricao`; formatos dupla eliminação/grupos; entrada da taxa no financeiro (hoje não entra no resultado); duplas; push de "sua partida vai começar".

## Gateways de pagamento plugáveis + tabela comparativa
- `src/pagamentos/gateways.js`: contrato único por gateway (`criarPix`, `identificarAviso`, `consultar`, `configurado`, `segredos`). Prontos: **Mercado Pago** (`MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` opcional) e **Woovi** (`WOOVI_APP_ID`). Gateway ativo em `configuracao.gateway_pix` (padrão `manual` = Pix da chave do bar, confirmação à mão).
- Segurança: o aviso (webhook, `POST /api/pagamentos/aviso/:gateway`, público) só identifica a cobrança; quem confirma é a CONSULTA ao gateway (status pago + valor igual ao cobrado). Confirmações são idempotentes. Gateway fora do ar → cai no Pix estático.
- `src/pagamentos/aviso.js` dá baixa por prefixo da referência: `cob-` pedido do app, `rec-` recarga, `ins-` inscrição do campeonato. Tabela `pix_externo` (migração 0023).
- Para integrar outro (Asaas, AbacatePay, Getnet, InfinitePay...): criar um objeto com o mesmo contrato, registrar em `GATEWAYS` e escrever o teste com `fetch` simulado (ver `test/gateways.test.js`). Nenhum fluxo do sistema precisa mudar.
- `src/dominio/comparativo.js` (taxas + simulador de custo) e tela `public/pagamentos.html` (gestão → "Pagamentos →"; módulo financeiro; só o superadmin troca o gateway). Taxas de fontes públicas e de comparadores, conferidas em nov/2026: confirmar na conta antes de decidir.
- Pendente: pagamento que chega depois do pedido vencer (a baixa é ignorada e a tela avisa para devolver); estorno automático; Getnet/Asaas/InfinitePay como adaptadores; tap to pay.

## Lista de compras pelo estoque
- Novo modo `dia = 'estoque'` em `calcularLista` (`/api/lista-compras?dia=estoque`, `POST /api/listas {dia:'estoque'}`): entra o item que acabou, que está no nível de alerta ou que não cobre nem até a próxima compra (recomendado de segunda); a quantidade leva até o maior recomendado (o de quinta). Independe do dia da semana. Lista guardada com `dia_compra = 'estoque'`.
- Botão "📦 Gerar pelo estoque" no app `/compras` (tela vazia e janela de gerar) e na lista da gestão. `sw.js` do compras no v5.

## Fila da sinuca (mesas, chamada e conduta)
- **Quem usa:** só cliente com cadastro (login do app). Página `/sinuca.html` (atalho 🎱 no app do cliente e no campeonato); equipe usa `/mesas.html` (módulo `campeonato`; atalho "Mesas e fila" na mesa do campeonato).
- **Fluxo:** cliente entra na fila (nome + localização) → quando uma mesa libera, o primeiro é **chamado** (push se houver VAPID; senão o app confere a cada 5 s, vibra e mostra aviso) → tem `chegada_min` (5) para tocar "Cheguei" → joga → "Terminei" libera e chama o próximo.
- **"Outro cliente avisa que terminou":** o próprio jogador libera na hora. Qualquer outro cliente (no bar) abre uma janela de 60 s; o jogador pode contestar ("Ainda jogando"); sem contestação a mesa libera. Dois clientes diferentes confirmando liberam na hora. Contestado = aviso falso (−25 pontos) e o autor perde o direito de avisar por 24 h enquanto estiver com menos de 80 pontos.
- **Localização:** entrar, "Cheguei" e avisar "terminou" exigem GPS dentro do raio do bar (padrão 120 m, precisão ≤150 m). A equipe marca o ponto do bar pelo celular em `/mesas.html` ("Usar minha localização como a do bar"). Sem ponto marcado a fila não abre (exceto modo teste). 3 tentativas de longe em 1 h = −10 pontos. A posição não é guardada, só a distância na entrada.
- **Conduta (começa em 100):** não apareceu −15; desistiu depois de chamado −10; aviso falso −25; terminou jogo +2; aviso confirmado +3. Com ≤60 pontos: bloqueio de 24 h e volta a 70 (3º bloqueio = 7 dias). Cliente vê só o nível (Ótima/Boa/Atenção/Bloqueado); equipe vê pontos, pode penalizar, perdoar e remover da fila.
- **Limites:** uma vaga por pessoa (índice único), fila de até 30, 5 entradas por hora por cliente.
- **Técnico:** migração `0024_sinuca`; `src/sinuca.js`; avanço por tempo é "preguiçoso" (roda a cada consulta, sem cron). Testes em `test/sinuca.test.js`.
- **Pendente:** definir a localização do bar em produção; push do "é a sua vez" depende dos segredos VAPID; vincular cliente de balcão à fila.

## Notas fiscais nas contas a pagar (entrada)
- Em **Financeiro → Contas a pagar**, cada conta tem o botão "🧾 Lançar NF": chave de acesso (44 números, validada pelo dígito verificador), número, série, emissão, CNPJ do fornecedor e arquivo (foto reduzida no celular ou PDF, até 900 KB).
- Colando a chave, número, série e CNPJ saem dela; o CNPJ informado tem que bater com o da chave. A mesma nota não entra em duas contas (índice único na chave).
- "Consultar na Receita Federal": dados cadastrais do CNPJ (razão social, situação) pela BrasilAPI. Se estiver fora do ar, o sistema segue normal.
- Migração `0025_nota_fiscal`; `src/dominio/fiscal.js`; testes em `test/notafiscal.test.js`.
- **Não faz ainda:** emitir nota (NFC-e/NF-e) nem baixar a nota do fornecedor direto da SEFAZ. Ver conversa sobre emissão: exige certificado digital A1, CSC da SEFAZ-RS e dados fiscais (NCM, CFOP, CSOSN) em cada produto.

## Emissão de NFC-e (pronta para ligar)
- **Estado:** tudo construído e testado com o emissor simulado; vem **desligado** (`fiscal_emissor = desligado`). Nada sai para a Receita/SEFAZ até configurar.
- **Peças:** migração `0026_fiscal` (NCM/CFOP/CSOSN/origem/unidade no produto; configuração; tabela `nota_emitida`); `src/dominio/nfce.js` (monta e valida a nota); `src/fiscal/emissores.js` (contrato + adaptador Focus NFe; outros emissores entram no mesmo molde); `src/fiscal.js` (rotas `/api/fiscal`, módulo financeiro); tela `/fiscal.html` ("Notas fiscais →" na gestão).
- **Regras:** só pedido pago; soma dos itens tem que bater com o total; item sem NCM/CFOP/CSOSN válido bloqueia antes de falar com o emissor e lista o produto; uma nota viva por pedido (emitir de novo devolve a mesma); rejeição guarda o motivo e libera nova tentativa; cancelamento exige justificativa de 15+ letras.
- **Para ligar (passo a passo):** 1) contratar emissor (Focus NFe) e cadastrar a empresa com certificado A1 e CSC da SEFAZ-RS; 2) `wrangler secret put FOCUSNFE_TOKEN`; 3) em `/fiscal.html`: emissor, CNPJ, NCM/CFOP/CSOSN padrão (confirmar com o contador); 4) emitir em **homologação**, conferir o DANFE; 5) trocar para produção.
- **Validar em homologação:** nomes de campos do payload e códigos de retorno do Focus foram montados pela documentação pública e ainda não foram exercitados contra a API real.
- **Ficou de fora:** emissão automática ao pagar (hoje o botão emite por número do pedido), NFC-e em contingência/offline, impressão do DANFE no balcão, NF-e (modelo 55) e NFS-e.

## Monitor de Pix (Pix direto na chave, sem gateway)
- **Problema:** com a chave Pix do bar sem gateway, o banco não avisa o sistema. O monitor resolve em duas partes: **receber o aviso** e **conciliar** com o que está esperando pagamento.
- **Receber o aviso:** `POST /api/pagamentos/aviso/pix-monitor` com cabeçalho `X-Pix-Segredo` (segredo `PIX_MONITOR_SECRET` no Cloudflare). Corpo: `{"texto": "<notificação do banco>"}` ou `{"valor", "pagador", "id"}`. Fontes possíveis: app encaminhador de notificações no celular do bar (só aceita texto de Pix **recebido**) ou a API Pix de um banco (adaptador futuro). Aviso repetido não duplica (id do Pix ou impressão digital).
- **Conciliar:** procura cobranças esperando Pix com **valor exatamente igual** (pedidos do app/balcão, recargas de saldo, inscrições do campeonato). Um Pix só paga uma cobrança. Aprovação automática vem **desligada**; ligada (só superadmin), aprova sozinha apenas se houver **uma única** cobrança com aquele valor e até o limite (R$ 200 padrão). Com duas ou mais, ou sem cobrança, vira "para decidir" na tela.
- **Tela:** `/pix.html` ("Monitor Pix →" na gestão): Pix recebidos com botão "Aprovar: <pedido>", cobranças esperando, lançamento manual (Pix visto no app do banco) e as instruções de ligação.
- **Cuidados:** o segredo funciona como senha (quem o tem forja pagamentos); valor diferente nunca é aprovado (devolver/ajustar à mão); pedido vencido antes do Pix não aprova sozinho.
- Migração `0027_pix_monitor`; `src/pixmonitor.js`; testes em `test/pixmonitor.test.js`.

## Manual do sistema
- **Botão "📖 Manual"** no topo da gestão abre `/manual.html`: manual com índice, busca e seção "Novidades e alterações". Imprime limpo (sem busca nem menu).
- **Fonte:** `docs/manual.md` (texto) + `docs/alteracoes.md` (uma linha datada por mudança). `npm run manual` gera `public/manual.html` (`scripts/gerar_manual.mjs`, conversor em `scripts/manual_lib.mjs`, sem dependências).
- **Não fica velho:** `test/manual.test.js` falha se `manual.html` não bate com a fonte, se uma tela de `public/` não é citada no manual ou se uma linha de `alteracoes.md` foge do formato. A regra também está no `CLAUDE.md`.

## iFood e 99Food (canais de venda)
- Pronto: pedidos das plataformas entram na Produção (origem "celular", cliente "iFood · Nome"), dão baixa no estoque pela ficha técnica, são aceitos na plataforma, avisam preparo/pronto/saiu e cancelam com estorno. Busca por cron a cada minuto e a cada 30 s na Produção. Tela `/canais.html`.
- Falta: validar nomes de campos com credenciais reais (iFood: loja de teste; 99Food: acesso Open Delivery de parceiro), comissão nos relatórios do financeiro, cardápio/preço/abrir-fechar loja pelo sistema.

## Convite automático por WhatsApp (izapia)
- Migração `0029_whatsapp` (fila `convite_whats`, `cliente.whats_recusou`, configuração `whats_*`); `src/whatsapp.js`; rotas em `/api/campeonato/gestao/whats*` e `.../modalidades/:id/convidar`; cartão em `/torneio.html`; testes em `test/whatsapp.test.js`.
- Envia por `POST api.izapia.com/api/v1/sessions/{sid}/messages/text` (Bearer). Segredos: `IZAPIA_API_KEY`, `IZAPIA_SID`. Cron de 1 minuto manda 4 por vez (padrão), teto 80 por dia, uma mensagem por cliente e por modalidade; 401/403 para tudo sem insistir.
- **Risco:** a izapia usa o protocolo do WhatsApp Web (não oficial): possível bloqueio do número. Alternativa oficial: WhatsApp Business Cloud API (modelos aprovados, custo por conversa).
- **Não validado contra a izapia real** (só o formato de envio da página pública; sem documentação de erros nem de webhook). Recusa hoje é pelo balcão: responder "SAIR" no WhatsApp ainda não é lido.
- **Consentimento (LGPD):** migração `0030_consentimento_whats` (`cliente.whats_aceite_em`, log `consentimento_whats`). Só entra na fila quem aceitou; o aceite é conferido de novo na hora do envio. Aceite opcional no cadastro (`whats: true`) e em `PUT /api/conta/whats`; recusa do balcão revoga e registra. Clientes que já existiam não têm aceite: ninguém recebe até aceitar no app (cartão "Convites por WhatsApp" em Minha conta).
- **Zapia (zapia.com):** é assistente pessoal de IA; não achei API para sistema enviar mensagens. ZapIA (zapia.business) é atendente de IA por WhatsApp, também sem API/disparo documentado. Seguimos com a izapia.

## Campeonato justo: score, níveis, séries e repescagem (2026-11-25)
- Migração `0031_campeonato_nivel` (modalidade: `formato`, `rep_vagas`, `rep_valor`, `rep_premio`, `rep_status`; partida: `rep_a`, `rep_b`, `grupo`; tabelas `recompra` e `jogador_score`). Lógica em `src/campeonato_nivel.js`; funções puras em `src/dominio/chaves.js` (`gerarChave` com modo `nivel` e vagas `REP:n`, `novoScore`, `nivelDoScore`, `calcularScores`, `dividirEmSeries`, `gruposRepescagem`). Testes em `test/campeonato_nivel.test.js`.
- Score é recalculado do zero a cada resultado (ordem de término dos jogos). Identidade: conta do cliente ou nome normalizado (balcão).
- Repescagem só para perdedores da 1ª rodada; vagas reservadas na 2ª rodada (pegam as folgas). Se não houver folgas suficientes, a vaga cai na 1ª rodada contra um jogador, que espera a repescagem.
- Prêmio agora soma os valores pagos de verdade (e as recompras, se configurado), em vez de taxa × pagos.
- Em aberto: recompra por Pix (hoje balcão ou saldo); repescagem para perdedores de fases além da 1ª; dupla eliminação completa.
