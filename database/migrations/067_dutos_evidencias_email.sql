UPDATE service_checklist_fields f
SET label = 'Isolamento dos dutos em bom estado?'
FROM service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'duct'
  AND f.field_order = 1;

UPDATE service_checklist_fields f
SET label = 'Dutos limpos, sem mofo ou umidade?'
FROM service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'duct'
  AND f.field_order = 5;

ALTER TABLE robot_evidence_sessions
  ADD COLUMN IF NOT EXISTS client_execution_id TEXT,
  ADD COLUMN IF NOT EXISTS email_sent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS email_last_error TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS robot_evidence_sessions_execution_idx
  ON robot_evidence_sessions (company_id, client_execution_id)
  WHERE client_execution_id IS NOT NULL;
