-- Funcionários e escala de folgas (grupo Administrativo do ☰ Menu).
-- A pessoa é a mesma da equipe das Atividades (equipe_pessoa): ganha função, contrato e admissão.
ALTER TABLE equipe_pessoa ADD COLUMN funcao TEXT;
ALTER TABLE equipe_pessoa ADD COLUMN contrato TEXT NOT NULL DEFAULT 'clt';           -- clt | extra (extra = sem as regras da CLT)
ALTER TABLE equipe_pessoa ADD COLUMN admissao TEXT;                                  -- AAAA-MM-DD (para o prazo das férias)
ALTER TABLE equipe_pessoa ADD COLUMN domingo_quinzenal INTEGER NOT NULL DEFAULT 0;   -- 1 = folga em domingo a cada 15 dias (CLT art. 386)
ALTER TABLE equipe_pessoa ADD COLUMN entrada_padrao TEXT;                            -- HH:MM, sugestão ao montar a escala
ALTER TABLE equipe_pessoa ADD COLUMN saida_padrao TEXT;
ALTER TABLE equipe_pessoa ADD COLUMN intervalo_padrao INTEGER;

-- Um dia de uma pessoa na escala. Sem linha = dia em branco (conta como folga nos avisos).
CREATE TABLE IF NOT EXISTS escala_dia (
  pessoa_id      INTEGER NOT NULL REFERENCES equipe_pessoa(id) ON DELETE CASCADE,
  dia            TEXT NOT NULL,                       -- AAAA-MM-DD
  tipo           TEXT NOT NULL DEFAULT 'trabalho',    -- trabalho | folga | falta | atestado
  entrada        TEXT,                                -- HH:MM
  saida          TEXT,                                -- HH:MM (antes da entrada = sai no dia seguinte)
  intervalo_min  INTEGER NOT NULL DEFAULT 0,
  ignorar_clt    INTEGER NOT NULL DEFAULT 0,          -- 1 = desconsiderar a CLT neste dia
  obs            TEXT,
  alterado_por   TEXT,
  alterado_em    TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (pessoa_id, dia)
);
CREATE INDEX IF NOT EXISTS idx_escala_dia ON escala_dia (dia);

CREATE TABLE IF NOT EXISTS ferias (
  id            INTEGER PRIMARY KEY,
  pessoa_id     INTEGER NOT NULL REFERENCES equipe_pessoa(id) ON DELETE CASCADE,
  inicio        TEXT NOT NULL,
  fim           TEXT NOT NULL,
  ignorar_clt   INTEGER NOT NULL DEFAULT 0,
  obs           TEXT,
  criado_por    TEXT,
  criado_em     TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ferias_pessoa ON ferias (pessoa_id, inicio);

INSERT OR IGNORE INTO configuracao (chave, valor) VALUES ('escala_ignorar_clt', 'nao');
