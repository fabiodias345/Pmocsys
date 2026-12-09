-- Lista conferida em docs/frota/originais/maquinas_he_hu_antigo_hc.csv.
CREATE TEMP TABLE aehu_fleet (
  tag TEXT UNIQUE, qr_code TEXT PRIMARY KEY, location TEXT NOT NULL,
  model TEXT NOT NULL, manufacturer TEXT NOT NULL, serial_number TEXT,
  criticality TEXT NOT NULL CHECK (criticality IN ('ALTA', 'BAIXA')), capacity_label TEXT,
  equipment_id BIGINT UNIQUE
) ON COMMIT DROP;

INSERT INTO aehu_fleet (tag, qr_code, location, model, manufacturer, serial_number, criticality, capacity_label)
VALUES
  ('1285734', '1', 'Almoxarifado', 'Split', 'Philco', NULL, 'BAIXA', '24000'),
  ('1285588', '2', 'Manutenção - Chefia', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('257152', '3', 'Manutenção - Oficina', 'Split', 'Elgin', NULL, 'BAIXA', '30000'),
  ('158378', '4', 'Serviços Gerais - Secretaria', 'Split', 'Philco', NULL, 'BAIXA', '24000'),
  ('1285761', '5', 'DASC - Recepção', 'Split', 'Elgin', NULL, 'BAIXA', '30000'),
  ('158369', '6', 'DASC - CHEFIA', 'Split', 'Midea', NULL, 'BAIXA', '12000'),
  ('207797', '7', 'DASC - Secretaria', 'Split', 'Gree', NULL, 'BAIXA', '12000'),
  ('207798', '8', 'DASC - Secretaria - Sala 2', 'Split', 'Gree', NULL, 'BAIXA', '9000'),
  ('158374', '9', 'DASC - Consultório - Dentista', 'Split', 'Philco', NULL, 'BAIXA', '24000'),
  ('158373', '10', 'DASC - Consultório - Dentista', 'Split', 'Philco', NULL, 'BAIXA', '24000'),
  ('208450', '11', 'DASC - Consultório - Dentista', 'Split', 'Gree', NULL, 'BAIXA', '9000'),
  ('207799', '12', 'DASC - Consultório 4', 'Split', 'Gree', NULL, 'BAIXA', '9000'),
  ('158375', '13', 'DASC - Sala Repouso', 'Split', 'Philco', NULL, 'BAIXA', '12000'),
  ('207803', '14', 'DASC - Sala de Vacinas', 'Split', 'Philco', NULL, 'BAIXA', '7500'),
  ('207802', '15', 'DASC - Sala de triagem', 'Split', 'Philco', NULL, 'BAIXA', '7500'),
  ('207801', '16', 'DASC - Sala de Eletro', 'Split', 'Gree', NULL, 'BAIXA', '9000'),
  ('207800', '17', 'DASC - Consultório 3', 'Split', 'Gree', NULL, 'BAIXA', '18000'),
  ('158371', '18', 'DASC - Consultório 2', 'Split', 'Philco', NULL, 'BAIXA', '18000'),
  ('158370', '19', 'DASC - Consultorio 5', 'Split', 'Philco', NULL, 'BAIXA', '18000'),
  ('257575', '20', 'Arquivo - Separação Prontuário', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('1285009', '21', 'Arquivo - Geral Prontuário', 'Split', 'Elgin', NULL, 'BAIXA', '48000'),
  ('194434', '22', 'Informática', 'Split', 'Midea', NULL, 'BAIXA', '48000'),
  ('158376', '23', 'Higiêne - Chefia', 'Split', 'Midea', NULL, 'BAIXA', '30000'),
  ('1285676', '24', 'Cozinha - Geral', 'Split', 'Philco', NULL, 'BAIXA', '18000'),
  ('233962', '25', 'Lavoratório - Hematologia', 'Split', 'Elgin', NULL, 'BAIXA', '30000'),
  ('255227', '26', 'Convenios', 'Split', 'Elgin', NULL, 'BAIXA', '30000'),
  ('209099', '27', 'Lavboratório Preparo Reagentes', 'Split', 'Midea', NULL, 'BAIXA', '12000'),
  ('209096', '28', 'Laboratório Coproscopia', 'Split', 'Midea', NULL, 'BAIXA', '12000'),
  ('1285760', '29', 'Centro de Materiais', 'Split', 'Elgin', NULL, 'ALTA', '30000'),
  ('1292116', '30', 'Laboratório - Parasito', 'Split', 'Midea', NULL, 'BAIXA', '12000'),
  ('257572', '31', 'Coleta - Sala de Coleta', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  (NULL, '32', 'Coleta - Recepção', 'Split', 'Eletrolux', NULL, 'BAIXA', '12000'),
  ('1285586', '33', 'Sala de Urgência', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('1285010', '34', 'Sala 22 - Reuniões', 'Split', 'Elgin', NULL, 'BAIXA', '48000'),
  (NULL, '35', 'Sala 21 - Reuniões', 'Split', 'Carrier', NULL, 'BAIXA', 'sem etiqueta'),
  ('1307803', '36', 'Seviço Social - Copa', 'Split', 'Agrato', NULL, 'BAIXA', '24000'),
  ('1285661', '37', 'Ouvidoria', 'Split', 'Philco', NULL, 'BAIXA', '18000'),
  ('158379', '38', 'Serviço Social - Sala 04', 'Split', 'Gree', NULL, 'BAIXA', '9000'),
  ('158382', '39', 'Serviço Social - Sala 03', 'Split', 'Gree', NULL, 'BAIXA', '9000'),
  ('1307774', '40', 'Serviço Social - Sala 02', 'Split', 'Agrato', NULL, 'BAIXA', '12000'),
  ('158383', '41', 'Serviço Social - Sala 01', 'Split', 'Gree', NULL, 'BAIXA', '13000'),
  ('257581', '42', 'Infusional - Sala de Infusão', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257151', '43', 'Central de Agendamento', 'Split', 'Elgin', NULL, 'BAIXA', '30000'),
  ('1285642', '44', 'Farmácia - Medicamento Controlado', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('252155', '45', 'Farmácia - Recepção', 'Split', 'Brize', NULL, 'BAIXA', '24000'),
  ('252157', '46', 'Farmácia - Sala Freezer', 'Split', 'Brize', NULL, 'BAIXA', '24000'),
  ('158318', '47', 'Farmácia - Sala Rotulagem', 'Split', 'Brize', NULL, 'BAIXA', '9000'),
  ('252153', '48', 'Farmácia - Secretaria', 'Split', 'Brize', NULL, 'BAIXA', '12000'),
  ('257568', '49', 'Gerência Administrativa - Chefia', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('257567', '50', 'Gerência de Enfermagem - Chefia', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('1285583', '51', 'Setor 01 - Recepção', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('1285587', '52', 'Setor 1 - Sala 14', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('257576', '53', 'Setor 1 - Sala Discuissão Caso', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257591', '54', 'Setor 1 - Sala 15', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('1285585', '55', 'Setor 1 - Sala 16', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  (NULL, '56', 'Setor 2 - Sala 03', 'Split', 'Primer', NULL, 'BAIXA', '12000'),
  ('257582', '57', 'Setor 3 - Sala Discussão de Caso', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('1285677', '58', 'Sala Sensorial - Autismo', 'Split', 'Philco', NULL, 'BAIXA', '18000'),
  ('257570', '59', 'Setor 4 - Recepção', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('208441', '60', 'Setor 4 - Sala 02', 'Split', 'Komeco', NULL, 'BAIXA', '18000'),
  ('1585581', '61', 'Setor 4 - Sala 08', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('1285584', '62', 'Setor 4 - Sala 11', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('1285582', '63', 'Setor 4 - Sala 12', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('1285579', '64', 'Setor 4 - Sala Discussão Caso', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('257587', '65', 'Setor 5 - Sala 01', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257580', '66', 'Setor 5 - Sala 04', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257579', '67', 'Setor 5 - Sala 05', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257588', '68', 'Setor 5 - Sala Discussão de Caso', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('209370', '69', 'Setor 6 - Sala Discussão Caso', 'Split', 'Consul', NULL, 'BAIXA', '12000'),
  ('257583', '70', 'Setor 6 - Sala 04', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257586', '71', 'Setor 6 - Sala 06', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('158392', '72', 'Oftalmo - Recepção', 'Split', 'Philco', NULL, 'BAIXA', '18000'),
  ('1307809', '73', 'Oftalmo - Sala 01', 'Split', 'Agratto', NULL, 'BAIXA', '18000'),
  ('1307810', '74', 'Oftalmo - Sala 02', 'Split', 'Agratto', NULL, 'BAIXA', '18000'),
  ('158385', '75', 'Oftalmo - Sala 03', 'Split', 'Agratto', NULL, 'BAIXA', '24000'),
  ('1337802', '76', 'Oftalmo - Sala 04', 'Split', 'Agratto', NULL, 'BAIXA', '24000'),
  ('158389', '77', 'Oftalmo - Sala 05', 'Split', 'Philco', NULL, 'BAIXA', '18000'),
  ('158399', '78', 'Oftalmo - Sala 06', 'Split', 'Philco', NULL, 'BAIXA', '18000'),
  ('158387', '79', 'Oftalmo - Sala 07', 'Split', 'Philco', NULL, 'BAIXA', '24000'),
  ('158386', '80', 'Oftalmo - Sala 08', 'Split', 'Philco', NULL, 'BAIXA', '24000'),
  ('158391', '81', 'Oftalmo - Sala 09', 'Split', 'Philco', NULL, 'BAIXA', '18000'),
  ('207793', '82', 'Oftalmo - Sala 10', 'Split', 'Gree', NULL, 'BAIXA', '12000'),
  ('1285632', '83', 'Oftalmo - Sala 11', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('1285631', '84', 'Oftalmo - Sala 12', 'Split', 'Elgin', NULL, 'BAIXA', '12000'),
  ('207796', '85', 'Oftalmo - Sala 13', 'Split', 'Gree', NULL, 'BAIXA', '12000'),
  ('170830', '86', 'Pequena Cirurgia - Sala 01', 'Split', 'York', NULL, 'BAIXA', '12000'),
  ('170831', '87', 'Pequena Cirurgia - Sala 02', 'Split', 'York', NULL, 'BAIXA', '12000'),
  ('257155', '88', 'Pequena Cirurgia - Sala 03', 'Split', 'Elgin', NULL, 'BAIXA', '30000'),
  ('257589', '89', 'Eletroimagem - Sala 01', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257577', '90', 'Eletroimagem - Sala 05', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257585', '91', 'Eletroimagem - Sala 06', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257573', '92', 'Eletroimagem - Sala 07', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257590', '93', 'Eletroimagem - Sala 08', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257571', '94', 'Eletroimagem - Sala 09', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('257578', '95', 'Eletroimagem - Sala 03', 'Split', 'Elgin', NULL, 'BAIXA', '24000'),
  ('208282', '96', 'Psicologia - Sala 01', 'Split', 'Hitach', NULL, 'BAIXA', '12000'),
  ('208281', '97', 'Psicologia - Sala 02', 'Split', 'Hitach', NULL, 'BAIXA', '12000'),
  ('208279', '98', 'Psicologia - Recepção', 'Split', 'Gree', NULL, 'BAIXA', '13000'),
  ('208280', '99', 'Psicologia - Sala 03', 'Split', 'Gree', NULL, 'BAIXA', '13000'),
  ('1307767', '100', 'Psicologia - Sala Gamelito', 'Split', 'Agrato', NULL, 'BAIXA', '12000'),
  ('158366', '101', 'Nutrição - Sala 01', 'Split', 'Gree', NULL, 'BAIXA', '13000'),
  ('158365', '102', 'Nutrição - Sala 02', 'Split', 'Gree', NULL, 'BAIXA', '13000');

LOCK TABLE equipment IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  target_unit BIGINT;
  target_establishment BIGINT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM establishments WHERE active AND code IN ('AEHU', 'HE')) THEN
    RETURN;
  END IF;

  SELECT u.id, est.id INTO STRICT target_unit, target_establishment
  FROM units u
  JOIN establishments est ON est.id = u.establishment_id
  JOIN clients c ON c.id = u.client_id AND c.company_id = est.company_id
  WHERE u.active AND est.active AND est.code IN ('AEHU', 'HE')
    AND u.location_code = 'AEHU';

  IF (SELECT count(*) FROM aehu_fleet) <> 102 THEN
    RAISE EXCEPTION 'A lista AEHU deve conter 102 equipamentos';
  END IF;

  UPDATE aehu_fleet f SET equipment_id = (
    SELECT e.id FROM equipment e
    WHERE e.unit_id = target_unit
      AND (e.establishment_id IS NULL OR e.establishment_id = target_establishment)
      AND (e.tag = f.tag OR (e.tag IS NULL AND e.qr_code = f.qr_code))
  );

  IF EXISTS (
    SELECT 1 FROM aehu_fleet f JOIN equipment e ON e.qr_code = f.qr_code
    WHERE e.id IS DISTINCT FROM f.equipment_id
  ) THEN
    RAISE EXCEPTION 'Um QR Code da lista AEHU já pertence a outro equipamento';
  END IF;

  UPDATE equipment e
  SET tag = f.tag, qr_code = f.qr_code, location = f.location, model = f.model,
      manufacturer = f.manufacturer, serial_number = COALESCE(f.serial_number, e.serial_number),
      criticality = f.criticality, capacity_label = f.capacity_label, active = true,
      capacity_btu = CASE WHEN f.capacity_label ~ '^[0-9]+$' THEN f.capacity_label::integer END,
      establishment_id = target_establishment, sector = split_part(f.location, ' - ', 1)
  FROM aehu_fleet f WHERE e.id = f.equipment_id;

  UPDATE equipment e SET active = false
  WHERE e.unit_id = target_unit AND e.active
    AND (e.establishment_id IS NULL OR e.establishment_id = target_establishment)
    AND NOT EXISTS (SELECT 1 FROM aehu_fleet f WHERE f.equipment_id = e.id);

  INSERT INTO equipment (unit_id, establishment_id, tag, qr_code, location, model,
    manufacturer, serial_number, criticality, capacity_label, capacity_btu, sector)
  SELECT target_unit, target_establishment, f.tag, f.qr_code, f.location, f.model,
    f.manufacturer, f.serial_number, f.criticality, f.capacity_label,
    CASE WHEN f.capacity_label ~ '^[0-9]+$' THEN f.capacity_label::integer END,
    split_part(f.location, ' - ', 1)
  FROM aehu_fleet f WHERE f.equipment_id IS NULL;

  IF (SELECT count(*) FROM equipment e WHERE e.unit_id = target_unit AND e.active
      AND COALESCE(e.establishment_id, target_establishment) = target_establishment) <> 102 THEN
    RAISE EXCEPTION 'A frota ativa AEHU deve conter 102 equipamentos';
  END IF;
END
$$;
