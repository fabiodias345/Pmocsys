WITH desired AS (
  SELECT e.id, CASE
    WHEN upper(trim(e.location)) IN ('CC', 'CME', 'PREPARO CME') THEN 'ALTA'
    WHEN upper(trim(e.location)) ~ '^UTI([[:space:]]|$)' THEN 'MEDIA'
    ELSE 'BAIXA'
  END AS criticality
  FROM equipment e
  JOIN units u ON u.id = e.unit_id
  JOIN establishments est ON est.id = COALESCE(e.establishment_id, u.establishment_id)
  WHERE e.active AND u.location_code = 'HU' AND est.code = 'HU'
    AND upper(trim(COALESCE(e.location, ''))) <> 'UCC'
)
UPDATE equipment e SET criticality = desired.criticality
FROM desired
WHERE e.id = desired.id AND e.criticality IS DISTINCT FROM desired.criticality;
