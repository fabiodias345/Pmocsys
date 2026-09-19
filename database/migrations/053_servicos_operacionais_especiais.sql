-- Inclui exaustao e cortina de ar no fluxo operacional do APK.

ALTER TABLE service_prices
  DROP CONSTRAINT IF EXISTS service_prices_service_type_check;

ALTER TABLE service_prices
  ADD CONSTRAINT service_prices_service_type_check
  CHECK (service_type IN (
    'filter_cleaning', 'hygienization', 'condenser_cleaning', 'corrective',
    'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement'
  ));

INSERT INTO service_prices (company_id, service_type, unit_price)
SELECT c.id, 'air_curtain', 68.39::numeric
FROM companies c
ON CONFLICT (company_id, service_type) DO NOTHING;
