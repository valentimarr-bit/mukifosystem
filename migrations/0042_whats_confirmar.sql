-- Confirmar celular pelo WhatsApp (grátis): o cliente manda o código ao número do bar e o webhook da Meta confirma.
ALTER TABLE cliente ADD COLUMN celular_verificado_em TEXT;   -- quando o celular foi confirmado pelo WhatsApp

-- Código de 6 dígitos que o cliente envia ao bar. Só vale por 10 minutos e uma vez.
CREATE TABLE whats_codigo (
  codigo          TEXT PRIMARY KEY,
  cliente_id      TEXT NOT NULL REFERENCES cliente(id) ON DELETE CASCADE,
  criado_em       TEXT NOT NULL DEFAULT (datetime('now')),
  expira_em       TEXT NOT NULL,
  usado_em        TEXT,
  celular_recebido TEXT,                      -- de onde veio a mensagem (só dígitos, com DDD)
  resultado       TEXT                        -- ok | em_uso (celular já é de outra conta)
);
CREATE INDEX ix_whats_codigo_cliente ON whats_codigo (cliente_id, criado_em);
