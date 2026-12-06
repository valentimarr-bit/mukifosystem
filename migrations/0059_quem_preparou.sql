-- Quem preparou: o nome de quem estava logado no KDS ao começar o preparo e ao marcar o item pronto. Usado no relatório gerencial de atrasos.
ALTER TABLE pedido ADD COLUMN preparo_por TEXT;
ALTER TABLE item_pedido ADD COLUMN pronto_por TEXT;
