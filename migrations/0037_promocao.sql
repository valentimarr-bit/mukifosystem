-- Promoções agendadas. Duas coisas:
-- (a) promocao: preço promocional de um produto normal, numa janela (dias da semana, horário, datas). Um produto pode ter várias.
-- (b) produto.agenda: produto que é ele mesmo uma promoção (ex.: "PROMO HEINEKEN LATÃO", receita própria). Só aparece/vende dentro da janela. NULL = sempre.
-- dias: "0,2,4" com 0=domingo…6=sábado; NULL = todos os dias. Horário 'HH:MM' (America/Sao_Paulo); se hora_fim < hora_inicio, a janela vira a meia-noite.
CREATE TABLE IF NOT EXISTS promocao (
  id          INTEGER PRIMARY KEY,
  produto_id  INTEGER NOT NULL REFERENCES produto(id) ON DELETE CASCADE,
  preco       REAL NOT NULL,
  dias        TEXT,
  hora_inicio TEXT,
  hora_fim    TEXT,
  data_inicio TEXT,                        -- 'YYYY-MM-DD', inclusive; NULL = sem começo
  data_fim    TEXT,                        -- 'YYYY-MM-DD', inclusive; NULL = sem fim
  ativo       INTEGER NOT NULL DEFAULT 1,
  criado_em   TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_promocao_produto ON promocao (produto_id, ativo);
ALTER TABLE produto ADD COLUMN agenda TEXT;
