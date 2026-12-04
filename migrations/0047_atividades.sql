-- Lote B (lista do dono): atividades da pré-operação, lista do dia com FEITO e horário de chegada da equipe.
-- Equipe: lista simples de nomes, sem login (decisão do dono).
CREATE TABLE equipe_pessoa (
  id     INTEGER PRIMARY KEY,
  nome   TEXT NOT NULL,
  ativo  INTEGER NOT NULL DEFAULT 1
);

-- tarefa: tempo fixo (minutos). producao: tempo por unidade do insumo (a quantidade do dia vem da lista de produção).
CREATE TABLE atividade (
  id                   INTEGER PRIMARY KEY,
  nome                 TEXT NOT NULL,
  tipo                 TEXT NOT NULL DEFAULT 'tarefa',   -- tarefa | producao
  minutos              INTEGER,                           -- tarefa
  insumo_id            INTEGER REFERENCES insumo(id),     -- producao
  minutos_por_unidade  REAL,                              -- producao: minutos por embalagem produzida
  horario_limite       TEXT NOT NULL DEFAULT '18:00',     -- HH:MM (pronto até)
  prioridade           INTEGER NOT NULL DEFAULT 5,        -- 1 = primeiro
  dias                 TEXT,                              -- "2,3,4,5,6,0" (0 = domingo); NULL = todos os dias que abre
  ativo                INTEGER NOT NULL DEFAULT 1,
  criado_em            TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Quem pode fazer. Sem linha = qualquer pessoa da equipe.
CREATE TABLE atividade_pessoa (
  atividade_id  INTEGER NOT NULL REFERENCES atividade(id) ON DELETE CASCADE,
  pessoa_id     INTEGER NOT NULL REFERENCES equipe_pessoa(id) ON DELETE CASCADE,
  PRIMARY KEY (atividade_id, pessoa_id)
);

-- FEITO do dia (uma vez por atividade e dia). Produção feita dá entrada no estoque com referência atividade-<id>.
CREATE TABLE atividade_feita (
  id            INTEGER PRIMARY KEY,
  atividade_id  INTEGER NOT NULL REFERENCES atividade(id) ON DELETE CASCADE,
  dia           TEXT NOT NULL,
  quantidade    REAL,
  feito_por     INTEGER REFERENCES equipe_pessoa(id),
  marcado_por   TEXT,
  feito_em      TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (atividade_id, dia)
);
