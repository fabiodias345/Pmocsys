CREATE TABLE IF NOT EXISTS robot_evidence_sessions (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  source_id BIGINT NOT NULL,
  source_type TEXT NOT NULL,
  equipment_id BIGINT NOT NULL REFERENCES equipment(id),
  technician_id BIGINT,
  team_id BIGINT,
  duct_section TEXT,
  robot_id TEXT,
  session_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('AGUARDANDO ARQUIVOS', 'ARQUIVOS RECEBIDOS')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS robot_evidence_sessions_source_idx
  ON robot_evidence_sessions (source_type, source_id);

CREATE TABLE IF NOT EXISTS robot_evidence_files (
  id BIGSERIAL PRIMARY KEY,
  session_id BIGINT NOT NULL REFERENCES robot_evidence_sessions(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  storage_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  sha256 TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS robot_evidence_files_session_idx
  ON robot_evidence_files (session_id);
