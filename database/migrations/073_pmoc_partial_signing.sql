ALTER TABLE pmoc_dossiers
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'monthly'
    CHECK (kind IN ('monthly', 'partial')),
  ADD COLUMN IF NOT EXISTS sector TEXT,
  ADD COLUMN IF NOT EXISTS signer_email TEXT,
  ADD COLUMN IF NOT EXISTS recipient_ids BIGINT[] NOT NULL DEFAULT '{}';

ALTER TABLE pmoc_dossiers DROP CONSTRAINT IF EXISTS pmoc_dossiers_sector_kind_check;
ALTER TABLE pmoc_dossiers ADD CONSTRAINT pmoc_dossiers_sector_kind_check
  CHECK (kind = 'partial' OR sector IS NULL);

ALTER TABLE pmoc_dossiers DROP CONSTRAINT IF EXISTS pmoc_dossiers_status_check;
ALTER TABLE pmoc_dossiers ADD CONSTRAINT pmoc_dossiers_status_check
  CHECK (status IN ('draft', 'sending', 'sent', 'signed', 'rejected', 'failed'));

DROP INDEX IF EXISTS pmoc_dossiers_establishment_period_revision_idx;
CREATE UNIQUE INDEX IF NOT EXISTS pmoc_dossiers_scope_revision_idx
  ON pmoc_dossiers (establishment_id, period, kind, COALESCE(sector, ''), revision);
