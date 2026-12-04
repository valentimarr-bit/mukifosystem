-- Lote C (lista do dono): adicionais e opcionais, ficha de insumo produzido, comida da equipe, margem do tempo.

-- C1. Grupos de opcionais (ex.: "Acompanhamento", escolha 1; "Adicionais", até 3).
CREATE TABLE grupo_opcional (
  id       INTEGER PRIMARY KEY,
  nome     TEXT NOT NULL,
  minimo   INTEGER NOT NULL DEFAULT 0,   -- 0 = opcional; 1+ = obrigatório escolher
  maximo   INTEGER NOT NULL DEFAULT 1,
  ativo    INTEGER NOT NULL DEFAULT 1
);
-- Cada opção liga um produto que já existe (Feijão, Ovo frito…), com preço próprio no grupo (0 = incluso).
CREATE TABLE opcional (
  grupo_id    INTEGER NOT NULL REFERENCES grupo_opcional(id) ON DELETE CASCADE,
  produto_id  INTEGER NOT NULL REFERENCES produto(id),
  preco       REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (grupo_id, produto_id)
);
-- Quais produtos oferecem o grupo.
CREATE TABLE produto_grupo (
  produto_id  INTEGER NOT NULL REFERENCES produto(id) ON DELETE CASCADE,
  grupo_id    INTEGER NOT NULL REFERENCES grupo_opcional(id) ON DELETE CASCADE,
  ordem       INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (produto_id, grupo_id)
);
-- O opcional escolhido entra no pedido como item filho (a baixa de estoque usa a ficha dele).
ALTER TABLE item_pedido ADD COLUMN pai_id INTEGER;
CREATE INDEX ix_item_pedido_pai ON item_pedido (pai_id);

-- C2. Ficha de insumo produzido (ex.: Xarope 1 L = 500 g açúcar + 500 ml água). quantidade na unidade de ficha do ingrediente.
CREATE TABLE ficha_producao (
  insumo_id       INTEGER NOT NULL REFERENCES insumo(id) ON DELETE CASCADE,
  ingrediente_id  INTEGER NOT NULL REFERENCES insumo(id),
  quantidade      REAL NOT NULL,
  PRIMARY KEY (insumo_id, ingrediente_id)
);
ALTER TABLE insumo ADD COLUMN rendimento REAL;   -- quanto sai de uma receita, em embalagens do insumo (vazio = 1)

-- C3. Produto interno (comida da equipe): não aparece no cardápio, na venda nem no app.
ALTER TABLE produto ADD COLUMN interno INTEGER NOT NULL DEFAULT 0;

-- C4. Margem de erro do tempo de espera (0, 5, 10 ou 15 min): o tempo aparece como faixa.
INSERT OR IGNORE INTO configuracao (chave, valor) VALUES ('espera_margem_min', '0');
