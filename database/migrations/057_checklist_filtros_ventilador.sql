-- Atualiza a checklist de filtros para verificações e medições do ventilador.
-- Mantém a evidência inicial, foto final, status e assinatura do fluxo existente.
BEGIN;

UPDATE service_checklist_fields
SET field_order = field_order + 100
WHERE checklist_id IN (
  SELECT id
  FROM service_checklist_defs
  WHERE service_type = 'filter_cleaning' AND version = 1
);

WITH defs AS (
  SELECT id
  FROM service_checklist_defs
  WHERE service_type = 'filter_cleaning' AND version = 1
), configured AS (
  SELECT f.id, f.field_order - 100 AS old_order
  FROM service_checklist_fields f
  JOIN defs d ON d.id = f.checklist_id
)
UPDATE service_checklist_fields f
SET field_order = c.old_order,
    label = CASE c.old_order
      WHEN 1 THEN 'Limpeza do rotor realizada?'
      WHEN 2 THEN 'Correias em bom estado?'
      WHEN 3 THEN 'Lubrificação realizada?'
      WHEN 4 THEN 'Vibração ou ruído anormal?'
      WHEN 5 THEN 'Sensor de acionamento verificado?'
      WHEN 6 THEN 'Filtros e telas limpos?'
      WHEN 7 THEN 'Tensão'
      WHEN 8 THEN 'Corrente'
      WHEN 9 THEN 'Velocidade do ar'
      WHEN 10 THEN 'Foto do serviço realizado'
      WHEN 11 THEN 'Status geral'
      WHEN 12 THEN 'Assinatura do responsável do setor'
    END,
    field_type = CASE
      WHEN c.old_order BETWEEN 1 AND 6 THEN 'yes_no'
      WHEN c.old_order BETWEEN 7 AND 9 THEN 'number'
      WHEN c.old_order = 10 THEN 'photo'
      WHEN c.old_order = 11 THEN 'status'
      WHEN c.old_order = 12 THEN 'signature'
    END,
    required = true,
    min_value = CASE WHEN c.old_order BETWEEN 7 AND 9 THEN 0 ELSE NULL END,
    max_value = NULL,
    unit = CASE c.old_order
      WHEN 7 THEN 'V'
      WHEN 8 THEN 'A'
      WHEN 9 THEN 'm/s'
      ELSE NULL
    END,
    help_text = CASE c.old_order
      WHEN 4 THEN 'Marque Sim quando houver vibração ou ruído anormal e registre a justificativa.'
      WHEN 7 THEN 'Informe a tensão medida em volts.'
      WHEN 8 THEN 'Informe a corrente medida em amperes.'
      WHEN 9 THEN 'Informe a velocidade do ar medida em metros por segundo.'
      ELSE NULL
    END
FROM configured c
WHERE f.id = c.id
  AND c.old_order BETWEEN 1 AND 12;

DELETE FROM service_checklist_fields f
USING service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'filter_cleaning'
  AND d.version = 1
  AND f.field_order = 113;

COMMIT;
