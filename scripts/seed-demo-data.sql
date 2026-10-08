-- Reproducible fictitious dataset for the PMOCSYS mobile demonstration.
-- Run only against the local and demo VPS databases.
BEGIN;

UPDATE companies SET
  legal_name = 'Climatizacao Ficticia de Demonstracao Ltda.',
  trade_name = 'Clima Demo PMOCSYS',
  document = '00.000.000/0001-00',
  state_registration = 'IE-DEMO-0001',
  municipal_registration = 'IM-DEMO-0001',
  legal_nature = 'Sociedade empresaria limitada - dado ficticio',
  admin_email = 'contato@demo.climatizacao.invalid',
  phone = '+55 43 0000-0000',
  whatsapp = '+55 43 0000-0000',
  address_line = 'Rua de Demonstracao',
  address_number = '100',
  address_complement = 'DADOS FICTICIOS',
  neighborhood = 'Centro de Demonstracao',
  city = 'Londrina', state = 'PR', postal_code = '00000-000',
  legal_representative_name = 'Ana Demo Representante',
  legal_representative_cpf = '000.000.000-00',
  technical_manager_name = 'Eng. Bruno Demo',
  technical_manager_registry = 'CREA-DEMO-0001',
  technical_manager_email = 'engenheiro@demo.climatizacao.invalid',
  technical_manager_phone = '+55 43 0000-0001',
  pmoc_signer_name = 'Eng. Bruno Demo',
  pmoc_signer_cpf = '000.000.000-00',
  pmoc_signer_registry_type = 'CREA',
  pmoc_signer_registry = 'CREA-DEMO-0001',
  pmoc_signer_specialty = 'Engenharia mecanica - demonstracao',
  pmoc_signer_email = 'engenheiro@demo.climatizacao.invalid',
  pmoc_signer_phone = '+55 43 0000-0001',
  pmoc_signer_art_number = 'ART-DEMO-2026-0001'
WHERE id = 1;

INSERT INTO establishments (company_id, code, name, active)
VALUES (1, 'HU', 'HU - Hospital de Demonstracao', true),
       (1, 'AEHU', 'AEHU - Unidade de Demonstracao', true)
ON CONFLICT (company_id, code) DO UPDATE SET name = EXCLUDED.name, active = true;

