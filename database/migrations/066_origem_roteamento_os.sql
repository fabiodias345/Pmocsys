ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS team_assignment_source TEXT
    CHECK (team_assignment_source IN ('manual', 'automatic', 'automatic_support'));

CREATE INDEX IF NOT EXISTS service_orders_auto_corrective_idx
  ON service_orders (team_assignment_source, service_type, status, scheduled_for)
  WHERE team_assignment_source IN ('automatic', 'automatic_support');
