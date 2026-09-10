CREATE TABLE IF NOT EXISTS team_rotation_cycles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  starts_on DATE NOT NULL,
  ends_on DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'closed')),
  created_by BIGINT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on)
);

CREATE TABLE IF NOT EXISTS team_rotation_assignments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cycle_id BIGINT NOT NULL REFERENCES team_rotation_cycles(id) ON DELETE CASCADE,
  team_id BIGINT NOT NULL REFERENCES teams(id),
  technician_id BIGINT NOT NULL REFERENCES technicians(id),
  assistant_id BIGINT NOT NULL REFERENCES assistants(id),
  UNIQUE (cycle_id, team_id)
);

CREATE INDEX IF NOT EXISTS team_rotation_cycles_company_dates_idx
  ON team_rotation_cycles (company_id, starts_on, ends_on);
