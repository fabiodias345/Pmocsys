DELETE FROM service_checklist_fields f
USING service_checklist_defs d
WHERE f.checklist_id = d.id
  AND d.service_type = 'filter_cleaning'
  AND f.field_type = 'signature';
