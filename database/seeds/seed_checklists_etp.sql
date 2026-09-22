-- Seed dos checklists do ETP (planilha de serviços, itens 14/20/21):
-- filtro, higienização/preventiva e corretiva. Idempotente: só cria a
-- definição (versão 1) se ainda não existir para a empresa.
-- Os campos de ajuda (help_text) são textos técnicos curtos para leitura
-- offline em campo — pré-gerados, sem IA em tempo real (guardrail de custo).

INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version)
SELECT c.id, d.service_type, d.equipment_type, 1
FROM companies c
CROSS JOIN (VALUES
  ('filter_cleaning', '*'),
  ('hygienization', '*'),
  ('corrective', '*'),
  ('exhaust', '*')
) AS d(service_type, equipment_type)
WHERE NOT EXISTS (
  SELECT 1 FROM service_checklist_defs s
  WHERE s.company_id = c.id AND s.service_type = d.service_type
    AND s.equipment_type = d.equipment_type AND s.version = 1
);

-- Campos do checklist: LIMPEZA DE FILTRO (ETP itens 14/15 — Split/Piso-Teto/K7 e Fancoil/VRF)
INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, min_value, max_value, unit, help_text)
SELECT d.id, v.ord, v.label, v.ftype, v.req, v.minv, v.maxv, v.unit, v.help
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Equipamento desligado antes da limpeza?', 'yes_no', true, NULL, NULL, NULL, 'Confirme o desligamento antes de iniciar.'),
  (2, 'Filtro lavado com água corrente?', 'yes_no', true, NULL, NULL, NULL, 'Lave com água corrente no sentido contrário ao do fluxo de ar.'),
  (3, 'Limpeza com escova realizada?', 'yes_no', true, NULL, NULL, NULL, 'Utilize escova macia sem danificar a malha.'),
  (4, 'Secagem completa antes da recolocação?', 'yes_no', true, NULL, NULL, NULL, 'Nunca recoloque filtro úmido.'),
  (5, 'Integridade física do filtro verificada?', 'yes_no', true, NULL, NULL, NULL, 'Verifique furos, telas soltas ou moldura quebrada.'),
  (6, 'Limpeza externa do gabinete realizada?', 'yes_no', true, NULL, NULL, NULL, NULL),
  (7, 'Filtro recolocado corretamente?', 'yes_no', true, NULL, NULL, NULL, 'Encaixe até o fim e confira a vedação.'),
  (8, 'Dreno desobstruído?', 'yes_no', true, NULL, NULL, NULL, NULL),
  (9, 'Temperatura de entrada', 'number', true, 0, 50, '°C', 'Medição no retorno do ar.'),
  (10, 'Temperatura de saída', 'number', true, 0, 50, '°C', 'Medição na saída do ar.'),
  (11, 'Foto do filtro limpo e reinstalado', 'photo', true, NULL, NULL, NULL, 'Fotografe o filtro já montado no equipamento.'),
  (12, 'Status geral', 'status', true, NULL, NULL, NULL, 'Selecione OK, Pendente ou Reprovado.'),
  (13, 'Assinatura do responsável do setor', 'signature', true, NULL, NULL, NULL, 'Peça para o responsável do setor assinar na tela ao terminar.')
) AS v(ord, label, ftype, req, minv, maxv, unit, help)
WHERE d.service_type = 'filter_cleaning' AND d.version = 1
  AND NOT EXISTS (SELECT 1 FROM service_checklist_fields f WHERE f.checklist_id = d.id);

-- Campos do checklist: EXAUSTÃO
INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, min_value, max_value, unit, help_text)
SELECT d.id, v.ord, v.label, v.ftype, v.req, v.minv, v.maxv, v.unit, v.help
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Limpeza do rotor realizada?', 'yes_no', true, NULL, NULL, NULL, NULL),
  (2, 'Correias em bom estado?', 'yes_no', true, NULL, NULL, NULL, NULL),
  (3, 'Lubrificação realizada?', 'yes_no', true, NULL, NULL, NULL, NULL),
  (4, 'Equipamento sem vibração ou ruído anormal?', 'yes_no', true, NULL, NULL, NULL, 'Marque Não quando houver vibração ou ruído anormal e registre a justificativa.'),
  (5, 'Sensor de acionamento verificado?', 'yes_no', true, NULL, NULL, NULL, NULL),
  (6, 'Filtros e telas limpos?', 'yes_no', true, NULL, NULL, NULL, NULL),
  (7, 'Tensão (V)', 'number', true, 0, NULL, 'V', 'Registre a tensão medida.'),
  (8, 'Corrente (A)', 'number', true, 0, NULL, 'A', 'Registre a corrente medida.'),
  (9, 'Velocidade do ar (m/s)', 'number', true, 0, NULL, 'm/s', 'Registre a velocidade do ar medida.'),
  (10, 'Foto do serviço realizado', 'photo', true, NULL, NULL, NULL, 'Fotografe o serviço concluído.'),
  (11, 'Status geral', 'status', true, NULL, NULL, NULL, 'Selecione OK, Pendente ou Reprovado.'),
  (12, 'Assinatura do responsável do setor', 'signature', true, NULL, NULL, NULL, 'Peça para o responsável do setor assinar na tela ao terminar.')
) AS v(ord, label, ftype, req, minv, maxv, unit, help)
WHERE d.service_type = 'exhaust' AND d.version = 1
  AND NOT EXISTS (SELECT 1 FROM service_checklist_fields f WHERE f.checklist_id = d.id);

