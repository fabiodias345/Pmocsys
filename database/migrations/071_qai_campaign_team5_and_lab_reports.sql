ALTER TABLE room_evaluation_rooms
  ADD COLUMN IF NOT EXISTS beds_count INTEGER CHECK (beds_count IS NULL OR beds_count >= 0);

ALTER TABLE room_evaluation_campaigns
  ADD COLUMN IF NOT EXISTS establishment_id BIGINT REFERENCES establishments(id),
  ADD COLUMN IF NOT EXISTS technician_id BIGINT REFERENCES technicians(id),
  ADD COLUMN IF NOT EXISTS technician_name TEXT,
  ADD COLUMN IF NOT EXISTS technician_login TEXT,
  ADD COLUMN IF NOT EXISTS laboratory_name TEXT;

ALTER TABLE room_evaluation_campaigns
  DROP CONSTRAINT IF EXISTS room_evaluation_campaigns_status_check;
ALTER TABLE room_evaluation_campaigns
  ADD CONSTRAINT room_evaluation_campaigns_status_check
  CHECK (status IN ('planned', 'sent', 'in_progress', 'awaiting_lab', 'completed', 'cancelled'));

ALTER TABLE team_compositions
  ALTER COLUMN assistant_id DROP NOT NULL;

ALTER TABLE teams DROP CONSTRAINT IF EXISTS teams_role_check;
ALTER TABLE teams
  ADD CONSTRAINT teams_role_check CHECK (role IN (
    'general', 'filter', 'hygienization', 'corrective', 'room_pressure',
    'room_air_quality', 'room_evaluations', 'qai_temporary'
  ));

ALTER TABLE air_quality_lab_links
  DROP CONSTRAINT IF EXISTS air_quality_lab_links_source_type_check;
ALTER TABLE air_quality_lab_links
  ADD CONSTRAINT air_quality_lab_links_source_type_check
  CHECK (source_type IN ('agenda', 'service_order', 'room_evaluation'));
ALTER TABLE air_quality_lab_links
  ADD COLUMN IF NOT EXISTS report_mime_type TEXT,
  ADD COLUMN IF NOT EXISTS report_original_name TEXT,
  ADD COLUMN IF NOT EXISTS report_size_bytes BIGINT,
  ADD COLUMN IF NOT EXISTS report_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS report_received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS room_campaign_id BIGINT REFERENCES room_evaluation_campaigns(id);

CREATE INDEX IF NOT EXISTS air_quality_lab_links_room_campaign_idx
  ON air_quality_lab_links (room_campaign_id, status);
