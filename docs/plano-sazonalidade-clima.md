# Plano — sazonalidade e previsão do tempo na lista de compras

Status: **aguardando aprovação do dono** (30/11/2026).

## O que existe hoje
- Mínimo = média de consumo dos dias cobertos × (1 + folga 20%). A média usa **todo** o histórico de vendas.
- Já existe o padrão da semana: sexta = sábado; ter/qua/qui/dom ≈ 1/3 de sábado.
- Histórico real só começa em 20/10/2026, ou seja, ~6 semanas. **Não dá para medir sazonalidade do ano ainda** (verão × inverno, Carnaval, Réveillon).
- A ideia de usar só as últimas 8 semanas foi **suspensa**: para comparar com o mesmo período do ano passado, o histórico todo precisa ficar.

## Proposta

### 1. Sazonalidade (ajuste por época)
- **Calendário de datas especiais** na gestão: o dono cadastra a data (ex.: Réveillon, Carnaval, feriado, jogo do Grenal, evento na rua) e quanto ela muda o movimento (+30%, −50%…). Vem com os feriados nacionais e de Porto Alegre já marcados, mas sem percentual: quem decide é o dono.
- **Ajuste por mês**, editável (começa em 0% em todos os meses). Serve, por exemplo, para dizer "dezembro e janeiro +20%".
- **Quando tiver 1 ano de vendas**, o sistema passa a sugerir sozinho o ajuste do mês e das datas, comparando com as mesmas semanas do ano anterior. O dono aceita ou muda.

### 2. Previsão do tempo
- O sistema busca a previsão de Porto Alegre (máx., mín., chuva) para os dias que a compra cobre: segunda cobre ter+qua, quinta cobre qui→dom.
- **Regras simples e editáveis**, no começo com valores conservadores, por exemplo:
  - Calor (máx. ≥ 30 °C): +15% em cerveja, gelo, drinks e água.
  - Frio (máx. ≤ 15 °C): −10% em cerveja e gelo.
  - Chuva forte (≥ 10 mm): −20% no movimento do dia.
- O clima de cada dia vendido também fica guardado. Com alguns meses de dados, o sistema mostra o quanto o calor e a chuva realmente mexeram nas vendas do Mukifo e sugere trocar os percentuais.
- O gelo é produção própria e continua fora da lista de compras, mas a tela de produção pode mostrar o aviso "calor: faça mais gelo".

### 3. Indicadores na tela de compras (`/compras/` e gestão)
- No topo: a previsão dos dias cobertos (☀️ 32° / 🌧 12 mm) e as datas especiais do período.
- Em cada item: a quantidade sugerida e o motivo, em palavras simples. Exemplo: "Sáb 32 °C: +15% · Feriado: +20%".
- Gráfico pequeno: vendas por semana do item, com a linha do mesmo período do ano anterior quando existir.

### 4. Regras que não mudam
- A conta base (média × folga, arredondamentos) continua igual e o `npm test` continua batendo com a planilha.
- Os ajustes entram como um multiplicador por dia, aplicado **depois** da média, e aparecem separados.
- Sem previsão (fonte fora do ar), a lista sai exatamente como hoje, com o aviso "sem previsão do tempo".

## Fonte da previsão (decisão do dono)
| Opção | Custo | Observação |
|:--|:--|:--|
| INMET (governo) | grátis | Previsão oficial por município. **A confirmar** antes de codar: endereço da API, estabilidade e termos. |
| OpenWeather (plano grátis) | grátis até o limite | Exige criar conta e chave (vai como segredo na Cloudflare). **A confirmar** nos termos se o plano grátis permite uso comercial. |
| Open-Meteo | grátis só para uso **não comercial** | Para o bar, que é comercial, precisaria do plano pago. |

Recomendação: confirmar os termos e escolher uma fonte **gratuita que permita uso comercial**, deixando a outra de reserva. São poucas consultas por dia, em cache de 3 horas.

## Fases
1. Guardar o clima de cada dia e mostrar a previsão na tela de compras (só informação).
2. Regras de clima e calendário de datas aplicados na sugestão, com o motivo em cada item.
3. Sugestão automática de percentuais a partir do histórico (depois de alguns meses de dados).
