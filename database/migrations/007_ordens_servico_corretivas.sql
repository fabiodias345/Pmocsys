ALTER TABLE service_orders
  ALTER COLUMN unit_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS establishment_id BIGINT REFERENCES establishments(id),
  ADD COLUMN IF NOT EXISTS request_number TEXT,
  ADD COLUMN IF NOT EXISTS request_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  ADD COLUMN IF NOT EXISTS requesting_org TEXT,
  ADD COLUMN IF NOT EXISTS requester_name TEXT,
  ADD COLUMN IF NOT EXISTS requester_contact TEXT,
  ADD COLUMN IF NOT EXISTS requester_email TEXT,
  ADD COLUMN IF NOT EXISTS execution_location TEXT,
  ADD COLUMN IF NOT EXISTS service_code TEXT,
  ADD COLUMN IF NOT EXISTS service_description TEXT,
  ADD COLUMN IF NOT EXISTS situation TEXT,
  ADD COLUMN IF NOT EXISTS payment_mode TEXT,
  ADD COLUMN IF NOT EXISTS budget_classification TEXT,
  ADD COLUMN IF NOT EXISTS standard_unit TEXT,
  ADD COLUMN IF NOT EXISTS quantity NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS estimated_value NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS source_document_name TEXT,
  ADD COLUMN IF NOT EXISTS team_name TEXT,
  ADD COLUMN IF NOT EXISTS technician_name TEXT,
  ADD COLUMN IF NOT EXISTS technician_phone TEXT,
  ADD COLUMN IF NOT EXISTS dispatch_status TEXT NOT NULL DEFAULT 'pending' CHECK (dispatch_status IN ('pending', 'ready', 'sent'));

CREATE INDEX IF NOT EXISTS service_orders_establishment_idx ON service_orders(establishment_id);
CREATE INDEX IF NOT EXISTS service_orders_request_number_idx ON service_orders(request_number);
