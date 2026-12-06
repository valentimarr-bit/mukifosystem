-- Calendário do bar: o gestor escolhe quais feriados contam e cadastra os jogos do Grêmio e do Inter.
-- Jogo: data e hora (de Porto Alegre), qual time, adversário e se é em casa. Usado nos avisos de compra e no comparativo do Início.
CREATE TABLE jogo_time (
  id         INTEGER PRIMARY KEY,
  data       TEXT NOT NULL,                     -- AAAA-MM-DD
  hora       TEXT,                              -- HH:MM (opcional)
  time       TEXT NOT NULL,                     -- gremio | inter | grenal
  adversario TEXT,
  em_casa    INTEGER NOT NULL DEFAULT 1,
  criado_em  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ix_jogo_time_data ON jogo_time (data);
-- calendario: { feriados_desligados: [nomes], jogos: true|false }
INSERT OR IGNORE INTO configuracao (chave, valor) VALUES ('calendario', '{"feriados_desligados":[],"jogos":true}');
