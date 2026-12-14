# Decisões

| Data | Decisão |
|---|---|
| 2026-11-23 | Tudo na Cloudflare: Workers (API + páginas), D1 (banco), Durable Objects (fila em tempo real). Substitui a sugestão inicial de Supabase. |
| 2026-11-23 | Maquininhas: 2× Ingenico AXIUM DX8000 (vermelhas). Adquirente provável: Getnet — confirmar. |
| 2026-11-23 | Estoque guardado em embalagens (garrafa, lata, kg); fichas na unidade do insumo (ml, g, un). Conversão pelo campo `conteudo`, como na planilha. |
| 2026-11-23 | Relatório do sistema de vendas importado por dia (um "pedido" de origem `relatorio`) até a POS própria existir. |
| 2026-11-23 | Escritas na API protegidas por senha única de gerente (`ADMIN_TOKEN`) até haver login por perfil (fase 3). |
| 2026-11-23 | Lista de compras vai para um **app no celular** (PWA em `/compras/`): marca item a item, ajusta quantidade/valor, finaliza → entra no estoque. Funciona offline e em vários celulares. Impressão na DX8000 vira opcional. |
| 2026-11-24 | Login por nome e senha (PBKDF2, sessão de 30 dias). O primeiro acesso cria o superadmin e exige `CODIGO_PRIMEIRO_ACESSO`, para quem achar o site antes não tomar o sistema. Um superadmin por vez; ele passa o cargo. Substitui a senha única de gerente. |
| 2026-11-30 | Confirmação de e-mail não bloqueia nada: login e pedidos seguem sem confirmação. Só mostra aviso (cartão na conta do cliente, faixa na equipe). "Esqueci a senha" segue igual. |
| 2026-11-24 | Deploy sem terminal: D1 criado pelo deploy e banco montado pelo próprio Worker no primeiro acesso (migrações + seed embutidos). Ficamos na Cloudflare em vez de migrar para a Vercel. |
| 2026-11-24 | Fotos: enviadas pela própria tela (não baixadas da internet pelo sistema, por causa de direitos de imagem), reduzidas no navegador e guardadas no D1 em base64. Sem R2 por enquanto; se passar de ~50 MB, migrar para R2. |
| 2026-12-06 | Jogos do Grêmio e do Inter: o gestor cadastra cada jogo à mão (escolha do dono), sem serviço pago de tabela de futebol. O gestor também escolhe quais feriados contam (guardados pelo nome). Véspera de feriado = o dia anterior a um feriado válido. |
| 2026-12-06 | Feriado, véspera de feriado e jogo aumentam a compra sozinhos, com percentual configurável pelo gestor (passo 25, de −100% a +200%). Padrão: +25% feriado, véspera e jogo; +50% Gre-Nal. Marcas no mesmo dia somam. |
| 2026-12-06 | Nenhum botão flutuante no sistema: o menu fica só na barra de cima, ☰ Menu no canto esquerdo, em todas as telas com login. Substitui o “☰ Menu” redondo e o 🎨 solto. |

## Em aberto
- Confirmar a adquirente das DX8000.
- Provedor de Pix/cartão para o app do celular.
- Logo do Mukifo (arquivo original ou print do @mukifopoa).
- Respostas sobre o hortifruti.

## Venda e app do cliente
- Comanda = linha em `pedido` (origem `balcao`); pedido do app = origem `celular` com número `C1`, `C2`… O "dia" vira às 6h (horário de Brasília).
- Pedido do app nasce `aguardando_pagamento` e só vira `recebido` quando a cobrança Pix é paga; `entregue` só pelo QR no balcão.
- Pix estático (BR Code) com valor e identificador do pedido: simples, sem provedor, mas a confirmação é manual até haver webhook. Aceitamos isso para ter um primeiro app funcionando sem credenciais.
- Não guardamos dados de cartão. Celular do cliente só para contato; IP guardado apenas como hash para limitar abuso.

## Trava de estoque
- Ingrediente nunca contado não trava (senão o bar não venderia nada antes da primeira contagem). Chave `travar_estoque` em `configuracao`.

