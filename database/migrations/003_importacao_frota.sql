ALTER TABLE equipment
  ADD COLUMN IF NOT EXISTS location TEXT,
  ADD COLUMN IF NOT EXISTS criticality TEXT,
  ADD COLUMN IF NOT EXISTS capacity_label TEXT;

CREATE INDEX IF NOT EXISTS equipment_tag_idx ON equipment (tag);
