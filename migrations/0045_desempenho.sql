-- Estoque e relatórios mais rápidos.
-- insumo.saldo é um cache do estoque atual (soma de movimento_estoque), mantido pelos gatilhos abaixo.
-- A fonte da verdade continua sendo movimento_estoque: nada é sobrescrito, o saldo só acompanha.
ALTER TABLE insumo ADD COLUMN saldo REAL NOT NULL DEFAULT 0;
UPDATE insumo SET saldo = COALESCE((SELECT SUM(quantidade) FROM movimento_estoque WHERE insumo_id = insumo.id), 0);

CREATE TRIGGER IF NOT EXISTS mov_saldo_insert AFTER INSERT ON movimento_estoque
BEGIN
  UPDATE insumo SET saldo = saldo + NEW.quantidade WHERE id = NEW.insumo_id;
END;

CREATE TRIGGER IF NOT EXISTS mov_saldo_delete AFTER DELETE ON movimento_estoque
BEGIN
  UPDATE insumo SET saldo = saldo - OLD.quantidade WHERE id = OLD.insumo_id;
END;

CREATE TRIGGER IF NOT EXISTS mov_saldo_update AFTER UPDATE OF quantidade, insumo_id ON movimento_estoque
BEGIN
  UPDATE insumo SET saldo = saldo - OLD.quantidade WHERE id = OLD.insumo_id;
  UPDATE insumo SET saldo = saldo + NEW.quantidade WHERE id = NEW.insumo_id;
END;

-- Relatórios por período filtram por data de criação: índices para a faixa de datas.
CREATE INDEX IF NOT EXISTS idx_mov_criado ON movimento_estoque (criado_em);
CREATE INDEX IF NOT EXISTS idx_ponto_criado ON ponto_mov (criado_em);
CREATE INDEX IF NOT EXISTS idx_cliente_criado ON cliente (criado_em);

-- Busca do Pix por pedido e situação.
CREATE INDEX IF NOT EXISTS idx_cobranca_pedido_status ON cobranca (pedido_id, status);
-- UNIQUE (dia, numero) em pedido já serve às buscas por dia.
DROP INDEX IF EXISTS idx_pedido_dia;
