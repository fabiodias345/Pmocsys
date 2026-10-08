-- Somente para a base local de demonstração. Não aplicar na VPS/produção.
WITH demo_orders (
  order_no, establishment_code, equipment_tag, team_name, service_type,
  priority, status, age_days, schedule_days, service_code,
  service_description, situation, requester_name, technician_name
) AS (
  VALUES
    (1, 'HU',   'DEMO-HU-001',   'DEMO - HU Equipe 1',   'corrective',  'high',   'planned',     0, 1, 'COR-001', 'Avaliar perda de rendimento do equipamento', 'Refrigeração abaixo do esperado durante o uso.', 'Marina Teste',  'Técnico Demo HU 1'),
    (2, 'HU',   'DEMO-HU-002',   'DEMO - HU Equipe 2',   'exhaust',    'normal', 'scheduled',   1, 2, 'EXA-002', 'Inspecionar sistema de exaustão', 'Ruído acima do padrão relatado pela unidade.', 'Carlos Fictício', 'Técnico Demo HU 2'),
    (3, 'HU',   'DEMO-HU-003',   'DEMO - HU Equipe 3',   'duct',       'low',    'planned',     2, 3, 'DUT-003', 'Verificar vedação e fluxo do duto', 'Solicitada inspeção preventiva do trecho.', 'Paula Exemplo',  'Técnico Demo HU 3'),
    (4, 'HU',   'DEMO-HU-004',   'DEMO - HU Equipe 1',   'corrective',  'urgent', 'in_progress', 0, 0, 'COR-004', 'Diagnosticar falha intermitente', 'Equipamento desligando durante a operação.', 'João Demonstração', 'Técnico Demo HU 1'),
    (5, 'HU',   'DEMO-HU-005',   'DEMO - HU Equipe 2',   'corrective',  'high',   'scheduled',   1, 1, 'COR-005', 'Inspecionar drenagem e bandeja', 'Relato fictício de acúmulo de água.', 'Renata Modelo',  'Técnico Demo HU 2'),
    (6, 'HU',   'DEMO-HU-006',   'DEMO - HU Equipe 3',   'movement',   'normal', 'planned',     3, 4, 'MOV-006', 'Avaliar remanejamento de equipamento', 'Solicitação de estudo de movimentação interna.', 'Bruno Exemplo', 'Técnico Demo HU 3'),
    (7, 'HU',   'DEMO-HU-007',   'DEMO - HU Equipe 1',   'air_curtain','normal', 'in_progress', 0, 0, 'COR-007', 'Avaliar cortina de ar da entrada', 'Verificar funcionamento e fixação.', 'Lívia Fictícia', 'Técnico Demo HU 1'),
    (8, 'AEHU', 'DEMO-AEHU-001', 'DEMO - AEHU Equipe 1', 'corrective',  'high',   'planned',     0, 1, 'COR-008', 'Inspecionar unidade interna', 'Baixa vazão de ar informada em teste.', 'Rafael Teste',   'Técnico Demo AEHU 1'),
    (9, 'AEHU', 'DEMO-AEHU-002', 'DEMO - AEHU Equipe 1', 'exhaust',    'urgent', 'scheduled',   1, 2, 'EXA-009', 'Verificar ventilador e fixações', 'Vibração relatada em cenário fictício.', 'Ana Exemplo',   'Técnico Demo AEHU 1'),
    (10,'AEHU', 'DEMO-AEHU-003', 'DEMO - AEHU Equipe 1', 'duct',       'low',    'planned',     2, 3, 'DUT-010', 'Inspecionar conexão de duto', 'Solicitada conferência de vedação.', 'Pedro Modelo',   'Técnico Demo AEHU 1')
)
INSERT INTO service_orders (
  unit_id, establishment_id, equipment_id, team_id, request_number,
  request_date, priority, status, requesting_org, requester_name,
  requester_contact, requester_email, execution_location, service_code,
  service_description, situation, payment_mode, budget_classification,
  standard_unit, quantity, estimated_value, team_name, technician_name,
  dispatch_status, service_type, scheduled_for, started_at, notes
)
SELECT
  u.id, e.id, eq.id, t.id,
  'DEMO-OS-2026-' || lpad(d.order_no::text, 3, '0'),
  current_date - d.age_days, d.priority, d.status,
  CASE d.establishment_code WHEN 'HU' THEN 'Hospital de Demonstração - HU' ELSE 'Unidade de Demonstração - AEHU' END,
  d.requester_name, '(43) 00000-0000', 'teste-os@invalid',
  e.name || ' - ' || COALESCE(eq.sector, 'Setor de demonstração'),
  d.service_code, d.service_description, d.situation,
  'Contrato fictício de demonstração', 'Teste sem valor comercial',
  'serviço', 1, 250 + d.order_no * 35, t.name, d.technician_name,
  CASE WHEN d.status = 'planned' THEN 'pending' ELSE 'ready' END,
  d.service_type,
  current_date + d.schedule_days,
  CASE WHEN d.status = 'in_progress' THEN now() - interval '1 hour' END,
  'DEMO - O.S. fictícia para teste local; não representa solicitação real.'
FROM demo_orders d
JOIN establishments e ON e.company_id = 1 AND e.code = d.establishment_code
JOIN equipment eq ON eq.tag = d.equipment_tag AND eq.establishment_id = e.id AND eq.active = true
JOIN units u ON u.id = eq.unit_id
JOIN clients c ON c.id = u.client_id AND c.company_id = e.company_id
JOIN teams t ON t.company_id = e.company_id AND t.establishment_id = e.id AND t.name = d.team_name AND t.active = true
WHERE NOT EXISTS (
  SELECT 1 FROM service_orders existing
  WHERE existing.request_number = 'DEMO-OS-2026-' || lpad(d.order_no::text, 3, '0')
);
