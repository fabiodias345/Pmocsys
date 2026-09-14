-- Vincula a solicitacao corretiva a maquina pelo FUEL (patrimonio) ou QR Code.
ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS equipment_id BIGINT REFERENCES equipment(id);

CREATE INDEX IF NOT EXISTS service_orders_equipment_idx
  ON service_orders (equipment_id);
