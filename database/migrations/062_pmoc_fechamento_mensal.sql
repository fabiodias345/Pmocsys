ALTER TABLE pmoc_dossiers
  ADD COLUMN IF NOT EXISTS revision INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS parent_dossier_id BIGINT REFERENCES pmoc_dossiers(id),
  ADD COLUMN IF NOT EXISTS conformance_pdf_path TEXT,
  ADD COLUMN IF NOT EXISTS conformance_pdf_hash TEXT,
  ADD COLUMN IF NOT EXISTS signed_conformance_pdf_path TEXT,
  ADD COLUMN IF NOT EXISTS recipient_emails TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE pmoc_dossiers DROP CONSTRAINT IF EXISTS pmoc_dossiers_establishment_id_period_key;
CREATE UNIQUE INDEX IF NOT EXISTS pmoc_dossiers_establishment_period_revision_idx
  ON pmoc_dossiers (establishment_id, period, revision);

CREATE INDEX IF NOT EXISTS pmoc_dossiers_assinafy_idx ON pmoc_dossiers (assinafy_id);

CREATE TABLE IF NOT EXISTS pmoc_dossier_recipients (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  establishment_id BIGINT NOT NULL REFERENCES establishments(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  email TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (establishment_id, email)
);
