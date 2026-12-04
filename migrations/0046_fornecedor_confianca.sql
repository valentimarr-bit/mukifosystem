-- Lote A (lista do dono): confiança e prazo de entrega do fornecedor e do insumo; vários fornecedores por insumo.
-- Confiança: muito | razoavel | pouco (NULL = razoável). Prazo: dias entre pedir e chegar (NULL = chega a tempo).
-- No insumo, NULL herda do fornecedor principal.
ALTER TABLE fornecedor ADD COLUMN confianca TEXT;
ALTER TABLE fornecedor ADD COLUMN entrega_dias INTEGER;
ALTER TABLE insumo ADD COLUMN confianca TEXT;
ALTER TABLE insumo ADD COLUMN entrega_dias INTEGER;

CREATE TABLE insumo_fornecedor (
  insumo_id     INTEGER NOT NULL REFERENCES insumo(id) ON DELETE CASCADE,
  fornecedor_id INTEGER NOT NULL REFERENCES fornecedor(id) ON DELETE CASCADE,
  principal     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (insumo_id, fornecedor_id)
);
CREATE INDEX ix_insumo_fornecedor_forn ON insumo_fornecedor (fornecedor_id);

-- O principal de hoje (insumo.fornecedor_id) entra na tabela. insumo.fornecedor_id continua sendo o principal.
INSERT OR IGNORE INTO insumo_fornecedor (insumo_id, fornecedor_id, principal)
SELECT id, fornecedor_id, 1 FROM insumo WHERE fornecedor_id IS NOT NULL;

-- "Outros fornecedores" (texto separado por ponto e vírgula): entra quem tiver o nome igual a um fornecedor cadastrado,
-- sem diferenciar maiúscula nem acento. O que não casar continua no texto antigo.
WITH RECURSIVE partes(insumo_id, resto, item) AS (
  SELECT id, outros_fornecedores || ';', '' FROM insumo WHERE outros_fornecedores IS NOT NULL AND TRIM(outros_fornecedores) <> ''
  UNION ALL
  SELECT insumo_id, SUBSTR(resto, INSTR(resto, ';') + 1), TRIM(SUBSTR(resto, 1, INSTR(resto, ';') - 1)) FROM partes WHERE resto <> ''
)
INSERT OR IGNORE INTO insumo_fornecedor (insumo_id, fornecedor_id, principal)
SELECT p.insumo_id, f.id, 0 FROM partes p JOIN fornecedor f
  ON LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(f.nome), 'á', 'a'), 'à', 'a'), 'ã', 'a'), 'â', 'a'), 'é', 'e'), 'ê', 'e'), 'í', 'i'), 'ó', 'o'), 'ú', 'u'), 'ç', 'c'))
   = LOWER(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(p.item, 'á', 'a'), 'à', 'a'), 'ã', 'a'), 'â', 'a'), 'é', 'e'), 'ê', 'e'), 'í', 'i'), 'ó', 'o'), 'ú', 'u'), 'ç', 'c'))
WHERE p.item <> '';

-- Folga extra por confiança (somada à folga geral de 20%), editável pelo Dono. Decisão: pouco confiável = +15 p.p. (35%).
INSERT OR IGNORE INTO configuracao (chave, valor) VALUES ('folga_confianca_muito', '0'), ('folga_confianca_razoavel', '0'), ('folga_confianca_pouco', '0.15');
