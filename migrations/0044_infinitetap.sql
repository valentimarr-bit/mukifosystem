-- InfiniteTap: o celular do funcionário vira maquininha (app InfinitePay, aproximação de cartão).
-- A cobrança continua sendo a mesma linha de `cobranca`; `via_celular = 1` marca que foi no celular (sem maquininha).
ALTER TABLE cobranca ADD COLUMN via_celular INTEGER NOT NULL DEFAULT 0;

-- Link de retorno de uso único. Só o hash do token é guardado; o token vai no link `tap.html?k=...` que o app devolve.
CREATE TABLE tap_token (
  token_hash   TEXT PRIMARY KEY,
  cobranca_id  TEXT NOT NULL REFERENCES cobranca(id),
  operador     TEXT,                    -- quem da equipe iniciou a cobrança no celular
  expira_em    TEXT NOT NULL,           -- 15 minutos depois de criado
  usado_em     TEXT,                    -- NULL = ainda não voltou do app
  criado_em    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ix_tap_token_cobranca ON tap_token (cobranca_id);

-- Pagamentos que voltaram do app InfinitePay. NSU único: o mesmo retorno duas vezes não cobra duas vezes.
CREATE TABLE tap_pagamento (
  nsu              TEXT PRIMARY KEY,
  cobranca_id      TEXT NOT NULL REFERENCES cobranca(id),
  aut              TEXT,                -- código de autorização
  bandeira         TEXT,
  valor_informado  REAL,                -- valor que o app devolveu (R$); NULL se não veio
  situacao         TEXT NOT NULL DEFAULT 'confirmado' CHECK (situacao IN ('confirmado', 'revisar')),
  operador         TEXT,                -- quem iniciou a cobrança
  dados            TEXT,                -- parâmetros que voltaram do app (sem o token)
  criado_em        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ix_tap_pagamento_cobranca ON tap_pagamento (cobranca_id);
