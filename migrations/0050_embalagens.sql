-- Embalagens por produto: uma para delivery (iFood/99) e outra para salão (balcão e app). Vazio = sem embalagem.
-- Na venda, o estoque baixa 1 unidade da embalagem certa por item vendido.
ALTER TABLE produto ADD COLUMN embalagem_delivery_id INTEGER REFERENCES insumo(id);
ALTER TABLE produto ADD COLUMN embalagem_salao_id INTEGER REFERENCES insumo(id);

-- Cada categoria do cardápio tem o seu setor de impressão (drinks, bebidas, cozinha, balcao). Sem linha = regra automática pelo nome.
CREATE TABLE IF NOT EXISTS categoria_setor (
  categoria TEXT PRIMARY KEY,
  setor     TEXT NOT NULL CHECK (setor IN ('drinks', 'bebidas', 'cozinha', 'balcao'))
);
