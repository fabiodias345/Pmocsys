-- Ajusta o checklist corretivo conforme o fluxo operacional aprovado.
-- A versão anterior permanece preservada para auditoria histórica.

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
SELECT d.company_id, 'corrective', d.equipment_type, 3, true
FROM service_checklist_defs d
WHERE d.service_type = 'corrective'
  AND d.active = true
  AND NOT EXISTS (
    SELECT 1
    FROM service_checklist_defs current_def
    WHERE current_def.company_id = d.company_id
      AND current_def.service_type = 'corrective'
      AND current_def.equipment_type = d.equipment_type
      AND current_def.version = 3
  );

UPDATE service_checklist_defs
SET active = false, updated_at = now()
WHERE service_type = 'corrective' AND version < 3;

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Serviço realizado', 'text', true, NULL, 'Descreva as ações técnicas executadas.'),
  (2, 'Peças trocadas?', 'yes_no', true, NULL, 'Informe se algum componente foi substituído.'),
  (3, 'Quais peças foram trocadas?', 'text', false, NULL, 'Obrigatório quando a resposta anterior for Sim.'),
  (4, 'Isolamento da linha está em bom estado?', 'yes_no', true, NULL, 'Verificação técnica pós-reparo.'),
  (5, 'Metros de isolamento trocados', 'number', false, 'm', 'Obrigatório quando o isolamento não estiver em bom estado.'),
  (6, 'Higienização pós-serviço realizada?', 'yes_no', true, NULL, 'A higienização pós-serviço é obrigatória.'),
  (7, 'Tensão (V)', 'number', true, 'V', 'Registre a tensão medida.'),
  (8, 'Corrente (A)', 'number', true, 'A', 'Registre a corrente medida.'),
  (9, 'Pressão (PSI)', 'number', true, 'PSI', 'Registre a pressão medida.'),
  (10, 'Temperatura de insuflamento (°C)', 'number', true, '°C', 'Registre a temperatura de insuflamento.'),
  (11, 'Temperatura de retorno (°C)', 'number', true, '°C', 'Registre a temperatura de retorno.'),
  (12, 'Foto do equipamento após o reparo', 'photo', true, NULL, 'Fotografe o equipamento após o reparo.'),
  (13, 'Assinatura do responsável do setor', 'signature', true, NULL, 'Colete a assinatura ao finalizar o serviço.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'corrective'
  AND d.version = 3
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.ord
  );
