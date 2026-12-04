-- Embalagem por canal: cada linha da ficha vale para 'todos', só para o 'salao' ou só para o 'delivery'.
-- Assim um hambúrguer só, com embalagem do salão e do delivery, sem duplicar produto no cardápio.
ALTER TABLE ficha_tecnica ADD COLUMN canal TEXT NOT NULL DEFAULT 'todos';