## Financeiro e planilhas
- Importação tudo-ou-nada com prévia: erro em qualquer linha bloqueia a gravação inteira (evita dados pela metade numa reunião com os donos).
- Excel lido no navegador (SheetJS); o servidor só recebe linhas em JSON. Reduz peso no Worker e permite o mesmo validador para tudo.
- Fichas importadas substituem a ficha inteira do produto listado; compras passam pelo mesmo caminho de "registrar compra" (estoque e preço atualizam).
- Despesas e resultado são só do superadmin; caixa do turno é de qualquer usuário logado.

## Clientes e permissões
- Login do cliente separado do login da equipe (tabelas e cabeçalho `X-Sessao-Cliente` próprios).
- Pontos só depois de pago e únicos por pedido (índice único); nível usa pontos acumulados, saldo usa pontos atuais (para trocas futuras).
- Aviso de preparo é preso ao pedido (push por pedido), então funciona também para quem não tem conta.
- Permissões por módulo, aplicadas no servidor por prefixo de rota (`src/dominio/modulos.js`) e refletidas nas abas.
| 2026-11-26 | Atendente é `usuario.cargo = 'atendente'` com `papel = 'gerente'` (o CHECK de `papel` impede papel novo sem reconstruir a tabela). Padrão do atendente: Venda e Produção. |
| 2026-11-26 | Sessão da equipe: token Bearer para a API (como antes) + cookie HttpOnly `mk_equipe` só para a portaria das páginas (`src/portaria.js`, `run_worker_first`). A API não aceita o cookie (sem CSRF). |
| 2026-11-26 | Senha provisória (criada/redefinida pelo dono) obriga troca no primeiro acesso; senhas fracas (123456 etc.) recusadas como definitivas. Bloqueio de 15 min após 5 erros por nome ou 20 por IP. |
| 2026-11-26 | Demonstração desligada por padrão e somente leitura quando ligada. |
| 2026-11-26 | Desempenho: o D1 fica longe do Worker; `placement: smart` para rodar o Worker perto do banco; consultas em paralelo; GETs de polling não escrevem mais (pedidos vencidos expiram no cron e na hora de ler). Confirmar a região do D1 no painel (D1 → mukifo → Location); se o smart placement não ativar por pouco tráfego, trocar por `placement.region`. |
| 2026-11-26 | Cancelamento de pedido: histórico próprio (`cancelamento`), nunca apagado; módulo `cancelar` (não vem para atendente). |
| 2026-11-26 | "Pix recebido ✓" e confirmar recarga continuam no módulo Venda (o atendente usa no balcão); ficam na auditoria. |
| 2026-11-29 | Forma de trabalho: o Opus planeja e revisa; agentes Haiku executam. Consultas repetidas do app do cliente (pedidos e carteira) nunca se sobrepõem: a próxima só sai quando a anterior termina. |
| 2026-11-29 | "Excluir produto" = arquivar (`ativo = 0`) quando já foi vendido ou usado; apaga de vez só o que nunca foi usado. Arquivados podem ser restaurados. |
| 2026-11-29 | Módulos podem ser desligados para todo mundo, só pelo Dono (`configuracao.modulos_desligados`); nada é apagado. Desligar Venda não fecha o app do cliente (pendente decisão do dono). |
| 2026-11-29 | Promoção = preço promocional agendado no próprio produto (dias, horário, datas; menor preço vence; madrugada conta como o dia anterior). Produto-promoção com receita própria ganha "agenda" de quando aparece. Itens PROMO existentes só mudam após aprovação de `docs/promo-revisao.md`. |
| 2026-11-29 | Recuperação de senha da equipe por e-mail (não SMS). Gmail do bar via OAuth como envio principal; Brevo e Resend como reserva. Resposta neutra (não revela se o e-mail existe). Código de emergência do dono continua. |
| 2026-11-30 | Clientes entram só por e-mail (senha); celular vira contato opcional. Recuperação de senha do cliente só por e-mail. WhatsApp invertido (cliente manda a mensagem, sem custo de envio) anotado para upgrade. Contas antigas só com celular cadastram o e-mail na primeira entrada. |
| 2026-11-30 | Cobrança no celular (InfiniteTap): o retorno do app é aceito só com token de uso único criado por alguém logado para aquela cobrança (order_id conferido). Valor diferente ou venda já fechada não fecha sozinho: vai para conferência. Cada NSU fica registrado para o Dono conferir com o extrato do InfinitePay. |
| 2026-12-02 | App da sinuca (`/sinuca-app`): entra com Google (conta de cliente); o primeiro a entrar vira Diretor da sinuca (`configuracao.sinuca_diretor`) e usa a gestão da sinuca (campeonato e mesas) sem ver o resto; passa o cargo a qualquer cliente; WhatsApp em massa e local do bar ficam só com a equipe. |

