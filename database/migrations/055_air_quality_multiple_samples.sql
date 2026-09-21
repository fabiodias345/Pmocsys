ALTER TABLE air_quality_lab_links
  ADD COLUMN IF NOT EXISTS sample_key TEXT;

UPDATE air_quality_lab_links
SET sample_key = COALESCE(NULLIF(sample_id, ''), 'legacy-' || id::text)
WHERE sample_key IS NULL;

ALTER TABLE air_quality_lab_links
  ALTER COLUMN sample_key SET NOT NULL;

ALTER TABLE air_quality_lab_links
  DROP CONSTRAINT IF EXISTS air_quality_lab_links_source_type_source_id_key;

ALTER TABLE air_quality_lab_links
  ADD CONSTRAINT air_quality_lab_links_source_sample_key
  UNIQUE (source_type, source_id, sample_key);
