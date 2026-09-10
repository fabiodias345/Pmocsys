-- Escala operacional excepcional por equipe e por dia.
-- A escala não altera a função permanente nem a composição da equipe.

CREATE TABLE IF NOT EXISTS team_daily_operations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  team_id BIGINT NOT NULL REFERENCES teams(id),
  target_date DATE NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('auto', 'filter', 'hygienization', 'corrective', 'support_hu', 'support_aehu', 'disabled')),
  target_establishment_id BIGINT REFERENCES establishments(id),
  service_types TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  priority INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  start_time TIME,
  end_time TIME,
  created_by BIGINT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, team_id, target_date)
);

CREATE INDEX IF NOT EXISTS team_daily_operations_date_idx
  ON team_daily_operations (company_id, target_date);

CREATE TABLE IF NOT EXISTS team_daily_operations_history (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  operation_id BIGINT,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  team_id BIGINT NOT NULL REFERENCES teams(id),
  target_date DATE NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'restored_default')),
  snapshot JSONB NOT NULL,
  changed_by BIGINT NOT NULL REFERENCES users(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS team_daily_operations_history_idx
  ON team_daily_operations_history (company_id, target_date, team_id);

UPDATE teams t
SET establishment_id = e.id, role = 'general', active = true
FROM establishments e
WHERE t.name = 'Equipe 4'
  AND e.company_id = t.company_id
  AND e.code = 'HE';

UPDATE teams t
SET role = CASE t.name
  WHEN 'Equipe 1' THEN 'filter'
  WHEN 'Equipe 2' THEN 'hygienization'
  WHEN 'Equipe 3' THEN 'corrective'
  ELSE t.role
END
WHERE t.name IN ('Equipe 1', 'Equipe 2', 'Equipe 3');
