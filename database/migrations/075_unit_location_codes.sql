ALTER TABLE units ADD COLUMN IF NOT EXISTS location_code TEXT;

UPDATE units u
SET location_code = CASE WHEN upper(e.code) IN ('HE', 'AEHU') THEN 'AEHU' ELSE 'HU' END
FROM establishments e
WHERE e.id = u.establishment_id AND u.location_code IS NULL;

UPDATE units SET location_code = 'HU' WHERE location_code IS NULL;
ALTER TABLE units ALTER COLUMN location_code SET DEFAULT 'HU';
ALTER TABLE units ALTER COLUMN location_code SET NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'units_location_code_check') THEN
    ALTER TABLE units ADD CONSTRAINT units_location_code_check CHECK (location_code IN ('HU', 'AEHU', 'UCC'));
  END IF;
END $$;
