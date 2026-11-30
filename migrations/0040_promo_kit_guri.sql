-- Complemento da 0038: no banco de produção o kit se chama "KIT DOS GURI (WHISKY)" (a planilha dizia "KIT DOS GURI").
-- Mesma regra: promoção pausada no produto normal com o preço do PROMO e a cópia PROMO arquivada. Nada é apagado.
INSERT INTO promocao (produto_id, preco, dias, hora_inicio, hora_fim, data_inicio, data_fim, ativo)
SELECT normal.id, promo.preco_venda, NULL, NULL, NULL, NULL, NULL, 0
FROM produto promo
JOIN produto normal ON normal.nome_normalizado = 'KIT DOS GURI (WHISKY)'
WHERE promo.nome_normalizado = 'KIT DOS GURI (WHISKY) PROMO' AND promo.ativo = 1 AND promo.preco_venda IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM promocao p WHERE p.produto_id = normal.id AND p.preco = promo.preco_venda);
UPDATE produto SET ativo = 0
WHERE nome_normalizado = 'KIT DOS GURI (WHISKY) PROMO'
  AND EXISTS (SELECT 1 FROM promocao p JOIN produto normal ON normal.id = p.produto_id
              WHERE normal.nome_normalizado = 'KIT DOS GURI (WHISKY)' AND p.preco = produto.preco_venda);
