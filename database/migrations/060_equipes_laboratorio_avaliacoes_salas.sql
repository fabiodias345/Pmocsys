ALTER TABLE teams DROP CONSTRAINT IF EXISTS teams_role_check;

ALTER TABLE teams
  ADD CONSTRAINT teams_role_check CHECK (role IN (
    'general',
    'filter',
    'hygienization',
    'corrective',
    'room_pressure',
    'room_air_quality',
    'room_evaluations'
  ));
