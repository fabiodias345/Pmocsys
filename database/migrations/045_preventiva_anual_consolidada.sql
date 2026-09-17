-- Ciclo anual consolidado: uma preventiva pode ter duas visitas, mas uma unica ficha.
CREATE TABLE IF NOT EXISTS preventive_cycles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  equipment_id BIGINT NOT NULL REFERENCES equipment(id),
  cycle_year INT NOT NULL,
  first_implementation BOOLEAN NOT NULL DEFAULT false,
  condenser_due BOOLEAN NOT NULL DEFAULT true,
  manual_inclusion_reason TEXT,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'partially_completed', 'pending_weather', 'completed', 'cancelled')),
  evaporator_started_at TIMESTAMPTZ,
  evaporator_completed_at TIMESTAMPTZ,
  condenser_started_at TIMESTAMPTZ,
  condenser_completed_at TIMESTAMPTZ,
  responsible JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (equipment_id, cycle_year)
);

ALTER TABLE agenda_services
  ADD COLUMN IF NOT EXISTS preventive_cycle_id BIGINT REFERENCES preventive_cycles(id),
  ADD COLUMN IF NOT EXISTS preventive_stage TEXT CHECK (preventive_stage IS NULL OR preventive_stage IN ('evaporator', 'condenser'));

CREATE UNIQUE INDEX IF NOT EXISTS preventive_cycle_stage_unique_idx
  ON agenda_services (preventive_cycle_id, preventive_stage)
  WHERE preventive_cycle_id IS NOT NULL AND status <> 'cancelled';

-- O ciclo de cada unidade passa a ter seu proprio checklist. A assinatura fica
-- no ciclo e nao bloqueia o envio intermediario da evaporadora.
DELETE FROM service_checklist_fields
WHERE checklist_id IN (
  SELECT id FROM service_checklist_defs
  WHERE service_type IN ('hygienization', 'condenser_cleaning') AND version = 1
);

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Foto da evaporadora antes', 'photo', true, NULL, 'Registre a unidade interna antes da higienizacao.'),
  (2, 'Desmontagem realizada', 'yes_no', true, NULL, 'Informe se houve desmontagem.'),
  (3, 'Lavagem quimica realizada', 'yes_no', true, NULL, 'Informe se a lavagem quimica foi realizada.'),
  (4, 'Dreno e bandeja limpos', 'yes_no', true, NULL, 'Verifique escoamento e limpeza.'),
  (5, 'Antibactericida/antifungo aplicado no trocador', 'yes_no', true, NULL, 'Registre a aplicacao no trocador.'),
  (6, 'Ruido ou vibracao anormal identificado', 'yes_no', true, NULL, 'Marque sim quando houver anormalidade e descreva nas observacoes.'),
  (7, 'Foto da evaporadora depois', 'photo', true, NULL, 'Registre o resultado da higienizacao.'),
  (8, 'Tensao da evaporadora', 'number', true, 'V', 'Registre o valor ou nao se aplica com justificativa.'),
  (9, 'Corrente da evaporadora', 'number', true, 'A', 'Registre o valor ou nao se aplica com justificativa.'),
  (10, 'Temperatura de retorno da evaporadora', 'number', true, 'C', 'Registre o valor ou nao se aplica com justificativa.'),
  (11, 'Temperatura de insuflamento da evaporadora', 'number', true, 'C', 'Registre o valor ou nao se aplica com justificativa.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'hygienization' AND d.version = 1;

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Foto da condensadora antes', 'photo', true, NULL, 'Registre a unidade externa antes da limpeza.'),
  (2, 'Desmontagem realizada', 'yes_no', true, NULL, 'Informe se houve desmontagem.'),
  (3, 'Lavagem realizada', 'yes_no', true, NULL, 'Informe se a unidade externa foi lavada.'),
  (4, 'Ruido ou vibracao anormal identificado', 'yes_no', true, NULL, 'Registre anormalidades nas observacoes.'),
  (5, 'Vazamento identificado', 'yes_no', true, NULL, 'Registre anormalidades nas observacoes.'),
  (6, 'Verificacao eletrica realizada', 'yes_no', true, NULL, 'Confira conexoes e protecoes.'),
  (7, 'Isolamento da linha frigorigena em bom estado', 'yes_no', true, NULL, 'Confira o isolamento.'),
  (8, 'Metros de isolamento trocados', 'number', true, 'm', 'Use zero quando nenhum trecho foi trocado.'),
  (9, 'Foto da condensadora depois', 'photo', true, NULL, 'Registre o resultado da limpeza.'),
  (10, 'Pressao da linha frigorigena', 'number', true, 'PSI', 'Obrigatorio quando a condensadora fizer parte do ciclo.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'condenser_cleaning' AND d.version = 1;