INSERT INTO company_contracts (
  company_id, process_number, contract_number, contracting_body, starts_on,
  ends_on, contract_value, object_summary, inspector_name, inspector_email,
  inspector_phone, document_name, site_name, site_document, site_email,
  site_phone, site_address_line, site_address_number, site_neighborhood,
  site_city, site_state, site_postal_code, site_2_name, site_2_phone,
  site_2_address_line, site_2_address_number, site_2_neighborhood,
  site_2_city, site_2_state, site_2_postal_code, site_3_name, site_3_phone,
  site_3_address_line, site_3_address_number, site_3_neighborhood,
  site_3_city, site_3_state, site_3_postal_code, contract_manager_name,
  contract_manager_email, contract_manager_phone, inspector_1_name,
  inspector_1_email, inspector_1_phone, inspector_2_name, inspector_2_email,
  inspector_2_phone, active, updated_at
) VALUES (
  1, 'DEMO-PR-2026-0001', 'CONTRATO-DEMO-2026-001',
  'Orgao publico de demonstracao - dados ficticios', '2026-10-01',
  '2027-09-30', 1.00,
  'DEMONSTRACAO COM DADOS FICTICIOS. NAO REPRESENTA LICITACAO OU CONTRATO REAL.',
  'Fiscal Demo Geral', 'fiscal@demo.climatizacao.invalid', '+55 43 0000-0002',
  'EDITAL-DEMO-NAO-REAL.pdf', 'HU - Hospital de Demonstracao',
  '00.000.000/0001-01', 'hu@demo.climatizacao.invalid', '+55 43 0000-0010',
  'Rua de Demonstracao', '1', 'Centro de Demonstracao', 'Londrina', 'PR', '00000-000',
  'AEHU - Unidade de Demonstracao', '+55 43 0000-0020', 'Avenida Ficticia', '2',
  'Bairro de Teste', 'Londrina', 'PR', '00000-000',
  'Laboratorio Demo - Unidade de Teste', '+55 43 0000-0030',
  'Alameda de Demonstracao', '3', 'Bairro de Teste', 'Londrina', 'PR', '00000-000',
  'Carlos Demo Gestor', 'gestor@demo.climatizacao.invalid', '+55 43 0000-0003',
  'Fernanda Demo Fiscal HU', 'fiscal.hu@demo.climatizacao.invalid', '+55 43 0000-0004',
  'Marcos Demo Fiscal AEHU', 'fiscal.aehu@demo.climatizacao.invalid', '+55 43 0000-0005',
  true, now()
)
ON CONFLICT (company_id) WHERE active = true DO UPDATE SET
  process_number = EXCLUDED.process_number,
  contract_number = EXCLUDED.contract_number,
  contracting_body = EXCLUDED.contracting_body,
  starts_on = EXCLUDED.starts_on,
  ends_on = EXCLUDED.ends_on,
  contract_value = EXCLUDED.contract_value,
  object_summary = EXCLUDED.object_summary,
  inspector_name = EXCLUDED.inspector_name,
  inspector_email = EXCLUDED.inspector_email,
  inspector_phone = EXCLUDED.inspector_phone,
  document_name = EXCLUDED.document_name,
  site_name = EXCLUDED.site_name,
  site_document = EXCLUDED.site_document,
  site_email = EXCLUDED.site_email,
  site_phone = EXCLUDED.site_phone,
  site_address_line = EXCLUDED.site_address_line,
  site_address_number = EXCLUDED.site_address_number,
  site_neighborhood = EXCLUDED.site_neighborhood,
  site_city = EXCLUDED.site_city,
  site_state = EXCLUDED.site_state,
  site_postal_code = EXCLUDED.site_postal_code,
  site_2_name = EXCLUDED.site_2_name,
  site_2_phone = EXCLUDED.site_2_phone,
  site_2_address_line = EXCLUDED.site_2_address_line,
  site_2_address_number = EXCLUDED.site_2_address_number,
  site_2_neighborhood = EXCLUDED.site_2_neighborhood,
  site_2_city = EXCLUDED.site_2_city,
  site_2_state = EXCLUDED.site_2_state,
  site_2_postal_code = EXCLUDED.site_2_postal_code,
  site_3_name = EXCLUDED.site_3_name,
  site_3_phone = EXCLUDED.site_3_phone,
  site_3_address_line = EXCLUDED.site_3_address_line,
  site_3_address_number = EXCLUDED.site_3_address_number,
  site_3_neighborhood = EXCLUDED.site_3_neighborhood,
  site_3_city = EXCLUDED.site_3_city,
  site_3_state = EXCLUDED.site_3_state,
  site_3_postal_code = EXCLUDED.site_3_postal_code,
  contract_manager_name = EXCLUDED.contract_manager_name,
  contract_manager_email = EXCLUDED.contract_manager_email,
  contract_manager_phone = EXCLUDED.contract_manager_phone,
  inspector_1_name = EXCLUDED.inspector_1_name,
  inspector_1_email = EXCLUDED.inspector_1_email,
  inspector_1_phone = EXCLUDED.inspector_1_phone,
  inspector_2_name = EXCLUDED.inspector_2_name,
  inspector_2_email = EXCLUDED.inspector_2_email,
  inspector_2_phone = EXCLUDED.inspector_2_phone,
  updated_at = now();

