UPDATE service_checklist_fields
SET label = U&'C\00F3digo QRCODE/Sala',
    help_text = U&'Informe o c\00F3digo QRCODE e a identifica\00E7\00E3o da sala.'
WHERE field_order = 1
  AND checklist_id IN (
    SELECT id
    FROM service_checklist_defs
    WHERE service_type = 'air_quality'
      AND equipment_type = '*'
  );
