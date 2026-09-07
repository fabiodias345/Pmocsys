-- Fase 0 do APK (plano aprovado): dicionário de checklists dinâmicos,
-- ledger PMOC imutável por máquina, dossiês mensais e log de IA.

-- 1) Dicionário de checklists: qual checklist usar para cada combinação
--    tipo de serviço × tipo de equipamento, com versão e texto de apoio.
CREATE TABLE IF NOT EXISTS service_checklist_defs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  service_type TEXT NOT NULL,           -- filter_cleaning | hygienization | corrective | ...
  equipment_type TEXT NOT NULL DEFAULT '*', -- 'Split', 'Fancoil', 'VRF', ... '*' = qualquer
  version INT NOT NULL DEFAULT 1,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, service_type, equipment_type, version)
);

-- 2) Campos de cada checklist: ordem fixa, tipo com validação (faixa numérica),
--    foto/assinatura obrigatórias e texto de ajuda offline para o técnico.
CREATE TABLE IF NOT EXISTS service_checklist_fields (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  checklist_id BIGINT NOT NULL REFERENCES service_checklist_defs(id) ON DELETE CASCADE,
  field_order INT NOT NULL,
  label TEXT NOT NULL,
  field_type TEXT NOT NULL CHECK (field_type IN ('yes_no', 'text', 'number', 'photo', 'signature')),
  required BOOLEAN NOT NULL DEFAULT true,
  min_value NUMERIC,                    -- validação de faixa (pressão/amperagem)
  max_value NUMERIC,
  unit TEXT,                            -- 'A', 'bar', '°C', 'ppm'...
  help_text TEXT,                       -- apoio offline ao técnico (pré-gerado, sem IA em campo)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (checklist_id, field_order)
);

-- 3) Ledger PMOC: registro imutável por máquina com cadeia de hash SHA-256.
--    Um evento de origem gera exatamente um registro (source_type+source_id único).
--    A aplicação NUNCA edita nem apaga: correção é registro novo.
CREATE TABLE IF NOT EXISTS pmoc_records (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  establishment_id BIGINT NOT NULL REFERENCES establishments(id),
  equipment_id BIGINT NOT NULL REFERENCES equipment(id),
  record_type TEXT NOT NULL,            -- filter_cleaning | hygienization | corrective | corrective_cancelled | ...
  source_type TEXT NOT NULL,            -- agenda | service_order | app
  source_id BIGINT NOT NULL,
  performed_at TIMESTAMPTZ NOT NULL,
  performed_by TEXT,
  details JSONB NOT NULL DEFAULT '{}',  -- respostas do checklist, medições, fotos, gps, horários
  record_hash TEXT NOT NULL,
  previous_hash TEXT,                   -- hash do registro anterior DA MESMA MÁQUINA
  dossier_id BIGINT,                    -- preenchido quando o dossiê é gerado/assinado
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (source_type, source_id)
);

CREATE INDEX IF NOT EXISTS pmoc_records_equipment_idx ON pmoc_records (equipment_id, performed_at);
CREATE INDEX IF NOT EXISTS pmoc_records_company_est_idx ON pmoc_records (company_id, establishment_id);
CREATE INDEX IF NOT EXISTS pmoc_records_dossier_idx ON pmoc_records (dossier_id);

-- 4) Dossiê mensal PMOC por estabelecimento (1 por mês, HU e HE separados).
--    Snapshot do signatário na geração: troca de engenheiro não reescreve histórico.
CREATE TABLE IF NOT EXISTS pmoc_dossiers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  establishment_id BIGINT NOT NULL REFERENCES establishments(id),
  period TEXT NOT NULL,                 -- 'YYYY-MM'
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'signed', 'rejected', 'failed')),
  record_ids BIGINT[] NOT NULL DEFAULT '{}',
  record_count INT NOT NULL DEFAULT 0,
  pdf_path TEXT,
  pdf_hash TEXT,
  assinafy_id TEXT,
  assinafy_status TEXT,
  signed_pdf_path TEXT,
  signer_name TEXT,
  signer_registry TEXT,
  signed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (establishment_id, period)
);

CREATE INDEX IF NOT EXISTS pmoc_dossiers_company_status_idx ON pmoc_dossiers (company_id, status);

-- 5) Trilha de auditoria da assinatura (toda interação com a Assinafy).
CREATE TABLE IF NOT EXISTS pmoc_signing_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dossier_id BIGINT NOT NULL REFERENCES pmoc_dossiers(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,             -- created | uploaded | sent | signed | rejected | webhook_received | status_checked
  payload JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pmoc_signing_events_dossier_idx ON pmoc_signing_events (dossier_id, created_at);

-- 6) Log de IA (guardrail de auditabilidade): toda sugestão guarda modelo,
--    versão, entrada, resposta e quem aceitou/rejeitou. A IA nunca decide sozinha.
CREATE TABLE IF NOT EXISTS ai_interactions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  purpose TEXT NOT NULL,                -- triage | audit | report | field_help
  model TEXT NOT NULL,
  model_version TEXT,
  input_summary JSONB NOT NULL DEFAULT '{}',
  output_summary JSONB NOT NULL DEFAULT '{}',
  decided_by BIGINT REFERENCES users(id),
  decision TEXT CHECK (decision IN ('accepted', 'rejected', 'pending')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_interactions_company_purpose_idx ON ai_interactions (company_id, purpose, created_at);
