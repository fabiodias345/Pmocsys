ALTER TABLE room_evaluation_rooms
  ADD COLUMN IF NOT EXISTS qr_code TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS room_evaluation_rooms_qr_company_unique
  ON room_evaluation_rooms (
    company_id,
    lower(regexp_replace(qr_code, '[[:space:]]+', '', 'g'))
  )
  WHERE qr_code IS NOT NULL AND btrim(qr_code) <> '';