-- Campos do checklist: HIGIENIZAÇÃO / PREVENTIVA (ETP itens 20/21)
INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, min_value, max_value, unit, help_text)
SELECT d.id, v.ord, v.label, v.ftype, v.req, v.minv, v.maxv, v.unit, v.help
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Foto do equipamento ANTES do serviço', 'photo', true, NULL, NULL, NULL, 'Evaporadora e condensadora, mostrando as condições iniciais.'),
  (2, 'Evaporadora higienizada (bactericida/antifungo no trocador)', 'yes_no', true, NULL, NULL, NULL, 'Aplique produto ANVISA no trocador de calor e bandeja. Respeite o tempo de ação do fabricante.'),
  (3, 'Condensadora higienizada', 'yes_no', true, NULL, NULL, NULL, 'Em dia de chuva a lavagem da condensadora fica impossibilitada — comunique o admin para reagendamento.'),
  (4, 'Dreno desobstruído e sem vazamento', 'yes_no', true, NULL, NULL, NULL, 'Verta água na bandeja e confirme o escoamento livre.'),
  (5, 'Amperagem do compressor medida', 'number', false, 0, 60, 'A', 'Meça com alicerce amperímetro no fio do compressor em operação. Valor muito acima do nominal indica sobrecarga.'),
  (6, 'Pressão da linha frigorígena medida (quando aplicável)', 'number', false, 0, 700, 'psi', 'Registre a pressão de sucção no manômetro. Dúvida? Anote e comente com o admin.'),
  (7, 'Temperatura de insuflamento medida', 'number', false, 0, 30, '°C', 'Termômetro na saída de ar. Diferencial evaporador saudável: 8–14 °C abaixo do ambiente.'),
  (8, 'Foto do equipamento DEPOIS do serviço', 'photo', true, NULL, NULL, NULL, 'Mostre o trocador limpo e a condensadora finalizada.'),
  (9, 'Equipamento testado em funcionamento após o serviço', 'yes_no', true, NULL, NULL, NULL, 'Deixe rodar alguns minutos e confirme ciclagem normal.'),
  (10, 'Assinatura do responsável do setor', 'signature', true, NULL, NULL, NULL, 'Peça para o responsável do setor assinar na tela ao terminar.')
) AS v(ord, label, ftype, req, minv, maxv, unit, help)
WHERE d.service_type = 'hygienization' AND d.version = 1
  AND NOT EXISTS (SELECT 1 FROM service_checklist_fields f WHERE f.checklist_id = d.id);

-- Campos do checklist: CORRETIVA (ETP itens 15/16/19)
INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, min_value, max_value, unit, help_text)
SELECT d.id, v.ord, v.label, v.ftype, v.req, v.minv, v.maxv, v.unit, v.help
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Diagnóstico da falha', 'text', true, NULL, NULL, NULL, 'Descreva o sintoma relatado e a causa identificada. Seja específico (ex.: "capacitor do ventilador aberto", não "não gela").'),
  (2, 'Foto da condição encontrada', 'photo', true, NULL, NULL, NULL, 'Fotografe o componente defeituoso ou a condição antes da intervenção.'),
  (3, 'Peças utilizadas (descrição)', 'text', false, NULL, NULL, NULL, 'Liste as peças substituídas com modelo/valor quando houver. Deixe em branco se não houve troca.'),
  (4, 'Serviço executado', 'text', true, NULL, NULL, NULL, 'O que foi feito para corrigir a falha.'),
  (5, 'Amperagem após o reparo', 'number', false, 0, 60, 'A', 'Confirme a amperagem em operação normal após o reparo.'),
  (6, 'Teste final de funcionamento OK', 'yes_no', true, NULL, NULL, NULL, 'Equipamento operando na demanda fria/conforto sem ruído ou alarme.'),
  (7, 'Foto do equipamento funcionando após o reparo', 'photo', true, NULL, NULL, NULL, 'Evidência final da intervenção.'),
  (8, 'Assinatura do responsável do setor', 'signature', true, NULL, NULL, NULL, 'Peça para o responsável do setor assinar na tela ao terminar.')
) AS v(ord, label, ftype, req, minv, maxv, unit, help)
WHERE d.service_type = 'corrective' AND d.version = 1
  AND NOT EXISTS (SELECT 1 FROM service_checklist_fields f WHERE f.checklist_id = d.id);
