-- Sugestões do Início que alguém implementou pelo botão: guarda o que foi feito (para desfazer) e o lucro previsto (para medir depois).
CREATE TABLE IF NOT EXISTS sugestao_aplicada (
  id            INTEGER PRIMARY KEY,
  chave         TEXT NOT NULL,             -- id da sugestão (ex.: promocao:12:hh18-20:22)
  tipo          TEXT NOT NULL,             -- promocao | preco | combo | pausar
  titulo        TEXT,
  produto_id    INTEGER,
  promocao_id   INTEGER,
  combo_id      INTEGER,
  preco_antes   REAL,
  preco_depois  REAL,
  ganho_previsto REAL,                     -- R$ por semana (ou no dia, para promoção de clima)
  aplicado_por  TEXT,
  aplicado_em   TEXT NOT NULL DEFAULT (datetime('now')),
  desfeito_em   TEXT
);
CREATE INDEX IF NOT EXISTS idx_sugestao_aplicada_promo ON sugestao_aplicada (promocao_id);
