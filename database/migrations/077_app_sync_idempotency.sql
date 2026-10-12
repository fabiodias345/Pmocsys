CREATE TABLE IF NOT EXISTS app_sync_idempotency (
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  technician_id BIGINT NOT NULL REFERENCES technicians(id) ON DELETE CASCADE,
  client_execution_id TEXT NOT NULL,
  result JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (company_id, technician_id, client_execution_id)
);
