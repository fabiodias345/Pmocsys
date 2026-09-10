ALTER TABLE special_service_windows DROP CONSTRAINT IF EXISTS special_service_windows_service_type_check;
ALTER TABLE special_service_windows ADD CONSTRAINT special_service_windows_service_type_check
  CHECK (service_type IN ('filter_cleaning', 'hygienization', 'mixed'));

ALTER TABLE special_service_window_items ADD COLUMN IF NOT EXISTS service_type TEXT NOT NULL DEFAULT 'hygienization';
ALTER TABLE special_service_window_items DROP CONSTRAINT IF EXISTS special_service_window_items_service_type_check;
ALTER TABLE special_service_window_items ADD CONSTRAINT special_service_window_items_service_type_check
  CHECK (service_type IN ('filter_cleaning', 'hygienization'));