INSERT INTO clients (company_id, name, document, email, phone, active)
SELECT 1, v.name, v.document, v.email, v.phone, true
FROM (VALUES
  ('DEMO - Cliente HU', 'DOC-DEMO-HU-001', 'hu@demo.climatizacao.invalid', '+55 43 0000-0010'),
  ('DEMO - Cliente AEHU', 'DOC-DEMO-AEHU-001', 'aehu@demo.climatizacao.invalid', '+55 43 0000-0020')
) AS v(name, document, email, phone)
WHERE NOT EXISTS (
  SELECT 1 FROM clients c WHERE c.company_id = 1 AND c.document = v.document
);

INSERT INTO units (client_id, establishment_id, name, address_line, city, state, active)
SELECT c.id, e.id, v.unit_name, v.address, 'Londrina', 'PR', true
FROM (VALUES
  ('DOC-DEMO-HU-001', 'HU - Unidade de Demonstracao', 'Rua de Demonstracao, 1'),
  ('DOC-DEMO-AEHU-001', 'AEHU - Unidade de Demonstracao', 'Avenida Ficticia, 2')
) AS v(document, unit_name, address)
JOIN clients c ON c.company_id = 1 AND c.document = v.document
JOIN establishments e ON e.company_id = 1 AND e.code = CASE WHEN v.document = 'DOC-DEMO-HU-001' THEN 'HU' ELSE 'AEHU' END
WHERE NOT EXISTS (
  SELECT 1 FROM units u WHERE u.client_id = c.id AND u.establishment_id = e.id AND u.name = v.unit_name
);

INSERT INTO equipment (
  unit_id, establishment_id, tag, qr_code, manufacturer, model, serial_number,
  capacity_label, capacity_btu, location, sector, criticality, active
)
SELECT u.id, e.id,
  'DEMO-' || e.code || '-' || lpad(g.n::text, 3, '0'),
  'QR-DEMO-' || e.code || '-' || lpad(g.n::text, 3, '0'),
  'Marca Ficticia',
  CASE g.n % 4 WHEN 0 THEN 'Split Hi-Wall' WHEN 1 THEN 'Split Piso-Teto' WHEN 2 THEN 'Cassete' ELSE 'Fancoil' END,
  'SN-DEMO-' || e.code || '-' || lpad(g.n::text, 3, '0'),
  CASE g.n % 3 WHEN 0 THEN '9.000 BTU/h' WHEN 1 THEN '12.000 BTU/h' ELSE '18.000 BTU/h' END,
  CASE g.n % 3 WHEN 0 THEN 9000 WHEN 1 THEN 12000 ELSE 18000 END,
  'Local de teste ' || lpad(g.n::text, 2, '0'),
  'Setor de demonstracao ' || lpad(((g.n - 1) % 10 + 1)::text, 2, '0'),
  CASE g.n % 3 WHEN 0 THEN 'ALTA' WHEN 1 THEN 'MEDIA' ELSE 'BAIXA' END,
  true
FROM (VALUES ('HU', 75), ('AEHU', 25)) AS site(code, amount)
CROSS JOIN LATERAL generate_series(1, site.amount) AS g(n)
JOIN establishments e ON e.company_id = 1 AND e.code = site.code
JOIN units u ON u.establishment_id = e.id AND u.name = CASE WHEN e.code = 'HU' THEN 'HU - Unidade de Demonstracao' ELSE 'AEHU - Unidade de Demonstracao' END
ON CONFLICT (unit_id, tag) DO UPDATE SET
  establishment_id = EXCLUDED.establishment_id,
  qr_code = EXCLUDED.qr_code,
  manufacturer = EXCLUDED.manufacturer,
  model = EXCLUDED.model,
  serial_number = EXCLUDED.serial_number,
  capacity_label = EXCLUDED.capacity_label,
  capacity_btu = EXCLUDED.capacity_btu,
  location = EXCLUDED.location,
  sector = EXCLUDED.sector,
  criticality = EXCLUDED.criticality,
  active = true;

