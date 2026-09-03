-- Agenda operacional: equipes, vínculo de serviço com máquina/equipe/tipo e alertas de apoio.

-- Normaliza a criticidade existente (caixa alta e sem acentos).
UPDATE equipment
SET criticality = translate(upper(trim(criticality)), 'ÁÉÍÓÚÀÂÊÔÃÕÇ', 'AEIOUAEAOAOC')
WHERE criticality IS NOT NULL AND criticality <> translate(upper(trim(criticality)), 'ÁÉÍÓÚÀÂÊÔÃÕÇ', 'AEIOUAEAOAOC');

CREATE TABLE IF NOT EXISTS teams (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  establishment_id BIGINT NOT NULL REFERENCES establishments(id),
  name TEXT NOT NULL,
  capacity_minutes INTEGER NOT NULL DEFAULT 480 CHECK (capacity_minutes > 0),
  active BOOLEAN NOT NULL DEFAULT true,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS team_id BIGINT REFERENCES teams(id);

ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS equipment_id BIGINT REFERENCES equipment(id),
  ADD COLUMN IF NOT EXISTS team_id BIGINT REFERENCES teams(id),
  ADD COLUMN IF NOT EXISTS service_type TEXT CHECK (service_type IN ('filter_cleaning', 'hygienization'));

-- Trava anti-duplicação: só uma ordem aberta por máquina e tipo de serviço.
CREATE UNIQUE INDEX IF NOT EXISTS service_orders_open_unique_idx
  ON service_orders (equipment_id, service_type)
  WHERE equipment_id IS NOT NULL AND service_type IS NOT NULL
    AND status IN ('planned', 'scheduled', 'in_progress');

CREATE TABLE IF NOT EXISTS agenda_alerts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  target_date DATE NOT NULL,
  kind TEXT NOT NULL DEFAULT 'he_support' CHECK (kind IN ('he_support')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'dismissed')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS service_orders_team_scheduled_idx ON service_orders (team_id, scheduled_for);
CREATE INDEX IF NOT EXISTS service_orders_equipment_idx ON service_orders (equipment_id);
CREATE INDEX IF NOT EXISTS agenda_alerts_status_idx ON agenda_alerts (status);

-- Seed: Equipe 1 a 4 no HU, Equipe 5 no HE (idempotente).
INSERT INTO teams (company_id, establishment_id, name, sort)
SELECT c.id, e.id, t.name, t.sort
FROM companies c
JOIN establishments e ON e.company_id = c.id
CROSS JOIN (VALUES ('Equipe 1', 1), ('Equipe 2', 2), ('Equipe 3', 3), ('Equipe 4', 4)) AS t(name, sort)
WHERE e.code = 'HU'
ON CONFLICT (company_id, name) DO NOTHING;

INSERT INTO teams (company_id, establishment_id, name, sort)
SELECT c.id, e.id, 'Equipe 5', 5
FROM companies c
JOIN establishments e ON e.company_id = c.id
WHERE e.code = 'HE'
ON CONFLICT (company_id, name) DO NOTHING;