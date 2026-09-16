ALTER TABLE service_orders DROP CONSTRAINT IF EXISTS service_orders_status_check;
ALTER TABLE service_orders ADD CONSTRAINT service_orders_status_check
  CHECK (status IN ('planned', 'scheduled', 'in_progress', 'partially_completed', 'completed', 'cancelled'));

CREATE TABLE IF NOT EXISTS app_pending_executions (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  source_type TEXT NOT NULL,
  source_id BIGINT NOT NULL,
  equipment_id BIGINT NOT NULL REFERENCES equipment(id),
  team_id BIGINT,
  technician_id BIGINT,
  details JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_type, source_id)
);

CREATE INDEX IF NOT EXISTS app_pending_executions_company_idx
  ON app_pending_executions (company_id, source_type, source_id);
