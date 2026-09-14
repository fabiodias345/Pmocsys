-- Ajusta o checklist de filtros para a ordem final aprovada.
-- A foto inicial, GPS e horario de inicio ficam nos registros de evidencia do APK.
BEGIN;

UPDATE service_checklist_fields
SET field_order = field_order + 100
WHERE checklist_id IN (
  SELECT id FROM service_checklist_defs
  WHERE service_type = 'filter_cleaning' AND version = 1
);

WITH defs AS (
  SELECT id FROM service_checklist_defs
  WHERE service_type = 'filter_cleaning' AND version = 1
), configured AS (
  SELECT f.id, f.field_order - 100 AS old_order
  FROM service_checklist_fields f
  JOIN defs d ON d.id = f.checklist_id
)
UPDATE service_checklist_fields f
SET field_order = CASE c.old_order
  WHEN 8 THEN 1
  WHEN 2 THEN 2
  WHEN 9 THEN 3
  WHEN 3 THEN 4
  WHEN 4 THEN 5
  WHEN 10 THEN 6
  WHEN 5 THEN 7
  WHEN 11 THEN 8
  WHEN 12 THEN 9
  WHEN 13 THEN 10
  WHEN 7 THEN 11
  WHEN 14 THEN 12
  WHEN 15 THEN 13
END,
label = CASE c.old_order
  WHEN 8 THEN 'Equipamento desligado antes da limpeza?'
  WHEN 2 THEN 'Filtro lavado com agua corrente?'
  WHEN 9 THEN 'Limpeza com escova realizada?'
  WHEN 3 THEN 'Secagem completa antes da recolocacao?'
  WHEN 4 THEN 'Integridade fisica do filtro verificada?'
  WHEN 10 THEN 'Limpeza externa do gabinete realizada?'
  WHEN 5 THEN 'Filtro recolocado corretamente?'
  WHEN 11 THEN 'Dreno desobstruido?'
  WHEN 12 THEN 'Temperatura de entrada'
  WHEN 13 THEN 'Temperatura de saida'
  WHEN 7 THEN 'Foto do filtro limpo e reinstalado'
  WHEN 14 THEN 'Status geral'
  WHEN 15 THEN 'Assinatura do responsavel do setor'
END,
field_type = CASE c.old_order
  WHEN 12 THEN 'number'
  WHEN 13 THEN 'number'
  WHEN 7 THEN 'photo'
  WHEN 14 THEN 'status'
  WHEN 15 THEN 'signature'
  ELSE 'yes_no'
END,
unit = CASE WHEN c.old_order IN (12, 13) THEN chr(176) || 'C' ELSE NULL END,
help_text = NULL,
required = true
FROM configured c
WHERE f.id = c.id
  AND c.old_order IN (2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15);

DELETE FROM service_checklist_fields f
USING service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'filter_cleaning'
  AND d.version = 1
  AND f.field_order IN (101, 106);

UPDATE service_checklist_fields f
SET min_value = 0, max_value = 50
FROM service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'filter_cleaning'
  AND d.version = 1
  AND f.field_type = 'number';

COMMIT;
