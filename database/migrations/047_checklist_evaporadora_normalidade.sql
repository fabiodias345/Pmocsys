-- A resposta Sim deve representar equipamento normal nas inspeções de ruído.
UPDATE service_checklist_fields f
SET label = 'Equipamento sem ruido ou vibracao anormal?',
    help_text = 'Responda Sim quando o equipamento estiver normal. Responda Nao somente se houver ruido ou vibracao e descreva a anormalidade.'
FROM service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'hygienization'
  AND d.version = 1
  AND f.field_order = 6;
