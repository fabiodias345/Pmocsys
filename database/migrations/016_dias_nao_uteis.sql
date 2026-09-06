-- Dias não úteis por empresa (feriados municipais, pontos facultativos e
-- bloqueios pontuais do admin). Feriados NACIONAIS são calculados em código
-- (packages/shared/src/holidays.js) e valem para todas as empresas; esta
-- tabela guarda apenas o que é específico da empresa.

CREATE TABLE IF NOT EXISTS non_working_days (
  id BIGSERIAL PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, date)
);
