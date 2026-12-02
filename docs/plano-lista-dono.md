# Plano — lista do dono (MUKS End-to-End), 2026-12-02

Origem: lista "MUKS (End-to-End) — Salão" enviada pelo dono. Comparação com o código em 2026-12-01.
Forma de trabalho (pedido do dono): o Opus planeja e revisa; agentes Haiku executam, um lote por branch, cada lote num PR.
Regra fixa: `npm test` passando em todo lote; `src/dominio/estoque.js` só muda se o teste da planilha continuar igual.
Toda tela nova ou mudança: `docs/manual.md` + linha em `docs/alteracoes.md` + `npm run manual`. Migração nova → `npm run sql:embutir`.

Ordem: A → B → C → D. Dentro de cada lote, as partes numeradas podem ir em paralelo (branches `l<lote>-<parte>`), juntadas numa branch do lote.

---

## Lote A — Fornecedor e insumo (migração 0045)

**A1. Confiança e prazo de entrega**
- `fornecedor`: `confianca TEXT` (`muito` | `razoavel` | `pouco`, padrão NULL = razoável), `entrega_dias INTEGER` (dias entre pedir e chegar).
- `insumo`: `confianca TEXT` e `entrega_dias INTEGER` (NULL = herda do fornecedor principal).
- Estoque: folga extra por confiança, somada à folga geral (hoje 20%): muito = +0, razoável = +0, pouco = +15 p.p. (decisão 2: pouco confiável fica com 35%) (valores em `configuracao`, editáveis pelo Dono). NULL e razoável não mudam nada → o teste da planilha segue igual.
- Prazo: se `entrega_dias` passa da cobertura da compra (segunda cobre 2 dias, quinta 4), a lista avisa "pedir com X dias de antecedência" e soma o consumo dos dias extras ao mínimo.
- Telas: Fornecedores (dois campos novos, selo colorido 🟢🟡🔴), editar insumo (herdar / escolher).

**A2. Vários fornecedores por insumo**
- Tabela `insumo_fornecedor (insumo_id, fornecedor_id, principal INTEGER, PRIMARY KEY (insumo_id, fornecedor_id))`.
- Migração preenche com `insumo.fornecedor_id` (principal) e o texto de `outros_fornecedores` separado por `;`, casando nome sem acento/maiúscula; o que não casar fica no texto antigo.
- `insumo.fornecedor_id` continua sendo o principal (lista de compras e relatórios não mudam). Trocar o principal atualiza os dois.
- Tela do insumo: lista de fornecedores com ⭐ no principal, adicionar/remover.

**A3. Histórico de compras do insumo**
- `GET /api/insumos/:id/compras?meses=6` → compras do período (data, fornecedor, quantidade, valor pago, preço por embalagem), variação % de cada compra contra a anterior e do período inteiro (primeira × última), preço médio ponderado.
- Mais de 12 compras no período: agrupa por mês (quantidade somada, preço médio do mês, variação mês a mês); botão "ver todas".
- Tela: botão "📈 Histórico de compras" no insumo (Estoque e Fornecedores) com linha do tempo e um gráfico simples de preço.

Testes: migração dos fornecedores antigos, folga por confiança (planilha intacta com NULL), prazo maior que a cobertura, agrupamento por mês e variação %.

---

## Lote B — Atividades da pré-operação (migração 0046)

**B1. Cadastro**
- `atividade`: nome, `tipo` (`tarefa` | `producao`), `minutos` (tarefa fixa) ou `insumo_id` + `minutos_por_unidade` (produção: o tempo depende da quantidade do dia), `horario_limite` (HH:MM), `prioridade` (1 = primeiro), `dias` (ter–dom, como as promoções), `ativo`.
- `equipe_pessoa (id, nome, ativo)`: lista simples de nomes, cadastrada pelo gerente, sem login (decisão 1).
- `atividade_pessoa (atividade_id, pessoa_id)`: quem pode fazer (ex.: Limpar chão → Alemão, Vinícius, Charles). Vazio = qualquer um.
- Módulo novo `atividades` (ligável pelo Dono). Aba "Atividades da casa" na gestão.

**B2. Lista do dia e FEITO**
- `atividade_feita (id, atividade_id, dia, quantidade, feito_por, marcado_por, feito_em)`.
- Tela `/atividades.html` (celular, botões grandes): atividades de hoje em ordem de prioridade e limite, com tempo e quem pode; produção mostra a quantidade sugerida (a mesma da aba Produção da lista de compras). Tocar ✅ FEITO → escolhe quem fez → grava hora e pessoa.
- Produção marcada como feita dá entrada no estoque (movimento `producao`, referência `atividade-<id>`) e, se houver ficha de produção (C2), baixa os ingredientes.
- Atrasada (passou do limite e não feita) fica vermelha.

**B3. Horário de chegada**
- Cálculo (função pura em `src/dominio/atividades.js`): para o dia seguinte, soma o tempo de cada atividade, distribui entre as pessoas que podem fazer (maior prioridade primeiro, quem está mais livre pega) e volta a partir de cada horário limite. Resultado: horário de chegada por pessoa e o horário geral.
- Aparece no fechamento de caixa: "Amanhã: Vinícius 16:40, Alemão 17:20 (2 h 10 de pré-produção)". Também em Atividades → "Amanhã".
- Quem é da equipe: a lista de nomes (`equipe_pessoa`). Quem marca FEITO é quem está logado; quem fez é escolhido na lista.

