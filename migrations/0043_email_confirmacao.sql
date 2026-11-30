-- Confirmação de e-mail: o link que chega no e-mail confirma que a caixa é da pessoa.
ALTER TABLE cliente ADD COLUMN email_confirmado_em TEXT;   -- quando o e-mail foi confirmado (NULL = ainda não)
ALTER TABLE usuario ADD COLUMN email_confirmado_em TEXT;

-- Links de confirmação. Só o hash do token é guardado; o token vai no link do e-mail.
CREATE TABLE email_confirmacao (
  token_hash  TEXT PRIMARY KEY,
  tipo        TEXT NOT NULL CHECK (tipo IN ('cliente', 'usuario')),
  ref_id      TEXT NOT NULL,                 -- id do cliente ou do login da equipe
  email       TEXT NOT NULL,                 -- e-mail para o qual o link foi mandado
  expira_em   TEXT NOT NULL,
  usado_em    TEXT,
  criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ix_email_confirmacao_ref ON email_confirmacao (tipo, ref_id, usado_em);
