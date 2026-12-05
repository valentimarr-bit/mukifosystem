# Plano de melhoria de UX — KDS, BALCÃO e Salão

Feito em 2026-12-04, lendo o código das três telas (`public/producao.html`, `public/venda.html`, `public/salao.html`) com as regras de uma auditoria de UX (heurísticas de Nielsen + boas práticas de toque no celular). **Nada foi alterado no código ainda: este plano espera aprovação** (regra do `CLAUDE.md`).

Quem usa: equipe com pouca experiência com tecnologia, no celular, com a mão molhada ou ocupada, em bar escuro e barulhento. Por isso: botão grande, palavra do dia a dia, nada escondido, erro que explica o que fazer.

## O que achei (por tela)

### KDS (cozinha/bar)
| # | Problema | Por que atrapalha |
|---|---|---|
| K1 | O botão "Pronto — desfazer" usa a classe `.btn.sec`, que **não existe** no CSS do KDS. Fica igual ao botão principal. | Dá para desfazer sem querer; ninguém distingue "marcar" de "desfazer". |
| K2 | Atraso só pinta o número de minutos de vermelho (≥ 10 min). O cartão continua igual. | Em tela cheia, de longe, o pedido atrasado não salta aos olhos. |
| K3 | Fila fixa na ordem que vem do servidor. | O mais antigo deveria ficar sempre em cima. |
| K4 | Dois níveis de botão: "✔ Item pronto" em cada item e "✔ Pronto" no pedido. | Confunde: o que cada um avisa ao cliente? |
| K5 | O aviso sonoro (`AudioContext`) só toca depois de um toque na tela; o botão diz "🔔 Som: ligado" mesmo mudo. | Pedido novo chega e ninguém ouve. |
| K6 | Cabeçalho com 5 controles; no celular quebra em duas ou três linhas e o título das colunas (`top:72px` fixo) passa a ficar por cima do cabeçalho. | Parte da tela some atrás de outra. |
| K7 | Mensagem de aviso fixa embaixo, cobre os botões por 3,5 s. | Quem tocou "Pronto" não consegue tocar no próximo. |

### BALCÃO
| # | Problema | Por que atrapalha |
|---|---|---|
| B1 | No celular, o painel do pedido fica colado embaixo, mas com muitos itens ele rola por dentro e o botão **Cobrar** sai da vista. | O botão mais importante some. |
| B2 | O aviso (`#msg`) é fixo embaixo, no mesmo lugar do painel e do Cobrar, por 5 s (15 s no troco). | Cobre o botão Cobrar logo depois de vender. |
| B3 | O botão do diálogo de cobrança diz só "Cobrar". | Não confirma quanto nem como (ex.: "Cobrar R$ 42,00 no Pix"). |
| B4 | Botões − e + sem texto para leitor de tela; nenhum realce de foco no teclado. | Acessibilidade; também ajuda quem usa leitor USB/teclado no balcão. |
| B5 | O produto tocado não mostra quantas unidades já estão no pedido. | Para saber, é preciso olhar o painel. |
| B6 | Vindo do Salão (`?comanda=`), não há botão "← Voltar ao Salão". | A pessoa se perde; só volta pelo menu. |
| B7 | "Descartar pedido" fica logo abaixo de "Cobrar", com a mesma largura. | Risco de toque errado (já tem `confirm`, mas o nativo é pequeno e feio). |
| B8 | Produto esgotado usa só opacidade 0,4. | Texto cinza fraco; o selo "ESGOTADO" é pequeno. |

### Salão
| # | Problema | Por que atrapalha |
|---|---|---|
| S1 | Tocar numa mesa livre **abre a conta na hora** e já pula para o BALCÃO. | Toque errado deixa uma conta aberta vazia. |
| S2 | "⚙️ Cuidar das mesas" aparece para todo mundo, inclusive garçom. | Quem não deve criar/tirar mesa vê o botão. |
| S3 | Não dá para ver só as mesas ocupadas; a ordem é a do cadastro. | Em noite cheia, procurar a mesa custa tempo. |
| S4 | Mesa ocupada há muito tempo não ganha destaque. | O gerente não percebe a mesa parada há horas. |
| S5 | Seis botões de ação no mesmo nível (lançar/cobrar, dividir, imprimir, trocar, juntar, garçom). | O mais usado (lançar/cobrar) é o único destacado — bom — mas "Juntar" e "Trocar" são raros e ocupam o mesmo espaço. |

### Em todas
- Nenhum `aria-live` nos avisos; leitor de tela não anuncia nada.
- Animação `pisca` (KDS) ignora `prefers-reduced-motion`.
- Estilos repetidos em cada arquivo (cabeçalho, botão, aviso). Cada correção precisa ser feita três vezes.

## Plano em 3 etapas (uma por vez, com teste e seu OK entre elas)

