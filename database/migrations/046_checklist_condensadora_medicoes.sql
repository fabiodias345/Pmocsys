-- Ajusta a linguagem da inspeção e completa as medições elétricas da condensadora.
UPDATE service_checklist_fields f
SET label = 'Equipamento sem ruido ou vibracao anormal?',
    help_text = 'Responda Sim quando o equipamento estiver normal. Responda Nao somente se houver ruido ou vibracao e descreva a anormalidade.'
FROM service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'condenser_cleaning'
  AND d.version = 1
  AND f.field_order = 4;

UPDATE service_checklist_fields f
SET label = 'Equipamento sem vazamento?',
    help_text = 'Responda Sim quando nao houver vazamento. Responda Nao somente se identificar vazamento e descreva a anormalidade.'
FROM service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'condenser_cleaning'
  AND d.version = 1
  AND f.field_order = 5;

UPDATE service_checklist_fields f
SET field_order = 12,
    label = 'Pressao da linha frigorigena',
    unit = 'PSI',
    help_text = 'Registre a pressao medida em PSI.'
FROM service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'condenser_cleaning'
  AND d.version = 1
  AND f.field_order = 10;

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.field_order, v.label, 'number', true, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (10, 'Tensao da condensadora', 'V', 'Registre a tensao medida na condensadora.'),
  (11, 'Corrente da condensadora', 'A', 'Registre a corrente medida na condensadora.')
) AS v(field_order, label, unit, help_text)
WHERE d.service_type = 'condenser_cleaning'
  AND d.version = 1
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.field_order
  );