## 2026-12-04 — Lote A
- Folga extra por confiança somada à folga geral: muito/razoável +0, pouco +15 p.p. (35%); NULL = razoável. Editável só pelo Dono.
- Prazo de entrega além da cobertura soma o consumo dos dias seguintes (dando a volta na semana) e mostra "pedir com X dias de antecedência".
- `insumo.fornecedor_id` continua sendo o principal; trocar o principal atualiza ele e `insumo_fornecedor` juntos.
| 2026-12-04 | UX: o menu é um botão flutuante “☰ Menu” em toda tela da equipe, com tudo aberto por categoria (referência: Saipos, só pela descrição do dono — não deu para ver a tela). Valentim autorizou fazer as 3 etapas do plano sem pedir aprovação; limites escolhidos por mim: KDS 10 min amarelo e 20 min vermelho, mesa longa 2 h, confirmação ao abrir mesa para todos, criar/tirar mesa só gerente e dono. Ajustáveis nas constantes `LIM_ATENCAO`, `LIM_ATRASO` e `LIM_MESA_LONGA`. |
| 2026-12-05 | Aviso de falta: "acabou" = saldo ≤ 0 em item já abastecido/contado; "vai faltar" = o consumo médio do dia da semana zera o saldo antes da próxima compra (segunda/quinta); "alerta" = nível definido em Níveis. Hoje conta como dia inteiro (pior caso). Sem aviso por push/WhatsApp ainda: só na tela. |
| 2026-12-05 | Perdas: motivos fixos (quebrou, venceu, derramou, erro de preparo, cortesia, outro); "fora do esperado" = perdas registradas + sumiço na contagem, em % do consumo teórico. **Referência de CMV provisória: 35%** (`CMV_REFERENCIA` em `src/perdas.js`) — o dono confirma o número. |
| 2026-12-06 | Promoções sugeridas só com dados reais: classificação por giro × margem (estrela, cavalo de batalha, quebra-cabeça, cão); desconto máximo mantém o custo em até **45%** do novo preço (`CMV_ALVO_PROMO`), de 5 em 5%, teto 30%; "calor" = previsão ≥ **28°** (`CALOR`); precisa de 14+ dias de venda. Só quem vê números recebe promoções e faturamento. O sistema sugere, o dono decide. |
| 2026-12-06 | Roda de capoeira: guardada **no aparelho, por pessoa** (sem ranking entre colegas ainda); a segunda (bar fechado) não quebra a sequência; o dia vira às 9h (turno). Cordas: Crua 1, Amarela 3, Laranja 7, Azul 14, Verde 30, Roxa 60, Marrom 100, Vermelha 200 dias. Versão do sistema em `src/versao.js` e `package.json` (0.3.0). |
| 2026-12-07 | Sugestões do Início ranqueadas por **lucro estimado** (não por venda). Promoção sugerida sempre com prazo (4 semanas) e, de preferência, só em horário/dia fraco; desconto o dia todo só se nem no pior caso perder dinheiro. O botão Implementar aplica direto (com confirmação e Desfazer); o servidor recalcula a sugestão, nunca confia em preço vindo da tela. |
| 2026-12-14 | Escala de funcionários: os avisos seguem a CLT com a EC 141/2026 (42h e duas folgas a partir de 16/12/2026; 40h a partir de 16/12/2027). O que fere a lei não salva sem confirmar; o dono pode desconsiderar a CLT no dia, na pessoa (Extra) ou na tela toda. Domingo: regra do comércio (1 a cada 3 semanas; mulher, 15 dias). Funcionários usa a mesma equipe das Atividades (`equipe_pessoa`). |
| 2026-12-14 | ☰ Menu: Caixa do dia e Clientes num item só; no celular o menu cabe sem rolar (colunas equilibradas e linhas que diminuem). |
