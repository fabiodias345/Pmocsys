CREATE TABLE IF NOT EXISTS app_sync_executions (
  execution_id TEXT PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  team_id BIGINT NOT NULL REFERENCES teams(id),
  order_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_sync_executions_company_team_idx
  ON app_sync_executions (company_id, team_id);
