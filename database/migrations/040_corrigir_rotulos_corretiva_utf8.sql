-- Corrige os rótulos da versão 3 sem depender da codificação do terminal.
UPDATE service_checklist_fields f
SET label = v.label
FROM service_checklist_defs d
JOIN (VALUES
  (1, U&'Servi\00E7o realizado'),
  (2, U&'Pe\00E7as trocadas?'),
  (3, U&'Quais pe\00E7as foram trocadas?'),
  (4, U&'Isolamento da linha est\00E1 em bom estado?'),
  (6, U&'Higieniza\00E7\00E3o p\00F3s-servi\00E7o realizada?'),
  (7, U&'Tens\00E3o (V)'),
  (9, U&'Press\00E3o (PSI)'),
  (10, U&'Temperatura de insuflamento (\00B0C)'),
  (11, U&'Temperatura de retorno (\00B0C)'),
  (12, U&'Foto do equipamento ap\00F3s o reparo'),
  (13, U&'Assinatura do respons\00E1vel do setor')
) AS v(field_order, label) ON true
WHERE f.checklist_id = d.id
  AND d.service_type = 'corrective'
  AND d.version = 3
  AND f.field_order = v.field_order;
