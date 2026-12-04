-- Aviso pelo WhatsApp sem conta: depois de pagar, o cliente pode tocar em "Me avisa no WhatsApp".
-- Ele manda "MUKIFO <código>" ao número do bar; a mensagem confirma o número dele (lista validada) e liga o aviso daquele pedido.
ALTER TABLE pedido ADD COLUMN whats_aviso TEXT;   -- celular confirmado (só dígitos, com DDD) que recebe o "está pronto"

CREATE TABLE whats_aviso_codigo (
  codigo           TEXT PRIMARY KEY,
  pedido_id        TEXT NOT NULL REFERENCES pedido(id) ON DELETE CASCADE,
  novidades        INTEGER NOT NULL DEFAULT 0,  -- 1 = marcou "quero receber novidades e convites"
  criado_em        TEXT NOT NULL DEFAULT (datetime('now')),
  expira_em        TEXT NOT NULL,
  usado_em         TEXT,
  celular_recebido TEXT
);
CREATE INDEX ix_whats_aviso_codigo_pedido ON whats_aviso_codigo (pedido_id, criado_em);

-- Contatos com celular confirmado pelo próprio WhatsApp (sem precisar de conta). Novidades só para quem marcou.
CREATE TABLE contato_whats (
  celular       TEXT PRIMARY KEY,               -- só dígitos, com DDD
  nome          TEXT,
  primeiro_em   TEXT NOT NULL DEFAULT (datetime('now')),
  ultimo_em     TEXT NOT NULL DEFAULT (datetime('now')),
  pedidos       INTEGER NOT NULL DEFAULT 1,
  novidades_em  TEXT,                           -- quando aceitou novidades (NULL = só avisos de pedido)
  novidades_texto TEXT                          -- o texto exato que ele aceitou (prova do consentimento)
);
