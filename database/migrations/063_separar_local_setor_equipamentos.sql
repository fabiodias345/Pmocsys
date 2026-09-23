-- A frota importada usa o formato ESTABELECIMENTO/LOCAL/SETOR.
-- O estabelecimento já é uma coluna própria; ficam apenas local e setor.
WITH parsed AS (
  SELECT id,
         regexp_split_to_array(trim(both '/' FROM replace(location, ' / ', '/')), '/') AS parts
  FROM equipment
  WHERE location IS NOT NULL
    AND split_part(trim(both '/' FROM location), '/', 1) IN ('HU', 'AEHU', 'HE')
)
UPDATE equipment e
SET location = NULLIF(trim(p.parts[2]), ''),
    sector = NULLIF(trim(array_to_string(p.parts[3:array_length(p.parts, 1)], ' / ')), '')
FROM parsed p
WHERE e.id = p.id
  AND array_length(p.parts, 1) >= 2;
