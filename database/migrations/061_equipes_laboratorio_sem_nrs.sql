ALTER TABLE teams
  ADD COLUMN IF NOT EXISTS nr_required BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE teams
  ADD COLUMN IF NOT EXISTS lab_responsible_name TEXT,
  ADD COLUMN IF NOT EXISTS lab_responsible_rg TEXT,
  ADD COLUMN IF NOT EXISTS lab_responsible_phone TEXT,
  ADD COLUMN IF NOT EXISTS lab_responsible_email TEXT;
