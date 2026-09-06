CREATE TABLE IF NOT EXISTS technicians (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  full_name TEXT NOT NULL,
  login TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, login)
);

CREATE TABLE IF NOT EXISTS assistants (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  full_name TEXT NOT NULL,
  phone TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS team_compositions (
  team_id BIGINT PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  technician_id BIGINT NOT NULL REFERENCES technicians(id),
  assistant_id BIGINT NOT NULL REFERENCES assistants(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (technician_id),
  UNIQUE (assistant_id)
);

CREATE TABLE IF NOT EXISTS technician_certifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  technician_id BIGINT NOT NULL REFERENCES technicians(id) ON DELETE CASCADE,
  certification_type TEXT NOT NULL CHECK (certification_type IN ('NR10', 'NR11', 'NR12', 'NR35')),
  completed_on DATE NOT NULL,
  expires_on DATE,
  certificate_name TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (technician_id, certification_type)
);

CREATE INDEX IF NOT EXISTS technicians_company_active_idx ON technicians(company_id, active);
CREATE INDEX IF NOT EXISTS assistants_company_active_idx ON assistants(company_id, active);
CREATE INDEX IF NOT EXISTS technician_certifications_expiry_idx ON technician_certifications(technician_id, expires_on);