### Etapa 1 — Corrigir o que está errado ou perigoso (pequena, ~1 dia)
Só defeitos; não muda o jeito de usar.
- K1: definir `.btn.sec` no KDS (contorno, sem fundo) para o "desfazer".
- B2 e K7: avisos vão para o **alto** da tela (abaixo do cabeçalho), nunca sobre os botões; com `role="status"` e `aria-live="polite"`.
- B1: no celular, o painel do BALCÃO ganha uma **barra fixa** só com "total + Cobrar"; a lista de itens rola por cima.
- K5: no KDS, se o navegador ainda bloqueia o som, o botão passa a dizer "🔇 Toque aqui para ligar o som" e vira "🔔 Som ligado" depois do primeiro toque.
- K6: o título das colunas passa a usar a altura real do cabeçalho (variável CSS medida por script), não `72px`.
- B3: botão de cobrança com o valor e a forma: "Cobrar R$ 42,00 no Pix".
- Acessibilidade mínima: `aria-label` nos − e +; realce de foco visível; `prefers-reduced-motion` desliga a animação.
- **Pronto quando:** testes existentes passam; teste novo confere que não existe classe usada sem definição nas três telas; checagem manual no celular (Chrome, 360 px de largura) das 6 situações acima.

### Etapa 2 — Deixar óbvio o que fazer (média, ~2 dias)
- K2 e K3: no KDS, ordenar do mais antigo para o mais novo; passou de 10 min a borda do cartão fica vermelha, de 20 min o cartão inteiro pisca devagar (respeitando `prefers-reduced-motion`). Os limites ficam em constantes no topo do arquivo.
- K4: textos explícitos. Botão do item: "✔ Item pronto". Botão do pedido: "✔ Tudo pronto — avisar cliente". Dica de uma linha no topo da coluna "Em produção".
- B5: contador no canto de cada produto ("×2") quando já está no pedido.
- B6: vindo do Salão, mostrar "← Voltar ao Salão" no BALCÃO.
- B7: "Descartar pedido" vira botão pequeno de texto, e a confirmação passa a ser um quadro do próprio sistema (botões grandes "Descartar"/"Voltar") no lugar do `confirm` do navegador.
- B8: esgotado com fundo listrado, texto "ESGOTADO" em tamanho normal e cor com contraste mínimo 4,5:1.
- S1: tocar mesa livre abre um quadro "Abrir a Mesa 4?" com **Abrir** / **Voltar**.
- S2: "Cuidar das mesas" só para gerente/superadmin (mesma checagem que já existe para cancelar no KDS).
- **Pronto quando:** teste novo para a ordenação e para os limites de atraso; teste de que o garçom não vê "Cuidar das mesas"; revisão em aparelho real.

### Etapa 3 — Ganhar tempo em noite cheia (maior, ~2 dias, depende da sua resposta)
- S3: filtro de 3 botões no Salão: **Todas · Ocupadas · Livres**, lembrado no aparelho.
- S4: mesa ocupada há mais de 2 h ganha selo "⏱ parada há 2 h 10 min" (limite configurável em Gestão).
- S5: no quadro da mesa, "Trocar" e "Juntar" vão para "Mais…".
- Estilos comuns (cabeçalho, botões, aviso, quadro de confirmação) extraídos para `public/ui.css`, usados pelas três telas e depois pelas outras. Reduz o risco de uma correção ficar só em uma tela.
- **Pronto quando:** as três telas carregam `ui.css`; o visual dos temas existentes não muda (conferir os 3 temas); testes passando.

## Como saber se ficou bom

Antes e depois de cada etapa, no celular do bar, com 3 pessoas da equipe, cronometrar:
1. KDS: marcar um pedido como pronto (da tela de fila até o aviso).
2. BALCÃO: vender 2 drinks e cobrar no Pix (do primeiro toque até "Recebido").
3. Salão: abrir uma mesa, lançar um item e voltar à lista de mesas.

Critérios: **nenhum toque errado** nas três tarefas e tempo igual ou menor que o de hoje. Anotar o resultado em `docs/andamento.md`.

## O que preciso de você
1. Aprovar (ou cortar) as etapas. Sugiro começar só pela **Etapa 1**.
2. Garçom pode abrir mesa livre sem confirmação (hoje pode)? A Etapa 2 (S1) pede confirmação para todos.
3. Limite de atraso no KDS: 10 min amarelo e 20 min vermelho está bom para o bar?
4. Mesa parada: qual tempo você quer destacar (2 h)?

## Fora do plano (de propósito)
- Telas do cliente (`cliente.html`, `campeonato.html`): outra auditoria depois.
- Menu expansível: já está no PR #53.
- Nenhuma skill externa foi instalada; só usei as ideias de auditoria (heurísticas de Nielsen, toque, contraste, foco, `aria-live`).
