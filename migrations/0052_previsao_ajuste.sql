-- Previsão de compras: feriados e dias de chuva mudam o consumo esperado (percentual em passos de 25, de -100 a +300).
CREATE TABLE previsao_ajuste (
  id         INTEGER PRIMARY KEY,
  data       TEXT NOT NULL,                 -- AAAA-MM-DD
  tipo       TEXT NOT NULL DEFAULT 'feriado', -- feriado | chuva | outro
  percentual INTEGER NOT NULL,              -- +25 = 25% a mais de consumo naquele dia
  motivo     TEXT,
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ix_previsao_ajuste_data ON previsao_ajuste (data);
