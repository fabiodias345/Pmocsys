-- Estrutura operacional fixa: quatro equipes no HU e uma na AEHU (HE).
-- Os integrantes podem ser alterados em team_compositions; as equipes não.

ALTER TABLE teams
  ADD COLUMN IF NOT EXISTS is_fixed BOOLEAN NOT NULL DEFAULT false;

UPDATE teams
SET is_fixed = true
WHERE name IN ('Equipe 1', 'Equipe 2', 'Equipe 3', 'Equipe 4', 'Equipe 5');

INSERT INTO teams (
  company_id,
  establishment_id,
  name,
  capacity_minutes,
  role,
  sort,
  is_fixed
)
SELECT
  c.id,
  e.id,
  fixed.name,
  480,
  fixed.role,
  fixed.sort,
  true
FROM companies c
JOIN establishments e ON e.company_id = c.id
JOIN (
  VALUES
    ('HU', 'Equipe 1', 'filter', 1),
    ('HU', 'Equipe 2', 'filter', 2),
    ('HU', 'Equipe 3', 'hygienization', 3),
    ('HU', 'Equipe 4', 'corrective', 4),
    ('HE', 'Equipe 5', 'general', 5)
) AS fixed(establishment_code, name, role, sort)
  ON fixed.establishment_code = e.code
ON CONFLICT (company_id, name) DO UPDATE
SET is_fixed = true;