Testes: distribuição com 1, 2 e 3 pessoas, atividade que só uma pessoa faz, produção com tempo por unidade, entrada no estoque ao marcar feito, refazer o FEITO não duplica estoque.

---

## Lote C — Cardápio e fichas (migração 0047)

**C1. Adicionais e opcionais**
- `grupo_opcional (id, nome, minimo, maximo)` (ex.: "Acompanhamento", escolha 1; "Adicionais", até 3).
- `opcional (grupo_id, produto_id, preco)`: liga um produto que já existe (Feijão, Batata frita a la, Ovo frito) com preço próprio no grupo (0 = incluso).
- `produto_grupo (produto_id, grupo_id, ordem)`: quais produtos oferecem o grupo.
- Pedido: o opcional entra como item filho (`item_pedido.pai_id`) com o produto ligado, então a baixa de estoque usa a ficha dele.
- Some sozinho quando o produto ligado for arquivado ou travado sem estoque (mesma trava de hoje). Opcional obrigatório (mínimo ≥ 1) sem nenhuma opção disponível tira o produto principal do cardápio.
- Telas: gestão (aba "Adicionais"), venda no balcão e app do cliente (janela de escolha ao tocar no produto). Canais iFood/99: fora deste lote.

**C2. Ficha de insumo produzido**
- `ficha_producao (insumo_id, ingrediente_id, quantidade, PRIMARY KEY (insumo_id, ingrediente_id))` + `insumo.rendimento` (quanto sai de uma receita, na unidade de estoque). Ex.: Xarope de açúcar 1 L = 500 g açúcar + 500 ml água.
- Produção registrada (lista de compras ou atividade) baixa os ingredientes proporcionalmente.
- Insumo produzido zerado trava os produtos que o usam (já funciona pela trava, com ficha).

**C3. Comida dos funcionários**
- `produto.interno INTEGER` (não aparece no cardápio, venda nem app).
- Botão "🍽️ Comida da equipe" na Produção/Atividades: escolhe o prato e a quantidade → baixa estoque, sem faturamento; entra no CMV como "consumo interno".

**C4. Margem de erro do tempo**
- `configuracao.espera_margem_min` = 0, 5, 10 ou 15 (gestão → Conta ou Produção). O tempo aparece como faixa: Caipirinha 5 min com margem 10 → "5 a 15 min" no app, na venda e no telão.

**C5. Tela de cardápio** — conferir em `gestao.html` (Produtos) se as categorias já ficam à esquerda (estreita) e os produtos à direita; ajustar se não.

Testes: opcional some com produto arquivado/sem estoque, baixa de estoque do filho, obrigatório sem opção, ficha de produção baixando ingredientes, interno fora do cardápio, faixa de tempo.

---

## Lote D — Pedidos e telas (migração 0048)

**D1. Tempo estimado de verdade**
- `configuracao.preparo_pessoas` (quantas pessoas preparando agora; ajustável na Produção com − e +).
- Estimativa do pedido = (tempo dos itens ainda não prontos à frente na fila + tempo do pedido) ÷ pessoas, multiplicado pelo fator de correção do dia (real ÷ estimado dos últimos 10 pedidos prontos, entre 0,5 e 2). Cada pedido marcado pronto atualiza o fator, então atraso ou adiantamento corrige os próximos sem virar bola de neve.
- Vale para o app (tempo real) e para o balcão (impresso na hora). Função pura em `public/espera.js`, testada.

**D2. Telão**
- `/telao.html` público (TV do bar, igual ao `placar.html?tv=1`): colunas "Preparando" e "Pronto — retire!" com os números, som curto quando um número fica pronto, some 3 min depois de retirado.

**D3. Impressão por setor**
- `produto.setor` (ex.: `cervejas`, `drinks`, `cozinha`; padrão pela categoria) e `setor` em `configuracao` (nome e qual impressora).
- As impressoras são Bluetooth / maquininha (decisão 3). O navegador não imprime sozinho em Bluetooth, então:
  - **Caminho principal (já no lote D):** um celular ou tablet Android em cada setor, pareado com a impressora Bluetooth, com o app gratuito **RawBT** (recebe o cupom em ESC/POS e imprime). A página `/impressao.html?setor=drinks` fica aberta nele, busca os itens novos do setor a cada poucos segundos e manda cada cupom ao RawBT. Cupom 58 mm com número do pedido, itens e opcionais; marca como impresso (não repete se recarregar).
  - **Impressora da própria DX8000:** só pelo app POS (fase 3), que usa o SDK da Ingenico. Fica fora deste lote.
  - Antes de codar: confirmar marca/modelo das impressoras e testar uma impressão de R$ 0 pelo RawBT.
- O caixa também imprime o comprovante com número e tempo estimado (D1).
- Ver a decisão 3.

**D4. Relatório por hora separado por dia**
- Desempenho: com período de mais de 1 dia, tabela hora × dia (faturamento e itens) além do total por hora; exportar no Excel.

Testes: estimativa com 1 e 2 pessoas, fator de correção, telão sem dados privados (só número e etapa), fila de impressão por setor sem repetir, relatório com 3 dias.

---

## Decisões do dono (2026-12-02)
1. **Equipe das atividades**: lista simples de nomes, sem login.
2. **Folga por confiança**: pouco confiável = +15 pontos (35%); muito confiável e razoável seguem em 20%.
3. **Impressoras**: Bluetooth / maquininha → RawBT num Android por setor; DX8000 só no app POS.
4. **Telão**: aparelho ainda não definido. A página funciona em qualquer navegador (Smart TV, TV box ou computador); escolher depois.
