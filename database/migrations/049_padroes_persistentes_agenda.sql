-- Metas persistentes usadas exclusivamente pela geração automática da agenda.

CREATE TABLE IF NOT EXISTS team_agenda_standards (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  team_id BIGINT NOT NULL REFERENCES teams(id),
  filter_cleaning INTEGER NOT NULL DEFAULT 30 CHECK (filter_cleaning >= 0),
  hygienization INTEGER NOT NULL DEFAULT 5 CHECK (hygienization >= 0),
  updated_by BIGINT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, team_id)
);

CREATE TABLE IF NOT EXISTS team_agenda_standards_history (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  team_id BIGINT NOT NULL REFERENCES teams(id),
  previous_values JSONB NOT NULL,
  new_values JSONB NOT NULL,
  changed_by BIGINT NOT NULL REFERENCES users(id),
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS team_agenda_standards_history_team_idx
  ON team_agenda_standards_history (company_id, team_id, changed_at DESC);
