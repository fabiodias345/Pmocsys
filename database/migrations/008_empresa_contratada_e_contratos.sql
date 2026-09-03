ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS state_registration TEXT,
  ADD COLUMN IF NOT EXISTS municipal_registration TEXT,
  ADD COLUMN IF NOT EXISTS legal_nature TEXT,
  ADD COLUMN IF NOT EXISTS admin_email TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp TEXT,
  ADD COLUMN IF NOT EXISTS address_line TEXT,
  ADD COLUMN IF NOT EXISTS address_number TEXT,
  ADD COLUMN IF NOT EXISTS address_complement TEXT,
  ADD COLUMN IF NOT EXISTS neighborhood TEXT,
  ADD COLUMN IF NOT EXISTS city TEXT,
  ADD COLUMN IF NOT EXISTS state CHAR(2),
  ADD COLUMN IF NOT EXISTS postal_code TEXT,
  ADD COLUMN IF NOT EXISTS legal_representative_name TEXT,
  ADD COLUMN IF NOT EXISTS legal_representative_cpf TEXT,
  ADD COLUMN IF NOT EXISTS technical_manager_name TEXT,
  ADD COLUMN IF NOT EXISTS technical_manager_registry TEXT,
  ADD COLUMN IF NOT EXISTS technical_manager_email TEXT,
  ADD COLUMN IF NOT EXISTS technical_manager_phone TEXT,
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS company_contracts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  process_number TEXT,
  contract_number TEXT,
  contracting_body TEXT NOT NULL DEFAULT 'Universidade Estadual de Londrina',
  starts_on DATE,
  ends_on DATE,
  contract_value NUMERIC(14, 2),
  object_summary TEXT,
  inspector_name TEXT,
  inspector_email TEXT,
  inspector_phone TEXT,
  document_name TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS company_contracts_one_active_idx
  ON company_contracts(company_id) WHERE active = true;
