-- Checklist de pressao do APK.

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
SELECT c.id, 'pressure', '*', 1, true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM service_checklist_defs d
  WHERE d.company_id = c.id AND d.service_type = 'pressure'
    AND d.equipment_type = '*' AND d.version = 1
);

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Foto do manômetro', 'photo', true, NULL, 'Fotografia obrigatória do visor com a leitura.'),
  (2, 'Foto da vedação', 'photo', true, NULL, 'Fotografia da vedação da porta.'),
  (3, 'Pressão aferida (Pa)', 'number', true, 'Pa', 'Informe o valor numérico da medição de pressão.'),
  (4, 'Tipo de sala', 'status', true, NULL, 'Selecione Sala Positiva ou Sala Negativa.'),
  (5, 'Conformidade com padrão?', 'yes_no', true, NULL, 'Verifique se a pressão está dentro dos limites.'),
  (6, 'Vedação das portas em bom estado?', 'yes_no', true, NULL, 'Inspecione a vedação das portas.'),
  (7, 'Mola da porta funcionando?', 'yes_no', true, NULL, 'Verifique o funcionamento mecânico da porta.'),
  (8, 'Status do filtro HEPA', 'status', true, NULL, 'Selecione OK, Sujo, Danificado ou Sem Acesso.'),
  (9, 'Status da sala', 'status', true, NULL, 'Selecione Segura para uso, Risco de Contaminação ou Restrita.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'pressure' AND d.equipment_type = '*' AND d.version = 1
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.ord
  );
