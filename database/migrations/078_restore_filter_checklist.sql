-- Restore the filter checklist for companies created without the optional seed.
INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
SELECT c.id, 'filter_cleaning', '*', 1, true
FROM companies c
ON CONFLICT (company_id, service_type, equipment_type, version) DO NOTHING;

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, min_value, max_value, unit)
SELECT d.id, v.field_order, v.label, v.field_type, true, v.min_value, v.max_value, v.unit
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Equipamento desligado antes da limpeza?', 'yes_no', NULL::numeric, NULL::numeric, NULL::text),
  (2, 'Filtro lavado com água corrente?', 'yes_no', NULL, NULL, NULL),
  (3, 'Limpeza com escova realizada?', 'yes_no', NULL, NULL, NULL),
  (4, 'Secagem completa antes da recolocação?', 'yes_no', NULL, NULL, NULL),
  (5, 'Integridade física do filtro verificada?', 'yes_no', NULL, NULL, NULL),
  (6, 'Limpeza externa do gabinete realizada?', 'yes_no', NULL, NULL, NULL),
  (7, 'Filtro recolocado corretamente?', 'yes_no', NULL, NULL, NULL),
  (8, 'Dreno desobstruído?', 'yes_no', NULL, NULL, NULL),
  (9, 'Temperatura de entrada', 'number', 0, 50, chr(176) || 'C'),
  (10, 'Temperatura de saída', 'number', 0, 50, chr(176) || 'C'),
  (11, 'Foto do filtro limpo e reinstalado', 'photo', NULL, NULL, NULL),
  (12, 'Status geral', 'status', NULL, NULL, NULL),
  (13, 'Assinatura do responsável do setor', 'signature', NULL, NULL, NULL)
) AS v(field_order, label, field_type, min_value, max_value, unit)
WHERE d.service_type = 'filter_cleaning' AND d.equipment_type = '*' AND d.version = 1
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.field_order
  );
