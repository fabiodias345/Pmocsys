-- Checklist técnico e sanitário dos dutos.
-- A identificação e as evidências de início/fim são comuns a todos os serviços.

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
SELECT c.id, 'duct', '*', 1, true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM service_checklist_defs d
  WHERE d.company_id = c.id
    AND d.service_type = 'duct'
    AND d.equipment_type = '*'
);

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, U&'Danos no isolamento identificados?', 'yes_no', true, NULL, 'Inspeção do revestimento dos dutos.'),
  (2, U&'Limpeza mecânica com robô realizada?', 'yes_no', true, NULL, 'Confirmação do uso da câmera robotizada.'),
  (3, U&'Grelhas e difusores limpos?', 'yes_no', true, NULL, 'Higienização dos elementos terminais de ar.'),
  (4, U&'Selos de inspeção recompostos?', 'yes_no', true, NULL, 'Reconstituição da vedação após a abertura para limpeza.'),
  (5, U&'Umidade ou mofo identificados?', 'yes_no', true, NULL, 'Inspeção de contaminantes no interior da tubulação.'),
  (6, U&'Temperatura de saída do duto (\00B0C)', 'number', true, U&'\00B0C', 'Medição do ar na saída do duto após o serviço.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'duct'
  AND d.equipment_type = '*'
  AND d.active = true
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.ord
  );
