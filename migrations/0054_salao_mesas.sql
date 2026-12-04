-- Módulo Salão: as mesas do salão (não confundir com mesa_sinuca). A conta da mesa é uma comanda do BALCÃO com `mesa` = nome da mesa.
CREATE TABLE mesa_salao (
  id    INTEGER PRIMARY KEY,
  nome  TEXT NOT NULL UNIQUE,
  ordem INTEGER NOT NULL DEFAULT 0,
  ativa INTEGER NOT NULL DEFAULT 1
);
