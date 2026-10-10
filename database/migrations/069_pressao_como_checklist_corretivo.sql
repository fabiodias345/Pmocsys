ALTER TABLE service_orders
  ADD COLUMN IF NOT EXISTS checklist_type TEXT;

ALTER TABLE service_orders
  DROP CONSTRAINT IF EXISTS service_orders_checklist_type_check;

ALTER TABLE service_orders
  ADD CONSTRAINT service_orders_checklist_type_check
  CHECK (checklist_type IS NULL OR (service_type = 'corrective' AND checklist_type = 'pressure'));

UPDATE room_evaluation_tasks
SET status = 'cancelled'
WHERE evaluation_type = 'pressure'
  AND status NOT IN ('completed', 'cancelled');

UPDATE room_evaluation_campaigns c
SET status = 'cancelled'
WHERE c.evaluation_type = 'pressure'
  AND c.status NOT IN ('completed', 'cancelled');
