-- Papéis das equipes na agenda preventiva:
--   general      → limpeza de filtro + higienização (ex.: Equipe 5 do HE)
--   filter       → apenas limpeza de filtro; higienização só quando não sobrar filtro (Equipes 1 e 2)
--   hygienization→ apenas higienização (Equipe 3)
--   corrective   → corretiva; na agenda preventiva entra na higienização apenas se não houver corretiva aberta (Equipe 4)

ALTER TABLE teams ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'general'
  CHECK (role IN ('general', 'filter', 'hygienization', 'corrective'));

-- Aplica os papéis do seed padrão (Equipe 1 a 4 no HU, Equipe 5 no HE).
UPDATE teams
SET role = CASE name
  WHEN 'Equipe 1' THEN 'filter'
  WHEN 'Equipe 2' THEN 'filter'
  WHEN 'Equipe 3' THEN 'hygienization'
  WHEN 'Equipe 4' THEN 'corrective'
  ELSE 'general'
END
WHERE name IN ('Equipe 1', 'Equipe 2', 'Equipe 3', 'Equipe 4', 'Equipe 5');
