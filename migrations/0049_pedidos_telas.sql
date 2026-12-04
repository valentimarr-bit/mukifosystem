-- Lote D (lista do dono): tempo estimado de verdade e impressão por setor.

-- D1. Tempo estimado na hora do pagamento (minutos). Comparar com o real corrige as próximas estimativas.
ALTER TABLE pedido ADD COLUMN estimado_min REAL;
INSERT OR IGNORE INTO configuracao (chave, valor) VALUES ('preparo_pessoas', '1');

-- D3. Setor de preparo do produto (drinks, bebidas, cozinha, balcao…). Vazio = pela categoria.
ALTER TABLE produto ADD COLUMN setor TEXT;
-- Quando o item saiu na impressora do setor (não imprime duas vezes).
ALTER TABLE item_pedido ADD COLUMN impresso_em TEXT;
CREATE INDEX ix_item_pedido_impresso ON item_pedido (impresso_em);
