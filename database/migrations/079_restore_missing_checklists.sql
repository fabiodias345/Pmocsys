-- Backfill checklists for companies created after the original data migrations.


INSERT INTO service_checklist_defs (company_id, service_type, equipment_type, version, active)
SELECT c.id, v.service_type, '*', v.version, true
FROM companies c
CROSS JOIN (VALUES
  ('hygienization', 1), ('condenser_cleaning', 1), ('corrective', 3),
  ('duct', 1), ('exhaust', 1), ('movement', 1), ('pressure', 1), ('air_quality', 1)
) AS v(service_type, version)
ON CONFLICT (company_id, service_type, equipment_type, version) DO NOTHING;


INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Foto da evaporadora antes', 'photo', true, NULL, 'Registre a unidade interna antes da higienizacao.'),
  (2, 'Desmontagem realizada', 'yes_no', true, NULL, 'Informe se houve desmontagem.'),
  (3, 'Lavagem quimica realizada', 'yes_no', true, NULL, 'Informe se a lavagem quimica foi realizada.'),
  (4, 'Dreno e bandeja limpos', 'yes_no', true, NULL, 'Verifique escoamento e limpeza.'),
  (5, 'Antibactericida/antifungo aplicado no trocador', 'yes_no', true, NULL, 'Registre a aplicacao no trocador.'),
  (6, 'Ruido ou vibracao anormal identificado', 'yes_no', true, NULL, 'Marque sim quando houver anormalidade e descreva nas observacoes.'),
  (7, 'Foto da evaporadora depois', 'photo', true, NULL, 'Registre o resultado da higienizacao.'),
  (8, 'Tensao da evaporadora', 'number', true, 'V', 'Registre o valor ou nao se aplica com justificativa.'),
  (9, 'Corrente da evaporadora', 'number', true, 'A', 'Registre o valor ou nao se aplica com justificativa.'),
  (10, 'Temperatura de retorno da evaporadora', 'number', true, 'C', 'Registre o valor ou nao se aplica com justificativa.'),
  (11, 'Temperatura de insuflamento da evaporadora', 'number', true, 'C', 'Registre o valor ou nao se aplica com justificativa.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'hygienization' AND d.version = 1
  AND NOT EXISTS (SELECT 1 FROM service_checklist_fields f WHERE f.checklist_id = d.id AND f.field_order = v.ord);

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Foto da condensadora antes', 'photo', true, NULL, 'Registre a unidade externa antes da limpeza.'),
  (2, 'Desmontagem realizada', 'yes_no', true, NULL, 'Informe se houve desmontagem.'),
  (3, 'Lavagem realizada', 'yes_no', true, NULL, 'Informe se a unidade externa foi lavada.'),
  (4, 'Ruido ou vibracao anormal identificado', 'yes_no', true, NULL, 'Registre anormalidades nas observacoes.'),
  (5, 'Vazamento identificado', 'yes_no', true, NULL, 'Registre anormalidades nas observacoes.'),
  (6, 'Verificacao eletrica realizada', 'yes_no', true, NULL, 'Confira conexoes e protecoes.'),
  (7, 'Isolamento da linha frigorigena em bom estado', 'yes_no', true, NULL, 'Confira o isolamento.'),
  (8, 'Metros de isolamento trocados', 'number', true, 'm', 'Use zero quando nenhum trecho foi trocado.'),
  (9, 'Foto da condensadora depois', 'photo', true, NULL, 'Registre o resultado da limpeza.'),
  (10, 'Pressao da linha frigorigena', 'number', true, 'PSI', 'Obrigatorio quando a condensadora fizer parte do ciclo.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'condenser_cleaning' AND d.version = 1
  AND NOT EXISTS (SELECT 1 FROM service_checklist_fields f WHERE f.checklist_id = d.id AND f.field_order = v.ord);

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Serviço realizado', 'text', true, NULL, 'Descreva as ações técnicas executadas.'),
  (2, 'Peças trocadas?', 'yes_no', true, NULL, 'Informe se algum componente foi substituído.'),
  (3, 'Quais peças foram trocadas?', 'text', false, NULL, 'Obrigatório quando a resposta anterior for Sim.'),
  (4, 'Isolamento da linha está em bom estado?', 'yes_no', true, NULL, 'Verificação técnica pós-reparo.'),
  (5, 'Metros de isolamento trocados', 'number', false, 'm', 'Obrigatório quando o isolamento não estiver em bom estado.'),
  (6, 'Higienização pós-serviço realizada?', 'yes_no', true, NULL, 'A higienização pós-serviço é obrigatória.'),
  (7, 'Tensão (V)', 'number', true, 'V', 'Registre a tensão medida.'),
  (8, 'Corrente (A)', 'number', true, 'A', 'Registre a corrente medida.'),
  (9, 'Pressão (PSI)', 'number', true, 'PSI', 'Registre a pressão medida.'),
  (10, 'Temperatura de insuflamento (°C)', 'number', true, '°C', 'Registre a temperatura de insuflamento.'),
  (11, 'Temperatura de retorno (°C)', 'number', true, '°C', 'Registre a temperatura de retorno.'),
  (12, 'Foto do equipamento após o reparo', 'photo', true, NULL, 'Fotografe o equipamento após o reparo.'),
  (13, 'Assinatura do responsável do setor', 'signature', true, NULL, 'Colete a assinatura ao finalizar o serviço.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'corrective'
  AND d.version = 3
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.ord
  );

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, U&'Danos no isolamento identificados?', 'yes_no', true, NULL, 'Inspeção do revestimento dos dutos.'),
  (2, U&'Limpeza mecânica com robô realizada?', 'yes_no', true, NULL, 'Confirmação do uso da câmera robotizada.'),
  (3, U&'Grelhas e difusores limpos?', 'yes_no', true, NULL, 'Higienização dos elementos terminais de ar.'),
  (4, U&'Selos de inspeção recompostos?', 'yes_no', true, NULL, 'Reconstituição da vedação após a abertura para limpeza.'),
  (5, U&'Umidade ou mofo identificados?', 'yes_no', true, NULL, 'Inspeção de contaminantes no interior da tubulação.'),
  (6, U&'Temperatura de saída do duto (\00B0C)', 'number', true, U&'\00B0C', 'Medição do ar na saída do duto após o serviço.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'duct'
  AND d.equipment_type = '*'
  AND d.active = true
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.ord
  );

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Tipo de movimentação', 'status', true, NULL, 'Selecione Instalação, Retirada ou Transferência.'),
  (2, 'Motivo', 'text', true, NULL, 'Justifique a movimentação.'),
  (3, 'Setor de destino', 'text', true, NULL, 'Informe o local para onde o equipamento será levado.'),
  (4, 'Estado do equipamento', 'status', true, NULL, 'Selecione Operacional, Com Defeito ou Para Manutenção.'),
  (5, 'Acessórios', 'text', false, NULL, 'Liste os acessórios que acompanham o equipamento.'),
  (6, 'Proteção para transporte realizada?', 'yes_no', true, NULL, 'Verifique o acondicionamento do equipamento.'),
  (7, 'O equipamento pode ser instalado no destino sem realizar isolamento da área?', 'yes_no', true, NULL, 'Responda Não quando for necessário realizar isolamento da área.'),
  (8, 'Metros estimados de isolamento', 'number', false, 'm', 'Informe o quantitativo quando aplicavel.'),
  (9, 'Foto destino', 'photo', true, NULL, 'Registre o local de destino ou instalação.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'movement'
  AND d.equipment_type = '*'
  AND d.version = 1
  AND NOT EXISTS (
    SELECT 1
    FROM service_checklist_fields f
    WHERE f.checklist_id = d.id
      AND f.field_order = v.ord
  );

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Foto do manômetro', 'photo', true, NULL, 'Fotografia obrigatória do visor com a leitura.'),
  (2, 'Foto da vedação', 'photo', true, NULL, 'Fotografia da vedação da porta.'),
  (3, 'Pressão aferida (Pa)', 'number', true, 'Pa', 'Informe o valor numérico da medição de pressão.'),
  (4, 'Tipo de sala', 'status', true, NULL, 'Selecione Sala Positiva ou Sala Negativa.'),
  (5, 'Conformidade com padrão?', 'yes_no', true, NULL, 'Verifique se a pressão está dentro dos limites.'),
  (6, 'Vedação das portas em bom estado?', 'yes_no', true, NULL, 'Inspecione a vedação das portas.'),
  (7, 'Mola da porta funcionando?', 'yes_no', true, NULL, 'Verifique o funcionamento mecânico da porta.'),
  (8, 'Status do filtro HEPA', 'status', true, NULL, 'Selecione OK, Sujo, Danificado ou Sem Acesso.'),
  (9, 'Status da sala', 'status', true, NULL, 'Selecione Segura para uso, Risco de Contaminação ou Restrita.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'pressure' AND d.equipment_type = '*' AND d.version = 1
  AND NOT EXISTS (
    SELECT 1 FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.ord
  );

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Código QRCODE/Sala', 'text', true, NULL, 'Informe o código QRCODE e a identificação da sala.'),
  (2, 'Ponto de coleta', 'text', true, NULL, 'Informe o ponto exato de coleta.'),
  (3, 'Tipo de coleta', 'status', true, NULL, 'Selecione Semestral de Rotina, Pós-Obras ou Suspeita de Surto.'),
  (4, 'CO₂ (ppm)', 'number', true, 'ppm', 'Informe a concentração de dióxido de carbono.'),
  (5, 'Umidade relativa (%)', 'number', true, '%', 'Referência operacional: 40 a 65%.'),
  (6, 'Temperatura (°C)', 'number', true, '°C', 'Referência operacional: 23 a 26 °C.'),
  (7, 'Velocidade do ar (m/s)', 'number', true, 'm/s', 'Informe a velocidade medida no ponto de coleta.'),
  (8, 'Material particulado', 'status', true, NULL, 'Selecione Limpo ou Poeira em suspensão.'),
  (9, 'ID da amostra microbiológica', 'text', true, NULL, 'Informe o número do lacre ou tubo enviado ao laboratório.'),
  (10, 'Foto da coleta', 'photo', true, NULL, 'Registre o ponto de amostragem.'),
  (11, 'Status da qualidade', 'status', false, NULL, 'Será preenchido após o laudo: Dentro dos Padrões RE 09 ou Acima do Limite.'),
  (12, 'Data da próxima análise', 'text', false, NULL, 'Informe a data limite após a emissão do laudo.'),
  (13, 'Observações técnicas', 'text', false, NULL, 'Registre recomendações e observações adicionais.')
) AS v(ord, label, field_type, required, unit, help_text)
WHERE d.service_type = 'air_quality'
  AND d.equipment_type = '*'
  AND d.version = 1
  AND NOT EXISTS (
    SELECT 1
    FROM service_checklist_fields f
    WHERE f.checklist_id = d.id
      AND f.field_order = v.ord
  );

INSERT INTO service_checklist_fields
  (checklist_id, field_order, label, field_type, required, min_value, max_value, unit, help_text)
SELECT d.id, v.ord, v.label, v.field_type, v.required, v.min_value, v.max_value, v.unit, v.help_text
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (1, 'Limpeza do rotor realizada?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (2, 'Correias em bom estado?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (3, 'Lubrificação realizada?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (4, 'Equipamento sem vibração ou ruído anormal?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, 'Marque Não quando houver vibração ou ruído anormal e registre a justificativa.'),
  (5, 'Sensor de acionamento verificado?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (6, 'Filtros e telas limpos?', 'yes_no', true, NULL::numeric, NULL::numeric, NULL::text, NULL::text),
  (7, 'Tensão (V)', 'number', true, 0::numeric, NULL::numeric, 'V'::text, 'Registre a tensão medida.'),
  (8, 'Corrente (A)', 'number', true, 0::numeric, NULL::numeric, 'A'::text, 'Registre a corrente medida.'),
  (9, 'Velocidade do ar (m/s)', 'number', true, 0::numeric, NULL::numeric, 'm/s'::text, 'Registre a velocidade do ar medida.'),
  (10, 'Foto do serviço realizado', 'photo', true, NULL::numeric, NULL::numeric, NULL::text, 'Fotografe o serviço concluído.'),
  (11, 'Status geral', 'status', true, NULL::numeric, NULL::numeric, NULL::text, 'Selecione OK, Pendente ou Reprovado.'),
  (12, 'Assinatura do responsável do setor', 'signature', true, NULL::numeric, NULL::numeric, NULL::text, 'Peça para o responsável do setor assinar na tela ao terminar.')
) AS v(ord, label, field_type, required, min_value, max_value, unit, help_text)
WHERE d.service_type = 'exhaust'
  AND d.equipment_type = '*'
  AND d.version = 1
  AND NOT EXISTS (
    SELECT 1
    FROM service_checklist_fields f
    WHERE f.checklist_id = d.id AND f.field_order = v.ord
  );

-- Complete the current preventive fields without changing existing answers.
UPDATE service_checklist_fields f
SET label = 'Equipamento sem ruido ou vibracao anormal?'
FROM service_checklist_defs d
WHERE f.checklist_id = d.id AND d.service_type IN ('hygienization', 'condenser_cleaning')
  AND d.version = 1 AND f.field_order = 6 AND d.service_type = 'hygienization';

UPDATE service_checklist_fields f
SET label = CASE f.field_order WHEN 4 THEN 'Equipamento sem ruido ou vibracao anormal?' ELSE 'Equipamento sem vazamento?' END
FROM service_checklist_defs d
WHERE f.checklist_id = d.id AND d.service_type = 'condenser_cleaning'
  AND d.version = 1 AND f.field_order IN (4, 5);

UPDATE service_checklist_fields f
SET field_order = 12
FROM service_checklist_defs d
WHERE f.checklist_id = d.id AND d.service_type = 'condenser_cleaning'
  AND d.version = 1 AND f.field_order = 10 AND f.label = 'Pressao da linha frigorigena'
  AND NOT EXISTS (SELECT 1 FROM service_checklist_fields existing WHERE existing.checklist_id = d.id AND existing.field_order = 12);

INSERT INTO service_checklist_fields (checklist_id, field_order, label, field_type, required, unit)
SELECT d.id, v.field_order, v.label, 'number', true, v.unit
FROM service_checklist_defs d
CROSS JOIN (VALUES
  (10, 'Tensao da condensadora', 'V'),
  (11, 'Corrente da condensadora', 'A')
) AS v(field_order, label, unit)
WHERE d.service_type = 'condenser_cleaning' AND d.version = 1
  AND NOT EXISTS (SELECT 1 FROM service_checklist_fields f WHERE f.checklist_id = d.id AND f.field_order = v.field_order);
