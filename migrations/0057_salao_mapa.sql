-- Salão: mapa 2D em grade. Cada mesa tem uma casa (coluna pos_x, linha pos_y, começando em 1); NULL = ainda sem lugar no mapa.
ALTER TABLE mesa_salao ADD COLUMN pos_x INTEGER;
ALTER TABLE mesa_salao ADD COLUMN pos_y INTEGER;
-- Tamanho da grade do salão (colunas × linhas), configurável pelo gerente.
INSERT OR IGNORE INTO configuracao (chave, valor) VALUES ('salao_grade', '{"colunas":6,"linhas":5}');
