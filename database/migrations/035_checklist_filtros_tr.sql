-- Complementa o checklist de filtros conforme o Termo de Referencia,
-- preservando as definicoes ja utilizadas pela operacao.
ALTER TABLE service_checklist_fields
  DROP CONSTRAINT IF EXISTS service_checklist_fields_field_type_check;

ALTER TABLE service_checklist_fields
  ADD CONSTRAINT service_checklist_fields_field_type_check
  CHECK (field_type IN ('yes_no', 'text', 'number', 'photo', 'signature', 'status'));

-- A assinatura deve permanecer no encerramento, depois das medicoes e do status.
UPDATE service_checklist_fields
SET field_order = 15
WHERE checklist_id IN (
  SELECT id FROM service_checklist_defs
  WHERE service_type = 'filter_cleaning' AND version = 1
)
  AND field_type = 'signature';

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, min_value, max_value, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.min_value, v.max_value, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (8, 'Equipamento desligado antes da limpeza?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, 'Confirme o desligamento antes de iniciar.'),
  (9, 'Limpeza com escova realizada?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, 'Utilize escova macia sem danificar a malha.'),
  (10, 'Limpeza externa do gabinete realizada?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (11, 'Dreno desobstruido?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (12, 'Temperatura de entrada', 'number', true, 0::numeric, 50::numeric, '°C'::text, 'Medicao no retorno do ar.'),
  (13, 'Temperatura de insuflamento', 'number', true, 0::numeric, 50::numeric, '°C'::text, 'Medicao na saida do ar.'),
  (14, 'Status geral', 'status', true, NULL::numeric, NULL::numeric, NULL::text, 'Selecione OK, Pendente ou Reprovado.')
) AS v(ord, label, field_type, required, min_value, max_value, unit, help_text)
WHERE d.service_type = 'filter_cleaning' AND d.version = 1
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.label = v.label
  );
