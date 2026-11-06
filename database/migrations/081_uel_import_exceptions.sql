CREATE TABLE IF NOT EXISTS uel_import_exceptions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  request_number TEXT,
  request_year TEXT,
  service_code TEXT,
  service_type_name TEXT,
  requester_name TEXT,
  requester_contact TEXT,
  requester_email TEXT,
  execution_location TEXT,
  service_description TEXT,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'cancelled')),
  cancellation_marked_at TIMESTAMPTZ,
  email_status TEXT NOT NULL DEFAULT 'not_sent' CHECK (email_status IN ('not_sent', 'sending', 'sent', 'failed', 'no_recipient')),
  email_sent_at TIMESTAMPTZ,
  email_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uel_import_exceptions_request_unique
  ON uel_import_exceptions (company_id, request_number, request_year)
  WHERE request_number IS NOT NULL AND request_year IS NOT NULL;

CREATE INDEX IF NOT EXISTS uel_import_exceptions_company_status_idx
  ON uel_import_exceptions (company_id, status, created_at DESC);
