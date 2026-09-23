-- Primeira etapa: muda apenas o nome exibido; os codigos HE e HU continuam internos.
UPDATE establishments
SET name = 'HU'
WHERE code = 'HU';

UPDATE establishments
SET name = 'AEHU'
WHERE code = 'HE';
