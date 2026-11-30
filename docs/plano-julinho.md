# Plano — pedidos do Julinho (29/11/2026)

Origem: resumo das conversas de WhatsApp de 24–26/11 (PDF "O que o Julinho apontou"). Decisões do dono em 29/11.

| # | Pedido | Decisão | Branch |
|---|---|---|---|
| 1 | Não dá para excluir produto | **Arquivar**: some do cardápio, listas e venda; fica no histórico e no CMV; botão "Restaurar". Apagar de vez só se o produto nunca foi vendido nem usado. | `j-produto` |
| 2 | Fotos dentro do editar | Foto do produto (ver, trocar, tirar) dentro do "Editar produto". A aba Fotos continua para envio em lote. | `j-produto` |
| 3 | Tirar combos | **Todos os módulos podem ser ligados/desligados, só pelo Dono (superadmin).** Módulo desligado some para todo mundo (abas, menu, início) e a API recusa. Combos pode ser desligado assim. | `j-modulos` |
| 4 | Agendar promoções | Preço promocional no próprio produto: preço, dias da semana, horário (pode virar a meia-noite) e datas de início/fim opcionais. Cardápio do cliente, venda e canais usam o preço da hora (America/Sao_Paulo). | `j-promocao` (depois de `j-produto`) |
| 5 | Itens "PROMO" duplicados | Lista em `docs/promo-revisao.md`: quais viram promoção do produto normal e quais continuam produto próprio (receita diferente). **Só muda depois da aprovação do dono.** | `j-promo-lista` |
| 6 | Seta para voltar | Já resolvido no PR #9 ("← Início" no topo de todas as telas). | — |
| 7 | KDS × comandas, nota fiscal à parte, trocar o Navi | Ficam no roteiro (ideias), sem código agora. | — |

Ordem: 1+2, 3 e 5 em paralelo; 4 depois de 1+2 (mexe na mesma tela). Tudo junta na branch `julinho` e vira um PR.
