-- Janelas especiais para setores com horário restrito (ex.: Centro Cirúrgico).
CREATE TABLE IF NOT EXISTS special_service_windows (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  target_date DATE NOT NULL,
  establishment_id BIGINT NOT NULL REFERENCES establishments(id),
  service_type TEXT NOT NULL CHECK (service_type IN ('filter_cleaning', 'hygienization', 'mixed')),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  reason TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'released', 'in_progress', 'partially_completed', 'completed', 'cancelled')),
  created_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

CREATE TABLE IF NOT EXISTS special_service_window_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  window_id BIGINT NOT NULL REFERENCES special_service_windows(id) ON DELETE CASCADE,
  equipment_id BIGINT NOT NULL REFERENCES equipment(id),
  team_id BIGINT NOT NULL REFERENCES teams(id),
  service_type TEXT NOT NULL DEFAULT 'hygienization' CHECK (service_type IN ('filter_cleaning', 'hygienization')),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'released', 'in_progress', 'partially_completed', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (window_id, equipment_id),
  UNIQUE (window_id, equipment_id, team_id)
);

CREATE INDEX IF NOT EXISTS special_windows_date_idx ON special_service_windows (company_id, target_date);
CREATE INDEX IF NOT EXISTS special_window_items_equipment_idx ON special_service_window_items (equipment_id, status);
