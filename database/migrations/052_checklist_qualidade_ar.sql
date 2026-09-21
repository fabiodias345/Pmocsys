-- Checklist 7 - Qualidade do Ar Interior (QAI).

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
SELECT c.id, 'air_quality', '*', 1, true
FROM companies c
WHERE NOT EXISTS (
  SELECT 1
  FROM service_checklist_defs d
  WHERE d.company_id = c.id
    AND d.service_type = 'air_quality'
    AND d.equipment_type = '*'
    AND d.version = 1
);

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Código QRCODE/Sala', 'text', true, NULL, 'Informe o código QRCODE e a identificação da sala.'),
  (2, 'Ponto de coleta', 'text', true, NULL, 'Informe o ponto exato de coleta.'),
  (3, 'Tipo de coleta', 'status', true, NULL, 'Selecione Semestral de Rotina, Pós-Obras ou Suspeita de Surto.'),
  (4, 'CO₂ (ppm)', 'number', true, 'ppm', 'Informe a concentração de dióxido de carbono.'),
  (5, 'Umidade relativa (%)', 'number', true, '%', 'Referência operacional: 40 a 65%.'),
  (6, 'Temperatura (°C)', 'number', true, '°C', 'Referência operacional: 23 a 26 °C.'),
  (7, 'Velocidade do ar (m/s)', 'number', true, 'm/s', 'Informe a velocidade medida no ponto de coleta.'),
  (8, 'Material particulado', 'status', true, NULL, 'Selecione Limpo ou Poeira em suspensão.'),
  (9, 'ID da amostra microbiológica', 'text', true, NULL, 'Informe o número do lacre ou tubo enviado ao laboratório.'),
  (10, 'Foto da coleta', 'photo', true, NULL, 'Registre o ponto de amostragem.'),
  (11, 'Status da qualidade', 'status', false, NULL, 'Será preenchido após o laudo: Dentro dos Padrões RE 09 ou Acima do Limite.'),
  (12, 'Data da próxima análise', 'text', false, NULL, 'Informe a data limite após a emissão do laudo.'),
  (13, 'Observações técnicas', 'text', false, NULL, 'Registre recomendações e observações adicionais.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'air_quality'
  AND d.equipment_type = '*'
  AND d.version = 1
  AND NOT EXISTS (
    SELECT 1
    FROM service_checklist_fields f
    WHERE f.checklist_id = d.id
      AND f.field_order = v.ord
  );

CREATE TABLE IF NOT EXISTS air_quality_lab_links (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  source_id BIGINT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('agenda', 'service_order')),
  equipment_id BIGINT REFERENCES equipment(id),
  technician_id BIGINT REFERENCES technicians(id),
  team_id BIGINT REFERENCES teams(id),
  sample_id TEXT,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'awaiting_lab' CHECK (status IN ('awaiting_lab', 'report_received', 'within_standard', 'above_limit')),
  fungi_count NUMERIC,
  next_analysis_date DATE,
  report_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_type, source_id)
);

CREATE INDEX IF NOT EXISTS air_quality_lab_links_company_status_idx
  ON air_quality_lab_links (company_id, status, created_at);
