CREATE TABLE IF NOT EXISTS service_prices (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  service_type TEXT NOT NULL CHECK (service_type IN ('corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'movement')),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  provider_name TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, service_type)
);

ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS service_type TEXT;
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS unit_price NUMERIC(12,2);
ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS price_id BIGINT REFERENCES service_prices(id);

INSERT INTO service_prices (company_id, service_type, unit_price)
SELECT c.id, p.service_type, p.unit_price
FROM companies c CROSS JOIN (VALUES
  ('corrective', 17.50::numeric), ('duct', 15.50::numeric), ('exhaust', 68.39::numeric),
  ('pressure', 102.35::numeric), ('air_quality', 325.68::numeric), ('movement', 70.77::numeric)
) AS p(service_type, unit_price)
ON CONFLICT (company_id, service_type) DO NOTHING;
