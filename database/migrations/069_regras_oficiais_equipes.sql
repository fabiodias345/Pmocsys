-- Sincroniza as equipes oficiais com docs/regras-agenda-operacional.md.
-- Nomes podem incluir prefixos de demonstração ou sufixos de identificação.
UPDATE teams t
SET role = CASE
  WHEN t.name ~* 'equipe.*[^0-9]0*1([^0-9]|$)' THEN 'filter'
  WHEN t.name ~* 'equipe.*[^0-9]0*2([^0-9]|$)' THEN 'hygienization'
  WHEN t.name ~* 'equipe.*[^0-9]0*3([^0-9]|$)' THEN 'corrective'
END
FROM establishments e
WHERE e.id = t.establishment_id
  AND e.code = 'HU'
  AND t.active = true
  AND t.role IN ('general', 'filter', 'hygienization', 'corrective')
  AND t.name ~* 'equipe.*[^0-9]0*[123]([^0-9]|$)';

UPDATE teams t
SET role = 'general'
FROM establishments e
WHERE e.id = t.establishment_id
  AND e.code IN ('HE', 'AEHU')
  AND t.active = true
  AND t.role IN ('general', 'filter', 'hygienization', 'corrective')
  AND t.name ~* 'equipe';
