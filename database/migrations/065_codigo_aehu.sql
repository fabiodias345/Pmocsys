-- Segunda etapa: HE deixa de ser codigo interno e passa a AEHU.
ALTER TABLE establishments DROP CONSTRAINT IF EXISTS establishments_code_check;
ALTER TABLE establishments
  ADD CONSTRAINT establishments_code_check CHECK (code IN ('HU', 'AEHU'));

UPDATE establishments
SET code = 'AEHU', name = 'AEHU'
WHERE code = 'HE';
