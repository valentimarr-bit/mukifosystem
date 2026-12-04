-- Local de impressão por categoria do cardápio (o setor do próprio produto continua mandando mais).
CREATE TABLE categoria_setor (
  categoria TEXT PRIMARY KEY,
  setor     TEXT NOT NULL
);
