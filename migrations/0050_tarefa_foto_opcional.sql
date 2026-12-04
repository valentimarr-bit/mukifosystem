-- Tarefas: opcional (não conta como atrasada nem entra no horário de chegada) e foto (nao | opcional | obrigatoria).
ALTER TABLE atividade ADD COLUMN opcional INTEGER NOT NULL DEFAULT 0;
ALTER TABLE atividade ADD COLUMN foto_modo TEXT NOT NULL DEFAULT 'nao';
-- Foto de quem fez (JPEG reduzido, em base64), guardada junto do FEITO do dia.
ALTER TABLE atividade_feita ADD COLUMN foto_b64 TEXT;
