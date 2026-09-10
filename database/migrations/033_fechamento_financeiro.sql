ALTER TABLE service_prices DROP CONSTRAINT IF EXISTS service_prices_service_type_check;
ALTER TABLE service_prices ADD CONSTRAINT service_prices_service_type_check
  CHECK (service_type IN ('filter_cleaning', 'hygienization', 'condenser_cleaning', 'corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'movement'));

ALTER TABLE agenda_services ADD COLUMN IF NOT EXISTS billing_unit_price NUMERIC(12,2);
ALTER TABLE agenda_services ADD COLUMN IF NOT EXISTS billing_price_id BIGINT REFERENCES service_prices(id);
ALTER TABLE agenda_services ADD COLUMN IF NOT EXISTS billing_price_source TEXT
  CHECK (billing_price_source IN ('execution', 'current_fallback', 'legacy'));
ALTER TABLE agenda_services ADD COLUMN IF NOT EXISTS billing_priced_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS agenda_services_completed_at_idx
  ON agenda_services (status, completed_at);

INSERT INTO service_prices (company_id, service_type, unit_price, active)
SELECT c.id, p.service_type, 0, true
FROM companies c
CROSS JOIN (VALUES ('filter_cleaning'), ('hygienization'), ('condenser_cleaning')) p(service_type)
ON CONFLICT (company_id, service_type) DO NOTHING;
