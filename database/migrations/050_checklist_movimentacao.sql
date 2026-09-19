-- Checklist de movimentacao do APK.

ALTER TABLE service_checklist_fields
  DROP CONSTRAINT IF EXISTS service_checklist_fields_field_type_check;

ALTER TABLE service_checklist_fields
  ADD CONSTRAINT service_checklist_fields_field_type_check
  CHECK (field_type IN ('yes_no', 'text', 'number', 'photo', 'signature', 'status'));

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
SELECT c.id, 'movement', '*', 1, true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1
  FROM service_checklist_defs d
  WHERE d.company_id = c.id
    AND d.service_type = 'movement'
    AND d.equipment_type = '*'
    AND d.version = 1
);

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Tipo de movimentação', 'status', true, NULL, 'Selecione Instalação, Retirada ou Transferência.'),
  (2, 'Motivo', 'text', true, NULL, 'Justifique a movimentação.'),
  (3, 'Setor de destino', 'text', true, NULL, 'Informe o local para onde o equipamento será levado.'),
  (4, 'Estado do equipamento', 'status', true, NULL, 'Selecione Operacional, Com Defeito ou Para Manutenção.'),
  (5, 'Acessórios', 'text', false, NULL, 'Liste os acessórios que acompanham o equipamento.'),
  (6, 'Proteção para transporte realizada?', 'yes_no', true, NULL, 'Verifique o acondicionamento do equipamento.'),
  (7, 'O equipamento pode ser instalado no destino sem realizar isolamento da área?', 'yes_no', true, NULL, 'Responda Não quando for necessário realizar isolamento da área.'),
  (8, 'Metros estimados de isolamento', 'number', false, 'm', 'Informe o quantitativo quando aplicavel.'),
  (9, 'Foto destino', 'photo', true, NULL, 'Registre o local de destino ou instalação.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'movement'
  AND d.equipment_type = '*'
  AND d.version = 1
  AND NOT EXISTS (
    SELECT 1
    FROM service_checklist_fields f
    WHERE f.checklist_id = d.id
      AND f.field_order = v.ord
  );
