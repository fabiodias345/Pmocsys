ALTER TABLE service_orders ADD COLUMN IF NOT EXISTS team_id BIGINT REFERENCES teams(id);
CREATE INDEX IF NOT EXISTS service_orders_team_schedule_idx ON service_orders (team_id, scheduled_for, status);
