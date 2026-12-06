# Muquifo System: medidor de mesquinhez e ajustes (conversa por voz, 06/12/2026)

Data: 06/12/2026

## 1. Medidor de mesquinhez do cliente (ideia nova)

- Ferramenta que dá uma nota de "mesquinhez" para cada cliente.
- A nota considera quanto o cliente consome de cada produto e se esse produto estava em promoção na hora da compra.
- Há um nível chamado "caramelo". Ainda não está definido se é o nome do nível mais mesquinho.

### Sistema de pontos

- 1 real gasto = 1 ponto.
- A base é o gasto total (faturamento) do cliente, não a quantidade de pedidos.
- Atendente vê "pontos", com um jeito de jogo (gamificação). Assim ele não pensa "gastou 10 mil reais".
- Gerente vê o valor em reais (faturamento).
- O rótulo exibido é configurável, porque é questão de gosto.

### Em aberto

- Os níveis de mesquinhez e a nota de cada um.
- A regra da promoção: a mesquinhez entra como desconto sobre os pontos, ou fica separada dos pontos de gasto?
- Se é para loja real (mercado ou e-commerce) ou projeto de brincadeira.
- De onde vêm os dados de compras (planilha, banco) ou se começamos com dados de exemplo.

## 2. Tarefas e produções

### Nova atividade

- Mudar a prioridade para as opções Alta, Média e Baixa. Falta saber qual item da tela recebe essa mudança.
- A lista de produtos precisa ficar em ordem alfabética.
- Produto com acento conta pela letra base. Exemplo: "Água" fica junto do A.

## 3. Véspera de feriado (página inicial e compras)

Regra dita pelo dono: feriado no dia seguinte costuma dar dia de alto movimento.

- **Histórico na página inicial** (últimos 3, 6, 8 e 12 dias iguais da semana): quando o dia seguinte foi feriado, o dia aparece normal, com a etiqueta "antecessor a um feriado" embaixo. Serve para explicar, por exemplo, que a quinta bombou porque a sexta era feriado. O dia não é marcado como feriado.
- **Cards de previsão do clima (3 iniciais):** mostram se o dia é feriado ou não. O dono hesitou aqui; confirmar se vale também a etiqueta de véspera.
- **Aviso de compra:** com um dia de antecedência, avisar na lista de compras. Exemplo: na terça, "quarta é feriado" (ou na quarta, "quinta é feriado"), para preparar um dia de alto movimento. Em 06/12 o dono falou "um dia antes"; ainda não ficou claro se o aviso sai só na véspera ou também na compra anterior (segunda e quinta são os dias de compra).
- Já existe `src/dominio/feriados.js` (calendário nacional, Páscoa e Porto Alegre/RS) e `fatores` de feriado em `src/dominio/estoque.js`.

## 4. Pendências do projeto


- Módulo hortifruti (fase 6): o roteiro está em `docs/roteiro.md` e as perguntas em `docs/hortifruti-perguntas.md`, aguardando respostas do dono.
- A sessão ainda não tem GitHub conectado: o envio da branch `prioridade-alfabetica` depende disso.
- Repositório: valentimarr-bit/mukifosystem.
