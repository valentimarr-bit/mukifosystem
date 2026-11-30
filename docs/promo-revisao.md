# Promoções: revisão da lista de produtos

Aprovado pelo dono em 29/11/2026: os 6 itens viraram promoção pausada no produto normal (ligar e marcar dias no Editar); os demais continuam.

Esta lista mostra os produtos que têm "PROMO" no nome (e os "KIT", que o sistema junta na mesma categoria, "Promoções e kits"). Para cada um, diz qual produto normal ele copia, se a receita é a mesma e qual seria a proposta. **Nada muda no sistema até o dono aprovar.**

Como ler a coluna "Receita igual?": "igual" quer dizer mesmos insumos e mesmas quantidades na ficha técnica. Se não for igual, a diferença está descrita na própria célula.

| Produto | Preço | Produto normal correspondente | Preço normal | Receita igual? | Vendas no período | Proposta |
|---|---|---|---|---|---|---|
| PROMO CAIPIRINHA DOSE DUPLA | R$ 20 | CAIPIRINHA CACHAÇA | R$ 20 | não: dose dupla leva 100 ml de cachaça Ypióca em vez de 50 ml; 0,25 kg de limão em vez de 0,125 kg; 100 ml de xarope em vez de 50 ml; 2 copos de 400 ml em vez de 1 | 173 | Continua produto próprio |
| CAIPA COPÃO PROMO | R$ 25 | — | — | não: copão leva 100 ml de cachaça Velho Barreiro e copo de 700 ml; não há um drink normal com essa receita | 71 | Continua produto próprio |
| PROMO HEINEKEN 600ML | R$ 35 | HEINEKEN 600ML | R$ 18 | não: a promoção leva 2 garrafas; o normal leva 1 | 6 | Continua produto próprio |
| PROMO HEINEKEN LATÃO | R$ 35 | HEINEKEN LATA 473ML | R$ 14 | não: a promoção leva 3 latões; o normal leva 1 | 7 | Continua produto próprio |
| PROMO HEINEKEN LONGNECK | R$ 35 | HEINEKEN LONG NECK 330ML | R$ 14 | não: a promoção leva 3 long necks; o normal leva 1 | 13 | Continua produto próprio |
| MUKIFO PROMO | R$ 22 | MUKIFO | R$ 27,85 | igual | 41 | Vira promoção do MUKIFO |
| JAGERBOMB PROMO JAGERDAY | R$ 35 | JAGERBOMB 700ML | R$ 40 | igual | 34 | Vira promoção do JAGERBOMB 700ML |
| KURTZ N COKE PROMO JAGERDAY | R$ 30 | KURTZ N' COKE 700ML | R$ 35 | igual | 14 | Vira promoção do KURTZ N' COKE 700ML |
| KIT DOS GURI PROMO | R$ 22 | KIT DOS GURI | R$ 28 | igual | 5 | Vira promoção do KIT DOS GURI |
| LITRÃO BRAHMA PROMO | R$ 14 | BRAHMA CHOPP LITRAO 1L | R$ 16 | igual no cadastro (1 litrão), mas a ficha ainda diz "CONFIRMAR quantos litrões vêm na promo" | 3 | Vira promoção do BRAHMA CHOPP LITRAO 1L (confirmar antes) |
| LITRÃO ORIGINAL PROMO | R$ 18 | ORIGINAL GARRAFA 1L | R$ 20 | igual no cadastro (1 litrão), mas a ficha ainda diz "CONFIRMAR quantos litrões vêm na promo" | 2 | Vira promoção do ORIGINAL GARRAFA 1L (confirmar antes) |
| KIT DOS GURI | R$ 28 | — (é o normal do KIT DOS GURI PROMO) | — | — (é a receita de referência: whisky Passport 75 ml, Baly 250 ml, copo de 700 ml) | 143 | Continua produto próprio |
| KIT MAKI | R$ 28 | — | — | — (whisky White Horse 75 ml, Monster 236 ml, copo de 700 ml; não tem par) | 92 | Continua produto próprio |
| KIT RED BULL | R$ 40 | — | — | não sei: não tem ficha técnica cadastrada | 16 | Continua produto próprio |
| KIT DAS GURIA | R$ 25 | — | — | não sei: não tem ficha técnica cadastrada; o nome é parecido com KIT DOS GURI, pode ser o mesmo produto | 1 | Continua produto próprio (a confirmar) |
| KIT DUVIDOSO | R$ 20 | — | — | não sei: não tem ficha técnica cadastrada | 1 | Continua produto próprio (a confirmar) |

Vendas: quantidade vendida somada dos arquivos de `legado/planilha/dados/historico/`, de 20/10 a 20/11/2026. O arquivo do dia 02/11 não está na pasta, então o total é de 31 dias.

## Resumo

- Total de linhas: 16 (11 com PROMO no nome e 5 KIT).
- **Vira promoção do produto normal: 6** (Mukifo, Jagerbomb, Kurtz n' Coke, Kit dos Guri, Litrão Brahma e Litrão Original).
- **Continua produto próprio: 10** (5 PROMO e 5 KIT).
- **Arquivar (não vende): 0**. Todos venderam no período.

## Dúvidas para o dono

1. **Limão Taiti na Caipirinha Dose Dupla.** O erro de 25 kg não aparece no código: `seed/seed.sql` e `seed/planilha.json` têm 0,25 kg. Por isso não dá para confirmar onde está o erro. Provavelmente o valor certo é 0,25 kg, e o erro deve estar no banco de produção (D1), que não foi consultado aqui. Conferir antes de qualquer mudança.
2. **Litrões das promoções.** As fichas de LITRÃO BRAHMA PROMO e LITRÃO ORIGINAL PROMO dizem "CONFIRMAR quantos litrões vêm na promo". Preciso saber se a promoção é 1 litrão mesmo.
3. **Heineken em grupo.** A promoção de Heineken 600ml leva 2 garrafas, a de latão leva 3 latões e a de long neck leva 3 long necks, por R$ 35. Como a receita é diferente do normal, deixei como produto próprio. Se o dono quiser que vire "preço promocional" do produto normal, a receita e o preço precisam ser ajustados.
4. **Jagerday.** JAGERBOMB PROMO JAGERDAY e KURTZ N COKE PROMO JAGERDAY vendem bem no período. Não sei se a promoção continua valendo depois do evento.
5. **KIT DAS GURIA e KIT DUVIDOSO.** Não têm ficha técnica e venderam 1 vez cada no período. Não sei se são produtos de verdade, teste ou duplicados. O KIT DAS GURIA pode ser o mesmo que o KIT DOS GURI.
6. **KIT RED BULL.** Não tem ficha técnica, então não sei se a receita é igual ao Red Bull normal.
7. **Caipirinha Dose Dupla.** O preço (R$ 20) é igual ao da caipirinha simples. Confirmar se é isso mesmo.
8. **Preço do MUKIFO normal.** O cadastro tem R$ 27,85. Confirmar se é o preço atual.
9. **Dia 02/11 sem venda.** O arquivo de vendas desse dia não está na pasta `historico/`. As vendas acima estão 1 dia a menos.