INSERT INTO teams (
  company_id, establishment_id, name, capacity_minutes, active, sort,
  role, is_fixed, nr_required
)
SELECT 1, e.id, v.name, 480, true, v.sort, v.role, true, false
FROM (VALUES
  ('HU', 'DEMO - HU Equipe 1', 1, 'filter'),
  ('HU', 'DEMO - HU Equipe 2', 2, 'hygienization'),
  ('HU', 'DEMO - HU Equipe 3', 3, 'corrective'),
  ('AEHU', 'DEMO - AEHU Equipe 1', 1, 'general')
) AS v(code, name, sort, role)
JOIN establishments e ON e.company_id = 1 AND e.code = v.code
ON CONFLICT (company_id, name) DO UPDATE SET
  establishment_id = EXCLUDED.establishment_id,
  capacity_minutes = EXCLUDED.capacity_minutes,
  active = true,
  sort = EXCLUDED.sort,
  role = EXCLUDED.role,
  is_fixed = true,
  nr_required = false;

INSERT INTO technicians (company_id, full_name, login, password_hash, email, phone, active)
VALUES (1, 'Tecnico Demo HU 1', 'demo.hu1', :'demo_password_hash',
  'tecnico.hu1@demo.climatizacao.invalid', '+55 43 0000-0101', true)
ON CONFLICT (company_id, login) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  password_hash = EXCLUDED.password_hash,
  email = EXCLUDED.email,
  phone = EXCLUDED.phone,
  active = true,
  updated_at = now();

INSERT INTO assistants (company_id, full_name, phone, active)
SELECT 1, 'Auxiliar Demo HU 1', '+55 43 0000-0102', true
WHERE NOT EXISTS (
  SELECT 1 FROM assistants WHERE company_id = 1 AND full_name = 'Auxiliar Demo HU 1'
);

INSERT INTO team_compositions (team_id, technician_id, assistant_id)
SELECT t.id, tech.id, ass.id
FROM teams t
JOIN technicians tech ON tech.company_id = 1 AND tech.login = 'demo.hu1'
JOIN assistants ass ON ass.company_id = 1 AND ass.full_name = 'Auxiliar Demo HU 1'
WHERE t.company_id = 1 AND t.name = 'DEMO - HU Equipe 1'
ON CONFLICT (team_id) DO UPDATE SET
  technician_id = EXCLUDED.technician_id,
  assistant_id = EXCLUDED.assistant_id,
  updated_at = now();

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
VALUES (1, 'filter_cleaning', '*', 1, true),
       (1, 'hygienization', '*', 1, true)
ON CONFLICT (company_id, service_type, equipment_type, version)
DO UPDATE SET active = true, updated_at = now();

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, help_text)
SELECT d.id, v.field_order, v.label, v.field_type, true, 'Item ficticio de demonstracao.'
FROM service_checklist_defs d
CROSS JOIN (VALUES
  ('filter_cleaning', 1, 'Equipamento desligado antes da limpeza?', 'yes_no'),
  ('filter_cleaning', 2, 'Filtro lavado e seco?', 'yes_no'),
  ('filter_cleaning', 3, 'Filtro reinstalado corretamente?', 'yes_no'),
  ('filter_cleaning', 4, 'Foto do filtro limpo', 'photo'),
  ('filter_cleaning', 5, 'Assinatura do responsavel do setor', 'signature'),
  ('hygienization', 1, 'Foto do equipamento antes do servico', 'photo'),
  ('hygienization', 2, 'Evaporadora higienizada?', 'yes_no'),
  ('hygienization', 3, 'Dreno desobstruido?', 'yes_no'),
  ('hygienization', 4, 'Foto do equipamento depois do servico', 'photo'),
  ('hygienization', 5, 'Equipamento testado em funcionamento?', 'yes_no'),
  ('hygienization', 6, 'Assinatura do responsavel do setor', 'signature')
) AS v(service_type, field_order, label, field_type)
WHERE d.company_id = 1 AND d.equipment_type = '*' AND d.version = 1
  AND d.service_type = v.service_type
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.field_order
  );

COMMIT;
