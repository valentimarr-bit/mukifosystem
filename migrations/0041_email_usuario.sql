-- E-mail de cada login: a equipe recupera a senha sozinha com um código de 6 dígitos.
ALTER TABLE usuario ADD COLUMN email TEXT;
-- Um e-mail só pode ser de um login (sem diferenciar maiúscula).
CREATE UNIQUE INDEX um_email_usuario ON usuario (lower(email)) WHERE email IS NOT NULL;

-- Códigos de "Esqueci a senha" da equipe. Só o hash do código é guardado.
CREATE TABLE codigo_senha (
  usuario_id   INTEGER NOT NULL REFERENCES usuario(id),
  codigo_hash  TEXT NOT NULL,
  expira_em    TEXT NOT NULL,
  tentativas   INTEGER NOT NULL DEFAULT 0,
  usado        INTEGER NOT NULL DEFAULT 0,
  criado_em    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX ix_codigo_senha_usuario ON codigo_senha (usuario_id, usado);
