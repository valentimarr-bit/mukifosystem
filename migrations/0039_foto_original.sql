-- Foto original (antes do enquadramento) e o enquadramento usado, para o dono ajustar de novo sem subir a foto outra vez.
-- A foto enquadrada (4:3, 800 x 600) continua em dados_b64; o original vai reduzido a 1280 px e fica em original_b64.
ALTER TABLE foto ADD COLUMN original_b64 TEXT;
ALTER TABLE foto ADD COLUMN original_mime TEXT;
ALTER TABLE foto ADD COLUMN enquadramento TEXT;
