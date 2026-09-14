-- Checklist padronizado de corretiva. Mantem a versao anterior no historico,
-- mas deixa somente a versao atual ativa para novas execucoes.

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
SELECT c.id, 'corrective', '*', 2, true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1
  FROM service_checklist_defs d
  WHERE d.company_id = c.id
    AND d.service_type = 'corrective'
    AND d.equipment_type = '*'
    AND d.version = 2
);

UPDATE service_checklist_defs
SET active = (version = 2), updated_at = now()
WHERE service_type = 'corrective' AND equipment_type = '*';

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Serviço realizado', 'text', true, NULL, 'Descreva as ações técnicas executadas.'),
  (2, 'Peças trocadas', 'text', false, NULL, 'Liste os componentes substituídos. Informe modelo quando aplicável.'),
  (3, 'NF / Requisição', 'text', false, NULL, 'Número da nota fiscal ou requisição informado pela web.'),
  (4, 'Isolamento da linha em bom estado?', 'yes_no', true, NULL, 'Verificação técnica após o reparo.'),
  (5, 'Metros de isolamento trocados', 'number', false, 'm', 'Informe o quantitativo substituído, quando aplicável.'),
  (6, 'Higienização pós-serviço realizada?', 'yes_no', true, NULL, 'Confirme a higienização após a intervenção.'),
  (7, 'Tensão (V)', 'number', false, 'V', 'Registre a tensão medida.'),
  (8, 'Corrente (A)', 'number', false, 'A', 'Registre a corrente medida.'),
  (9, 'Pressão (PSI)', 'number', false, 'PSI', 'Registre a pressão medida.'),
  (10, 'Temperatura de insuflamento (°C)', 'number', false, '°C', 'Registre a temperatura de insuflamento.'),
  (11, 'Foto da condição encontrada', 'photo', true, NULL, 'Fotografe a condição ou componente antes da intervenção.'),
  (12, 'Foto do equipamento após o reparo', 'photo', true, NULL, 'Fotografe o equipamento funcionando após o reparo.'),
  (13, 'Assinatura do responsável do setor', 'signature', true, NULL, 'Colete a assinatura ao finalizar o serviço.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'corrective'
  AND d.equipment_type = '*'
  AND d.version = 2
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.ord
  );
