ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS pmoc_signer_name TEXT,
  ADD COLUMN IF NOT EXISTS pmoc_signer_cpf TEXT,
  ADD COLUMN IF NOT EXISTS pmoc_signer_registry_type TEXT,
  ADD COLUMN IF NOT EXISTS pmoc_signer_registry TEXT,
  ADD COLUMN IF NOT EXISTS pmoc_signer_specialty TEXT,
  ADD COLUMN IF NOT EXISTS pmoc_signer_email TEXT,
  ADD COLUMN IF NOT EXISTS pmoc_signer_phone TEXT,
  ADD COLUMN IF NOT EXISTS pmoc_signer_art_number TEXT;
