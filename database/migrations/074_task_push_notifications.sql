CREATE TABLE IF NOT EXISTS app_push_installations (
  fid TEXT PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  technician_id BIGINT NOT NULL REFERENCES technicians(id),
  team_id BIGINT NOT NULL REFERENCES teams(id),
  active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS app_push_installations_team_idx ON app_push_installations(team_id) WHERE active;

CREATE TABLE IF NOT EXISTS app_task_notification_batches (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  team_id BIGINT NOT NULL REFERENCES teams(id),
  task_count INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'waiting_device', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS app_task_notification_batches_pending_idx
  ON app_task_notification_batches(next_attempt_at) WHERE status IN ('pending', 'sending', 'waiting_device', 'failed');

CREATE TABLE IF NOT EXISTS app_task_notification_deliveries (
  batch_id BIGINT NOT NULL REFERENCES app_task_notification_batches(id) ON DELETE CASCADE,
  fid TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'invalid')),
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ,
  last_error TEXT,
  PRIMARY KEY (batch_id, fid)
);

CREATE TABLE IF NOT EXISTS app_task_assignment_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  team_id BIGINT NOT NULL REFERENCES teams(id),
  source_type TEXT NOT NULL CHECK (source_type IN ('agenda', 'service_order', 'room_evaluation')),
  source_id BIGINT NOT NULL,
  batch_id BIGINT REFERENCES app_task_notification_batches(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS app_task_assignment_events_ready_idx
  ON app_task_assignment_events(team_id, created_at) WHERE batch_id IS NULL;
CREATE INDEX IF NOT EXISTS app_task_assignment_events_batch_idx ON app_task_assignment_events(batch_id);

CREATE OR REPLACE FUNCTION record_app_task_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  active_assignment BOOLEAN;
  was_active BOOLEAN := false;
  same_active_assignment BOOLEAN := false;
  task_source TEXT;
  task_company_id BIGINT;
BEGIN
  IF TG_TABLE_NAME = 'agenda_services' THEN
    active_assignment := NEW.status IN ('planned', 'released', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity');
    IF TG_OP = 'UPDATE' THEN
      was_active := OLD.status IN ('planned', 'released', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather', 'pending_capacity');
    END IF;
    task_source := 'agenda';
  ELSIF TG_TABLE_NAME = 'service_orders' THEN
    active_assignment := NEW.status IN ('planned', 'scheduled', 'in_progress', 'partially_completed')
      AND NEW.service_type IN ('corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement');
    IF TG_OP = 'UPDATE' THEN
      was_active := OLD.status IN ('planned', 'scheduled', 'in_progress', 'partially_completed')
        AND OLD.service_type IN ('corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement');
    END IF;
    task_source := 'service_order';
  ELSE
    active_assignment := NEW.status IN ('scheduled', 'sent', 'in_progress', 'incomplete');
    IF TG_OP = 'UPDATE' THEN
      was_active := OLD.status IN ('scheduled', 'sent', 'in_progress', 'incomplete');
    END IF;
    task_source := 'room_evaluation';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    same_active_assignment := OLD.team_id IS NOT DISTINCT FROM NEW.team_id AND was_active;
  END IF;
  IF NEW.team_id IS NOT NULL AND active_assignment AND NOT same_active_assignment THEN
    SELECT company_id INTO task_company_id FROM teams WHERE id = NEW.team_id;
    INSERT INTO app_task_assignment_events(company_id, team_id, source_type, source_id)
      VALUES (task_company_id, NEW.team_id, task_source, NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS app_task_assignment_agenda ON agenda_services;
CREATE TRIGGER app_task_assignment_agenda AFTER INSERT OR UPDATE OF team_id, status ON agenda_services
  FOR EACH ROW EXECUTE FUNCTION record_app_task_assignment();
DROP TRIGGER IF EXISTS app_task_assignment_order ON service_orders;
CREATE TRIGGER app_task_assignment_order AFTER INSERT OR UPDATE OF team_id, status, service_type ON service_orders
  FOR EACH ROW EXECUTE FUNCTION record_app_task_assignment();
DROP TRIGGER IF EXISTS app_task_assignment_room ON room_evaluation_tasks;
CREATE TRIGGER app_task_assignment_room AFTER INSERT OR UPDATE OF team_id, status ON room_evaluation_tasks
  FOR EACH ROW EXECUTE FUNCTION record_app_task_assignment();
