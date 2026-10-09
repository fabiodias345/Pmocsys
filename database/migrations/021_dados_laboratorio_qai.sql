ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS lab_legal_name TEXT,
  ADD COLUMN IF NOT EXISTS lab_trade_name TEXT,
  ADD COLUMN IF NOT EXISTS lab_document TEXT,
  ADD COLUMN IF NOT EXISTS lab_technical_manager TEXT,
  ADD COLUMN IF NOT EXISTS lab_technical_registry TEXT,
  ADD COLUMN IF NOT EXISTS lab_accreditation TEXT,
  ADD COLUMN IF NOT EXISTS lab_email TEXT,
  ADD COLUMN IF NOT EXISTS lab_phone TEXT,
  ADD COLUMN IF NOT EXISTS lab_address TEXT;
