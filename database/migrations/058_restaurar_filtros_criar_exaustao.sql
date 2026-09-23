-- Restaura a checklist original de filtros e cria a checklist propria de exaustao.
BEGIN;

DELETE FROM service_checklist_fields
WHERE field_order = 113
  AND checklist_id IN (
    SELECT id
    FROM service_checklist_defs
    WHERE service_type = 'filter_cleaning' AND version = 1
  );

UPDATE service_checklist_fields
SET field_order = field_order + 100
WHERE checklist_id IN (
  SELECT id
  FROM service_checklist_defs
  WHERE service_type = 'filter_cleaning' AND version = 1
)
  AND field_order BETWEEN 1 AND 13;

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
      WHEN 1 THEN 'Equipamento desligado antes da limpeza?'
      WHEN 2 THEN 'Filtro lavado com água corrente?'
      WHEN 3 THEN 'Limpeza com escova realizada?'
      WHEN 4 THEN 'Secagem completa antes da recolocação?'
      WHEN 5 THEN 'Integridade física do filtro verificada?'
      WHEN 6 THEN 'Limpeza externa do gabinete realizada?'
      WHEN 7 THEN 'Filtro recolocado corretamente?'
      WHEN 8 THEN 'Dreno desobstruído?'
      WHEN 9 THEN 'Temperatura de entrada'
      WHEN 10 THEN 'Temperatura de saída'
      WHEN 11 THEN 'Foto do filtro limpo e reinstalado'
      WHEN 12 THEN 'Status geral'
      WHEN 13 THEN 'Assinatura do responsável do setor'
    END,
    field_type = CASE
      WHEN c.old_order BETWEEN 1 AND 8 THEN 'yes_no'
      WHEN c.old_order BETWEEN 9 AND 10 THEN 'number'
      WHEN c.old_order = 11 THEN 'photo'
      WHEN c.old_order = 12 THEN 'status'
      WHEN c.old_order = 13 THEN 'signature'
    END,
    required = true,
    min_value = CASE WHEN c.old_order BETWEEN 9 AND 10 THEN 0 ELSE NULL END,
    max_value = CASE WHEN c.old_order BETWEEN 9 AND 10 THEN 50 ELSE NULL END,
    unit = CASE WHEN c.old_order BETWEEN 9 AND 10 THEN chr(176) || 'C' ELSE NULL END,
    help_text = NULL
FROM configured c
WHERE f.id = c.id
  AND c.old_order BETWEEN 1 AND 13;

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, help_text)
SELECT d.id, 13, 'Assinatura do responsável do setor', 'signature', true,
  'Peça para o responsável do setor assinar na tela ao terminar.'
FROM service_checklist_defs d
WHERE d.service_type = 'filter_cleaning'
  AND d.version = 1
  AND NOT EXISTS (
    SELECT 1
    FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = 13
  );

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
SELECT c.id, 'exhaust', '*', 1, true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1
  FROM service_checklist_defs d
  WHERE d.company_id = c.id
    AND d.service_type = 'exhaust'
    AND d.equipment_type = '*'
    AND d.version = 1
);

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, min_value, max_value, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.min_value, v.max_value, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Limpeza do rotor realizada?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (2, 'Correias em bom estado?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (3, 'Lubrificação realizada?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (4, 'Equipamento sem vibração ou ruído anormal?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, 'Marque Não quando houver vibração ou ruído anormal e registre a justificativa.'),
  (5, 'Sensor de acionamento verificado?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (6, 'Filtros e telas limpos?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (7, 'Tensão (V)', 'number', true, 0::numeric, NULL::numeric, 'V'::text, 'Registre a tensão medida.'),
  (8, 'Corrente (A)', 'number', true, 0::numeric, NULL::numeric, 'A'::text, 'Registre a corrente medida.'),
  (9, 'Velocidade do ar (m/s)', 'number', true, 0::numeric, NULL::numeric, 'm/s'::text, 'Registre a velocidade do ar medida.'),
  (10, 'Foto do serviço realizado', 'photo', true, NULL::numeric, NULL::numeric, NULL::text, 'Fotografe o serviço concluído.'),
  (11, 'Status geral', 'status', true, NULL::numeric, NULL::numeric, NULL::text, 'Selecione OK, Pendente ou Reprovado.'),
  (12, 'Assinatura do responsável do setor', 'signature', true, NULL::numeric, NULL::numeric, NULL::text, 'Peça para o responsável do setor assinar na tela ao terminar.')
) AS v(ord, label, field_type, required, min_value, max_value, unit, help_text)
WHERE d.service_type = 'exhaust'
  AND d.equipment_type = '*'
  AND d.version = 1
  AND NOT EXISTS (
    SELECT 1
    FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.ord
  );

UPDATE service_checklist_fields
SET label = 'Equipamento sem vibração ou ruído anormal?',
    help_text = 'Marque Não quando houver vibração ou ruído anormal e registre a justificativa.'
WHERE field_order = 4
  AND checklist_id IN (
    SELECT id
    FROM service_checklist_defs
    WHERE service_type = 'exhaust' AND version = 1
  );

COMMIT;
