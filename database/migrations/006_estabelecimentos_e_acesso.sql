CREATE TABLE IF NOT EXISTS establishments (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  code TEXT NOT NULL CHECK (code IN ('HU', 'HE')),
  name TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (company_id, code)
);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS establishment_id BIGINT REFERENCES establishments(id);

ALTER TABLE units
  ADD COLUMN IF NOT EXISTS establishment_id BIGINT REFERENCES establishments(id);

ALTER TABLE equipment
  ADD COLUMN IF NOT EXISTS establishment_id BIGINT REFERENCES establishments(id),
  ADD COLUMN IF NOT EXISTS sector TEXT;

CREATE INDEX IF NOT EXISTS establishments_company_id_idx ON establishments (company_id);
CREATE INDEX IF NOT EXISTS users_establishment_id_idx ON users (establishment_id);
CREATE INDEX IF NOT EXISTS units_establishment_id_idx ON units (establishment_id);
CREATE INDEX IF NOT EXISTS equipment_sector_idx ON equipment (sector);

INSERT INTO establishments (company_id, code, name)
SELECT c.id, item.code, item.name
FROM companies c
CROSS JOIN (VALUES ('HU', 'Hospital Universitario'), ('HE', 'Hospital de Especialidade')) AS item(code, name)
ON CONFLICT (company_id, code) DO NOTHING;

UPDATE units u
SET establishment_id = e.id
FROM establishments e, clients c
WHERE c.id = u.client_id AND c.company_id = e.company_id AND u.establishment_id IS NULL
  AND (upper(u.name) = e.code OR upper(c.name) LIKE '%' || e.code || '%');


