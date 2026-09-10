-- Trava financeira: a mesma máquina só pode ter uma execução preventiva por
-- tipo e ciclo, salvo autorização explícita do administrador.
ALTER TABLE agenda_services
  ADD COLUMN IF NOT EXISTS billing_cycle TEXT,
  ADD COLUMN IF NOT EXISTS repeat_authorized BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS repeat_authorized_by BIGINT,
  ADD COLUMN IF NOT EXISTS repeat_authorized_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS repeat_authorization_reason TEXT;

DROP INDEX IF EXISTS agenda_services_open_unique_idx;
CREATE UNIQUE INDEX IF NOT EXISTS agenda_services_billing_cycle_unique_idx
  ON agenda_services (equipment_id, service_type, billing_cycle)
  WHERE billing_cycle IS NOT NULL AND status <> 'cancelled' AND repeat_authorized = false;
