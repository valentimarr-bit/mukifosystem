-- Cadastro de ingredientes e insumos (aba Estoque › Ingredientes).
-- Controla estoque: 0 = o item não entra em alertas nem na lista de compras (ex.: água da torneira, guardanapo avulso).
-- Controla CMV: 0 = o custo do item não entra no custo da ficha técnica (ex.: gás, embalagem de balcão).
-- "Beneficiado" usa a coluna que já existe, producao_propria (insumo feito em casa a partir de outros).
ALTER TABLE insumo ADD COLUMN controla_estoque INTEGER NOT NULL DEFAULT 1;
ALTER TABLE insumo ADD COLUMN controla_cmv INTEGER NOT NULL DEFAULT 1;
