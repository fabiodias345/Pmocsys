ALTER TABLE equipment
  ADD COLUMN IF NOT EXISTS qr_code TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS equipment_qr_code_unique_idx
  ON equipment (qr_code)
  WHERE qr_code IS NOT NULL;