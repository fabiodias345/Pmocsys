const USER_ROLES = Object.freeze(['admin', 'manager', 'technician', 'viewer']);
const SERVICE_ORDER_STATUSES = Object.freeze([
  'planned',
  'scheduled',
  'in_progress',
  'completed',
  'cancelled',
]);

function assertEnum(value, allowed, field) {
  if (!allowed.includes(value)) throw new TypeError(`${field} invalido`);
}

function createServiceOrder(input) {
  if (!input || !Number.isInteger(input.unitId) || input.unitId <= 0) {
    throw new TypeError('unitId invalido');
  }
  const status = input.status || 'planned';
  assertEnum(status, SERVICE_ORDER_STATUSES, 'status');
  return Object.freeze({
    unitId: input.unitId,
    planId: input.planId ?? null,
    assignedTo: input.assignedTo ?? null,
    status,
    scheduledFor: input.scheduledFor ?? null,
    notes: input.notes ?? null,
  });
}

module.exports = { USER_ROLES, SERVICE_ORDER_STATUSES, createServiceOrder };
