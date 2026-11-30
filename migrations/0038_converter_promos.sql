-- Converte 6 produtos "PROMO" em promoção pausada do produto normal (aprovado pelo dono em 29/11/2026).
-- Só mexe em dados: nada é apagado (histórico e CMV apontam para os produtos antigos).
-- Cada bloco faz duas coisas, nesta ordem:
--   1) cria a promoção no produto normal, com o preço do PROMO, pausada (ativo = 0) e sem dias nem horários;
--      o dono liga depois, no Editar do produto (Promoção → marcar dias e horário → Ativar);
--   2) arquiva o produto PROMO (ativo = 0), só se a promoção acima existir.
-- Idempotente: a promoção não é criada de novo se já existe uma com o mesmo preço; o arquivamento é repetível.
-- Se um dos produtos não existir no banco, o bloco não faz nada.
-- O nome do PROMO usa LIKE: o "_" aceita Ã (ou A) no LITRÃO, então funciona com ou sem acento no banco.

-- MUKIFO PROMO → MUKIFO
INSERT INTO promocao (produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo)
SELECT normal.id, promo.preco_venda, NULL, NULL, NULL, NULL, NULL, 0
FROM produto promo
JOIN produto normal ON normal.nome_normalizado = 'MUKIFO'
WHERE promo.nome_normalizado LIKE 'MUKIFO PROMO' AND promo.ativo = 1 AND promo.preco_venda IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM promocao p WHERE p.produto_id = normal.id AND p.preco = promo.preco_venda);
UPDATE produto SET ativo = 0
WHERE nome_normalizado LIKE 'MUKIFO PROMO'
  AND EXISTS (SELECT 1 FROM promocao p JOIN produto normal ON normal.id = p.produto_id
              WHERE normal.nome_normalizado = 'MUKIFO' AND p.preco = produto.preco_venda);

-- JAGERBOMB PROMO JAGERDAY → JAGERBOMB 700ML
INSERT INTO promocao (produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo)
SELECT normal.id, promo.preco_venda, NULL, NULL, NULL, NULL, NULL, 0
FROM produto promo
JOIN produto normal ON normal.nome_normalizado = 'JAGERBOMB 700ML'
WHERE promo.nome_normalizado LIKE 'JAGERBOMB PROMO JAGERDAY' AND promo.ativo = 1 AND promo.preco_venda IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM promocao p WHERE p.produto_id = normal.id AND p.preco = promo.preco_venda);
UPDATE produto SET ativo = 0
WHERE nome_normalizado LIKE 'JAGERBOMB PROMO JAGERDAY'
  AND EXISTS (SELECT 1 FROM promocao p JOIN produto normal ON normal.id = p.produto_id
              WHERE normal.nome_normalizado = 'JAGERBOMB 700ML' AND p.preco = produto.preco_venda);

-- KURTZ N COKE PROMO JAGERDAY → KURTZ N' COKE 700ML
INSERT INTO promocao (produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo)
SELECT normal.id, promo.preco_venda, NULL, NULL, NULL, NULL, NULL, 0
FROM produto promo
JOIN produto normal ON normal.nome_normalizado = 'KURTZ N'' COKE 700ML'
WHERE promo.nome_normalizado LIKE 'KURTZ N COKE PROMO JAGERDAY' AND promo.ativo = 1 AND promo.preco_venda IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM promocao p WHERE p.produto_id = normal.id AND p.preco = promo.preco_venda);
UPDATE produto SET ativo = 0
WHERE nome_normalizado LIKE 'KURTZ N COKE PROMO JAGERDAY'
  AND EXISTS (SELECT 1 FROM promocao p JOIN produto normal ON normal.id = p.produto_id
              WHERE normal.nome_normalizado = 'KURTZ N'' COKE 700ML' AND p.preco = produto.preco_venda);

-- KIT DOS GURI PROMO → KIT DOS GURI
INSERT INTO promocao (produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo)
SELECT normal.id, promo.preco_venda, NULL, NULL, NULL, NULL, NULL, 0
FROM produto promo
JOIN produto normal ON normal.nome_normalizado = 'KIT DOS GURI'
WHERE promo.nome_normalizado LIKE 'KIT DOS GURI PROMO' AND promo.ativo = 1 AND promo.preco_venda IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM promocao p WHERE p.produto_id = normal.id AND p.preco = promo.preco_venda);
UPDATE produto SET ativo = 0
WHERE nome_normalizado LIKE 'KIT DOS GURI PROMO'
  AND EXISTS (SELECT 1 FROM promocao p JOIN produto normal ON normal.id = p.produto_id
              WHERE normal.nome_normalizado = 'KIT DOS GURI' AND p.preco = produto.preco_venda);

-- LITRÃO BRAHMA PROMO → BRAHMA CHOPP LITRAO 1L
INSERT INTO promocao (produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo)
SELECT normal.id, promo.preco_venda, NULL, NULL, NULL, NULL, NULL, 0
FROM produto promo
JOIN produto normal ON normal.nome_normalizado = 'BRAHMA CHOPP LITRAO 1L'
WHERE promo.nome_normalizado LIKE 'LITR_O BRAHMA PROMO' AND promo.ativo = 1 AND promo.preco_venda IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM promocao p WHERE p.produto_id = normal.id AND p.preco = promo.preco_venda);
UPDATE produto SET ativo = 0
WHERE nome_normalizado LIKE 'LITR_O BRAHMA PROMO'
  AND EXISTS (SELECT 1 FROM promocao p JOIN produto normal ON normal.id = p.produto_id
              WHERE normal.nome_normalizado = 'BRAHMA CHOPP LITRAO 1L' AND p.preco = produto.preco_venda);

-- LITRÃO ORIGINAL PROMO → ORIGINAL GARRAFA 1L
INSERT INTO promocao (produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo)
SELECT normal.id, promo.preco_venda, NULL, NULL, NULL, NULL, NULL, 0
FROM produto promo
JOIN produto normal ON normal.nome_normalizado = 'ORIGINAL GARRAFA 1L'
WHERE promo.nome_normalizado LIKE 'LITR_O ORIGINAL PROMO' AND promo.ativo = 1 AND promo.preco_venda IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM promocao p WHERE p.produto_id = normal.id AND p.preco = promo.preco_venda);
UPDATE produto SET ativo = 0
WHERE nome_normalizado LIKE 'LITR_O ORIGINAL PROMO'
  AND EXISTS (SELECT 1 FROM promocao p JOIN produto normal ON normal.id = p.produto_id
              WHERE normal.nome_normalizado = 'ORIGINAL GARRAFA 1L' AND p.preco = produto.preco_venda);
