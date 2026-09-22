CREATE TABLE IF NOT EXISTS room_evaluation_rooms (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  establishment_id BIGINT NOT NULL REFERENCES establishments(id),
  unit_id BIGINT REFERENCES units(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  sector TEXT,
  classification TEXT NOT NULL CHECK (classification IN ('critical', 'semicritical', 'non_critical')),
  pressure_enabled BOOLEAN NOT NULL DEFAULT false,
  air_quality_enabled BOOLEAN NOT NULL DEFAULT false,
  pressure_frequency TEXT,
  air_quality_frequency TEXT,
  frequency_justification TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, establishment_id, code),
  CHECK (pressure_enabled OR air_quality_enabled)
);

CREATE TABLE IF NOT EXISTS room_evaluation_campaigns (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  evaluation_type TEXT NOT NULL CHECK (evaluation_type IN ('pressure', 'air_quality')),
  team_id BIGINT REFERENCES teams(id),
  planned_for DATE NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'sent', 'in_progress', 'completed', 'cancelled')),
  created_by BIGINT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS room_evaluation_tasks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  company_id BIGINT NOT NULL REFERENCES companies(id),
  campaign_id BIGINT NOT NULL REFERENCES room_evaluation_campaigns(id) ON DELETE CASCADE,
  room_id BIGINT NOT NULL REFERENCES room_evaluation_rooms(id),
  team_id BIGINT REFERENCES teams(id),
  equipment_id BIGINT REFERENCES equipment(id),
  evaluation_type TEXT NOT NULL CHECK (evaluation_type IN ('pressure', 'air_quality')),
  scheduled_for DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'sent', 'in_progress', 'completed', 'pending', 'rescheduled', 'cancelled', 'incomplete')),
  reschedule_reason TEXT,
  result JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, room_id)
);

CREATE INDEX IF NOT EXISTS room_evaluation_rooms_scope_idx ON room_evaluation_rooms (company_id, establishment_id, active);
CREATE INDEX IF NOT EXISTS room_evaluation_tasks_schedule_idx ON room_evaluation_tasks (company_id, scheduled_for, status);
CREATE INDEX IF NOT EXISTS room_evaluation_tasks_team_idx ON room_evaluation_tasks (team_id, scheduled_for, status);
