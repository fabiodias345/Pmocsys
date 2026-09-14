-- Corrige os rótulos do checklist de dutos com escapes Unicode SQL.
UPDATE service_checklist_fields f
SET label = v.label, help_text = v.help_text
FROM service_checklist_defs d
JOIN (VALUES
  (1, U&'Danos no isolamento identificados?', U&'Inspe\00E7\00E3o do revestimento dos dutos.'),
  (2, U&'Limpeza mec\00E2nica com rob\00F4 realizada?', U&'Confirma\00E7\00E3o do uso da c\00E2mera robotizada.'),
  (3, U&'Grelhas e difusores limpos?', U&'Higieniza\00E7\00E3o dos elementos terminais de ar.'),
  (4, U&'Selos de inspe\00E7\00E3o recompostos?', U&'Reconstitui\00E7\00E3o da veda\00E7\00E3o ap\00F3s a abertura para limpeza.'),
  (5, U&'Umidade ou mofo identificados?', U&'Inspe\00E7\00E3o de contaminantes no interior da tubula\00E7\00E3o.'),
  (6, U&'Temperatura de sa\00EDda do duto (\00B0C)', U&'Medi\00E7\00E3o do ar na sa\00EDda do duto ap\00F3s o servi\00E7o.')
) AS v(field_order, label, help_text) ON true
WHERE f.checklist_id = d.id
  AND d.service_type = 'duct'
  AND d.active = true
  AND f.field_order = v.field_order;
