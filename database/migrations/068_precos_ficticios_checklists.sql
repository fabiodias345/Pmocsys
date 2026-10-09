-- Valores temporários para habilitar os serviços até a definição da licitação.
-- O preço de R$ 1,00 é demonstrativo e pode ser editado no Financeiro.
INSERT INTO service_prices (company_id, service_type, unit_price, provider_name, active)
SELECT c.id, s.service_type, 1.00, 'VALOR FICTÍCIO — substituir após a licitação', true
FROM companies c
CROSS JOIN (VALUES
  ('filter_cleaning'),
  ('hygienization'),
  ('condenser_cleaning'),
  ('corrective'),
  ('duct'),
  ('exhaust'),
  ('pressure'),
  ('air_quality'),
  ('air_curtain'),
  ('movement')
) AS s(service_type)
ON CONFLICT (company_id, service_type) DO NOTHING;
