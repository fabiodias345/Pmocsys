CREATE TABLE IF NOT EXISTS assistant_certifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  assistant_id BIGINT NOT NULL REFERENCES assistants(id) ON DELETE CASCADE,
  certification_type TEXT NOT NULL CHECK (certification_type IN ('NR10', 'NR11', 'NR12', 'NR35')),
  completed_on DATE NOT NULL,
  expires_on DATE,
  certificate_name TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (assistant_id, certification_type)
);

CREATE INDEX IF NOT EXISTS assistant_certifications_expiry_idx ON assistant_certifications(assistant_id, expires_on);
