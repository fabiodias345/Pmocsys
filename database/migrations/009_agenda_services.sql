-- Agenda em tabela própria: service_orders fica exclusiva para manutenção corretiva.
-- Reverte as colunas de agenda adicionadas pela migração 008 e cria agenda_services.

-- 1) Remove índices e colunas de agenda de service_orders (ordens corretivas).
DROP INDEX IF EXISTS service_orders_open_unique_idx;
DROP INDEX IF EXISTS service_orders_team_scheduled_idx;
DROP INDEX IF EXISTS service_orders_equipment_idx;

ALTER TABLE service_orders
  DROP COLUMN IF EXISTS equipment_id,
  DROP COLUMN IF EXISTS team_id,
  DROP COLUMN IF EXISTS service_type;

-- 2) Tabela própria dos serviços preventivos da agenda (filtro/higienização).
CREATE TABLE IF NOT EXISTS agenda_services (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  equipment_id BIGINT NOT NULL REFERENCES equipment(id),
  team_id BIGINT REFERENCES teams(id),
  service_type TEXT NOT NULL CHECK (service_type IN ('filter_cleaning', 'hygienization')),
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('planned', 'scheduled', 'in_progress', 'completed')),
  scheduled_for DATE NOT NULL,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Trava anti-duplicação: só uma agenda aberta por máquina e tipo de serviço.
CREATE UNIQUE INDEX IF NOT EXISTS agenda_services_open_unique_idx
  ON agenda_services (equipment_id, service_type)
  WHERE status IN ('planned', 'scheduled', 'in_progress');

CREATE INDEX IF NOT EXISTS agenda_services_team_scheduled_idx ON agenda_services (team_id, scheduled_for);
CREATE INDEX IF NOT EXISTS agenda_services_equipment_idx ON agenda_services (equipment_id);
CREATE INDEX IF NOT EXISTS agenda_services_scheduled_idx ON agenda_services (scheduled_for);
