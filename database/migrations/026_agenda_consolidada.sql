-- Agenda preventiva consolidada: condensadora anual, clima e estados operacionais.

ALTER TABLE agenda_services
  ADD COLUMN IF NOT EXISTS weather_reason TEXT,
  ADD COLUMN IF NOT EXISTS weather_checked_at TIMESTAMPTZ;

ALTER TABLE agenda_services DROP CONSTRAINT IF EXISTS agenda_services_service_type_check;
ALTER TABLE agenda_services ADD CONSTRAINT agenda_services_service_type_check
  CHECK (service_type IN ('filter_cleaning', 'hygienization', 'condenser_cleaning'));

ALTER TABLE agenda_services DROP CONSTRAINT IF EXISTS agenda_services_status_check;
ALTER TABLE agenda_services ADD CONSTRAINT agenda_services_status_check
  CHECK (status IN ('planned', 'released', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity', 'completed', 'cancelled'));

DROP INDEX IF EXISTS agenda_services_open_unique_idx;
CREATE UNIQUE INDEX IF NOT EXISTS agenda_services_open_unique_idx
  ON agenda_services (equipment_id, service_type)
  WHERE status IN ('planned', 'released', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity');

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version)
SELECT c.id, 'condenser_cleaning', '*', 1
FROM companies c
WHERE NOT EXISTS (
  SELECT 1 FROM service_checklist_defs d
  WHERE d.company_id = c.id AND d.service_type = 'condenser_cleaning'
    AND d.equipment_type = '*' AND d.version = 1
);

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Foto da condensadora antes do serviço', 'photo', true, 'Registre a condição inicial da unidade externa.'),
  (2, 'Condição climática segura para execução', 'yes_no', true, 'Não execute a lavagem sob chuva ou risco de chuva.'),
  (3, 'Condensadora lavada', 'yes_no', true, 'Lave a unidade externa conforme procedimento técnico.'),
  (4, 'Aletas e gabinete inspecionados', 'yes_no', true, 'Confira sujeira, danos e obstruções.'),
  (5, 'Foto da condensadora depois do serviço', 'photo', true, 'Registre a unidade externa após a limpeza.'),
  (6, 'Assinatura do responsável do setor', 'signature', true, 'Colete a assinatura ao finalizar o serviço.')
) AS v(ord, label, field_type, required, help_text)
WHERE d.service_type = 'condenser_cleaning' AND d.equipment_type = '*' AND d.version = 1
  AND NOT EXISTS (SELECT 1 FROM service_checklist_fields f WHERE f.checklist_id = d.id);
