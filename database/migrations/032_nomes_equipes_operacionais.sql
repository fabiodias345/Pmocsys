UPDATE teams t
SET name = CASE
  WHEN e.code IN ('HE', 'AEHU') THEN 'Equipe AEHU — Fixa'
  WHEN t.name = 'Equipe 1' THEN 'Equipe HU 1 — Alfa'
  WHEN t.name = 'Equipe 2' THEN 'Equipe HU 2 — Bravo'
  WHEN t.name = 'Equipe 3' THEN 'Equipe HU 3 — Charlie'
  ELSE t.name
END
FROM establishments e
WHERE e.id = t.establishment_id
  AND t.name IN ('Equipe 1', 'Equipe 2', 'Equipe 3', 'Equipe 4')
  AND t.active = true;
