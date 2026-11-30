# Roteiro de implementação

Cada fase só termina quando passa no critério. A planilha só é desligada no fim. Legenda: ✅ feito · 🟡 parcial · ⏳ esperando informação ou terceiro · ⬜ não começou.
Atualizado em 29/11/2026.

> **Atenção:** o PR #9 (branch `seguranca`) reúne tudo da última semana e **só vale no ar depois do merge**.

| # | Fase | Situação | O que já existe | O que falta para passar |
|---|---|---|---|---|
| 1 | Repositório + deploy na Cloudflare | ✅ | Site no ar, banco monta sozinho, deploy automático pelo GitHub | — |
| 2 | Banco D1 + importação | 🟡 | Planilha carregada (78 insumos, produtos, fichas), importação do relatório diário | Conferir mínimos/CMV contra a planilha com dados reais; importar extrato Getnet |
| 3 | Venda no balcão | 🟡 | Tela de venda, comandas, dividir conta por cobrança, maquininha por cobrança, baixa por ficha, trava de estoque, combos, leitura de QR quase instantânea, cancelamento de pedido com histórico | **App Android na DX8000** (deeplink Getnet, sem digitar valor); **modo offline**; 1 semana em paralelo com a planilha sem diferença de estoque |
| 4 | Estoque, perdas, contagem e compras no celular | 🟡 | Estoque, alertas, recomendado, lista de compras no celular, fotos, editar produtos | **1ª contagem completa** (estoque hoje zerado); 2 ciclos de segunda/quinta comprando pelo app |
| 5 | Painel de desempenho | 🟡 | Faturamento, ticket, margem, pico, mix, pagamentos, perdas | CMV real × teórico, cobertura de estoque em dias, ruptura; "10 itens que mais perdem dinheiro" |
| 6 | Hortifruti | ⏳ | Perguntas em `hortifruti-perguntas.md` | Suas respostas; fator de limpeza por item |
| 7 | Pedidos pelo celular | 🟡 | App do cliente com vários pedidos ao mesmo tempo, botão voltar do celular, Pix com valor exato, QR de uso único, senha esquecida por WhatsApp/e-mail | **Conta/banco do Pix** para confirmação automática; fotos; piloto numa ter/qua e numa sex/sáb |
| 8 | Fechamento de caixa por turno | ✅ | `caixa_fechamento` no módulo financeiro | Usar nas noites do piloto |
| 9 | Financeiro | 🟡 | Módulo pronto | Alimentar: despesas, contas a pagar, taxas (bruto × líquido), recebíveis, fluxo de caixa, resultado do mês |
| 10 | Modo offline (PWA) | ⬜ | Só a lista de compras é PWA | Venda e app do cliente com internet ruim; fila de envio |
| 11 | Integrações de pagamento | ⏳ | Estrutura pronta, webhook com assinatura, monitor de Pix | Proposta e SDK da Getnet; provedor Pix com aviso automático |
| 12 | Nota fiscal | 🟡 | Emissão manual pronta | Emitir sozinha ao pagar; contingência sem internet |
| 13 | **Segurança e acessos** | ✅ (no PR #9) | Logins de dono/gerente/atendente, módulos por login, página de gestão protegida, troca de senha obrigatória, limite de tentativas | Merge; criar logins (Conta → "Criar logins iniciais"); trocar o código de recuperação |
| 14 | **Velocidade** | 🟡 (no PR #9) | Menos idas ao banco, cache do cardápio, QR em ~57 ms local | Medir em produção; conferir região do D1; `cliente.html` (fotos.js, polling) |
| 15 | Desligar a planilha | ⬜ | — | Planilha vira só exportação, após 1 semana sem diferença |

## Próximos passos (ordem sugerida)
1. **Você:** merge do PR #9; depois criar os logins e trocar o código de recuperação.
2. **Você:** 1ª contagem completa do estoque.
3. **Você:** responder `perguntas-pagamentos.md` (conta Pix, banco) e pedir proposta/SDK à Getnet; responder `hortifruti-perguntas.md`.
4. **Você:** fotos dos produtos e chave Pix em Conta; configurar `IZAPIA_API_KEY`/`IZAPIA_SID` (ou `RESEND_API_KEY`) para o código de senha.
5. **Eu:** app Android da DX8000 (fase 3) quando a Getnet liberar.
6. **Eu:** modo offline (fase 10); CMV real e cobertura (fase 5); Pix automático (fase 11); nota automática (fase 12).
7. **Piloto** em duas noites; depois desligar a planilha.

## Módulo Entrega: mesa marcada pelo QR do cliente — proposta (aguarda aprovação)
- **Objetivo:** saber para onde levar o pedido. O cliente escaneia o QR colado na mesa ou no balcão e o pedido já sai marcado com o local.
- **Quem escaneia:** o cliente, com o app do cliente (fase 7, `cliente.html`). Não é o garçom.
- **Como fica:** cada local tem um QR com o código dele (ex.: `MESA 7`, `BALCAO`). Ao escanear, o app abre já com esse local preenchido e grava em `pedido.mesa` do pedido do app. Quem não tiver mesa pode escolher balcão.
- **Onde aparece:** a fila do balcão e a tela de entrega mostram o local em destaque, para o garçom ou quem entrega levar o pedido certo.
- **Módulo:** `Entrega` em `src/dominio/modulos.js`, ligável e desligável só pelo Dono, como os demais.
- **Planta do salão:** tela para desenhar as mesas do restaurante (arrastar, redimensionar, dar nome ou número a cada mesa e balcão). A planta fica salva no banco e o cliente a vê no app para escolher o local.
- **QR por mesa:** cada mesa desenhada recebe um QR próprio, vinculado a ela. A tela mostra o QR de cada mesa para impressão, e o código não muda ao redesenhar a planta.
- **Pré-requisitos:** nova migração com as tabelas de mesa (posição, tamanho, nome) e de layout; campo de local no app do cliente; fila mostrando o local.
- **Perguntas abertas:** o cliente pode trocar de mesa depois de pedir? Entrega em outro endereço (delivery) entra nesse módulo ou fica para depois? Quantos locais o salão tem (para dimensionar a planta)?

## Ideias fora do roteiro (a decidir)
- **Compras:** previsão do tempo ajustando a lista (Open-Meteo); pedido aos fornecedores por WhatsApp; carrinho montado no Zaffari/Bourbon (link VTEX); nota da compra dando entrada no estoque.
- **Bar:** taxa de serviço e comissão do garçom; couvert/consumação mínima; bloqueio na saída; fiado com limite.
- **Para vender a outros bares:** várias lojas; modo evento; saldo pré-pago.
- **Serviço de QR gravado a laser (a decidir):** gravar o QR da mesa em madeira, acrílico ou metal, para durar mais que papel plastificado. Pode ser vendido como serviço à parte para outros bares que usarem o módulo Entrega, ou ficar como opção de compra dentro do próprio módulo. Precisa de definir o material, o prazo de entrega e o preço antes de decidir.

### Proposta comercial: QR gravado a laser (rascunho, valores a definir)
- **O que o cliente recebe:** QR da mesa gravado a laser no material escolhido, com o código da mesa, pronto para colar ou fixar.
- **Materiais e preço:** madeira, acrílico ou metal, com preço por unidade e pacote por quantidade. Valores a definir.
- **Prazo de entrega:** a definir, com data a partir do pedido e da confirmação da planta.
- **Como pede:** pela tela de Entrega, a partir da planta do salão, com a quantidade de mesas e o material.
- **Quem atende:** a definir (fornecedor próprio ou terceirizado).
- **Condições de pagamento e garantia:** a definir.

### Upgrade: celular verificado por WhatsApp (grátis) — feito (falta ligar)
- Feito em 2026-11-30 (`src/whats_confirmar.js`, migração 0042): ver o manual, seção 13. Falta ligar: número dedicado, app na Meta e os três segredos (`WHATSAPP_NUMERO`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`).
- Hoje o cliente cadastra só o e-mail (decisão de 2026-11-30). Para confirmar o celular sem custo, o app mostra o botão **"Confirmar pelo WhatsApp"**, que abre `wa.me/<número do bar>?text=MUKIFO <código>`. É o cliente que **envia** a mensagem; o sistema a recebe pela API oficial de WhatsApp Cloud (webhook). Receber é grátis e o bar não envia nada, então não há custo por mensagem.
- Precisa de um número dedicado do bar (chip pré-pago) e de uma conta gratuita de desenvolvedor na Meta.
- O mesmo fluxo serve para recuperar a senha.
- Descartados por custo: Izapia e templates de OTP da Meta (enviar código é pago; desde 01/10/2026 até respostas de atendimento são pagas).
- **Perguntas abertas:** gerente vê o telefone completo do cliente ou mascarado?
