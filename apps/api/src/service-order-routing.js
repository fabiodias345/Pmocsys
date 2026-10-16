const { pool } = require('./db');
const { TEAM_READY_SQL } = require('./team-availability');

// Official team priorities are documented in docs/regras-agenda-operacional.md.

const HU_CORRECTIVE_TYPES = ['corrective', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement'];
const ROUTING = {
  filter_cleaning: { hu: ['filter'], aehu: ['general'] },
  hygienization: { hu: ['hygienization'], aehu: ['general'] },
  condenser_cleaning: { hu: ['hygienization'], aehu: ['general'] },
  corrective: { hu: ['corrective'], aehu: ['general'] },
  duct: { hu: ['hygienization'], aehu: ['general'] },
  exhaust: { hu: ['corrective'], aehu: ['general'] },
  pressure: { hu: ['corrective'], aehu: ['general'] },
  air_quality: { hu: ['corrective'], aehu: ['general'] },
  air_curtain: { hu: ['corrective'], aehu: ['general'] },
  movement: { hu: ['corrective'], aehu: ['general'] },
};

async function routeOperationalOrder({ companyId, serviceOrderId, establishmentId, serviceType, priority, additionalTeamIds = [], assignmentSource = 'automatic', queryable = pool }) {
  const establishment = (await queryable.query('SELECT code FROM establishments WHERE id=$1 AND company_id=$2', [establishmentId, companyId])).rows[0];
  const roles = ROUTING[serviceType]?.[['HE', 'AEHU'].includes(String(establishment?.code || '').toUpperCase()) ? 'aehu' : 'hu'];
  if (!roles) return { assigned: false, reason: 'service_type_keeps_manual_triage' };
  const extraIds = new Set(additionalTeamIds.map(String));
  const teams = (await queryable.query(`
    SELECT t.id, t.name, t.role, t.capacity_minutes AS capacity,
      (SELECT COALESCE(SUM(GREATEST(o.quantity, 1) * 60), 0)::int FROM service_orders o
       WHERE o.team_id=t.id AND o.status IN ('planned','scheduled','in_progress')) AS order_load,
      (SELECT COALESCE(SUM(CASE ag.service_type WHEN 'hygienization' THEN 90 WHEN 'condenser_cleaning' THEN 60 ELSE 10 END), 0)::int FROM agenda_services ag
       WHERE ag.team_id=t.id AND ag.scheduled_for=CURRENT_DATE
         AND ag.status IN ('planned','released','scheduled','in_progress','partially_completed','pending_capacity')) AS agenda_load
    FROM teams t
    WHERE t.company_id=$1 AND t.establishment_id=$2 AND t.active=true
      AND ${TEAM_READY_SQL}
      AND t.name !~* '(^|[^0-9])equipe\\s*5($|[^0-9])'
  `, [companyId, establishmentId])).rows.filter((team) => roles.includes(team.role) || extraIds.has(String(team.id)));
  if (!teams.length) return { assigned: false, reason: 'no_compatible_team' };
  const candidates = teams;
  candidates.sort((a, b) => {
    const aLoad = Number(a.order_load) + Number(a.agenda_load);
    const bLoad = Number(b.order_load) + Number(b.agenda_load);
    return Number(aLoad >= Number(a.capacity)) - Number(bLoad >= Number(b.capacity))
      || Number(!roles.includes(a.role)) - Number(!roles.includes(b.role))
      || aLoad - bLoad || Number(a.id) - Number(b.id);
  });
  const team = candidates[0];
  const load = Number(team.order_load) + Number(team.agenda_load);
  const dispatchStatus = priority === 'urgent' || priority === 'high' ? 'ready' : 'pending';
  const source = roles.includes(team.role) ? 'automatic' : assignmentSource;
  await queryable.query(`UPDATE service_orders SET team_id=$2, team_name=$3, dispatch_status=$4, team_assignment_source=$5
    WHERE id=$1 AND status IN ('planned','scheduled')`, [serviceOrderId, team.id, team.name, dispatchStatus, source]);
  return { assigned: true, teamId: team.id, teamName: team.name, capacityUsed: load, capacity: Number(team.capacity), dispatchStatus };
}

async function routeUnassignedOperationalOrders(companyId, date, correctiveSupportResolver) {
  const orders = (await pool.query(`
    SELECT o.id, COALESCE(o.establishment_id, u.establishment_id) AS establishment_id, o.service_type, o.priority
    FROM service_orders o
    LEFT JOIN establishments e ON e.id = o.establishment_id
    LEFT JOIN units u ON u.id = o.unit_id
    LEFT JOIN clients c ON c.id = u.client_id
    WHERE (e.company_id = $1 OR c.company_id = $1)
      AND team_id IS NULL
      AND service_type = ANY($2::text[])
      AND status IN ('planned', 'scheduled')
    ORDER BY id
  `, [companyId, Object.keys(ROUTING)])).rows;
  const supportByEstablishment = new Map();
  for (const order of orders) {
    let additionalTeamIds = [];
    if (HU_CORRECTIVE_TYPES.includes(order.service_type) && correctiveSupportResolver) {
      const key = String(order.establishment_id);
      if (!supportByEstablishment.has(key)) supportByEstablishment.set(key, await correctiveSupportResolver(order.establishment_id, date));
      additionalTeamIds = supportByEstablishment.get(key);
    }
    await routeOperationalOrder({
      companyId,
      serviceOrderId: order.id,
      establishmentId: order.establishment_id,
      serviceType: order.service_type,
      priority: order.priority,
      additionalTeamIds,
      assignmentSource: additionalTeamIds.length ? 'automatic_support' : 'automatic',
    });
  }
  return orders.length;
}

async function rebalanceAutomaticallyRoutedCorrectives(companyId, date, correctiveSupportResolver) {
  const orders = (await pool.query(`SELECT o.id, o.establishment_id, o.service_type, o.priority
    FROM service_orders o JOIN establishments e ON e.id = o.establishment_id
    WHERE e.company_id = $1 AND e.code = 'HU' AND o.team_assignment_source = 'automatic'
      AND o.service_type = ANY($2::text[]) AND COALESCE(o.scheduled_for, o.request_date) <= $3
      AND o.status IN ('planned', 'scheduled') ORDER BY CASE o.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 ELSE 2 END, o.id`, [companyId, HU_CORRECTIVE_TYPES, date])).rows;
  const supportByEstablishment = new Map();
  for (const order of orders) {
    const key = String(order.establishment_id);
    if (!supportByEstablishment.has(key)) supportByEstablishment.set(key, await correctiveSupportResolver(order.establishment_id, date));
    const additionalTeamIds = supportByEstablishment.get(key);
    if (!additionalTeamIds.length) continue;
    await routeOperationalOrder({
      companyId,
      serviceOrderId: order.id,
      establishmentId: order.establishment_id,
      serviceType: order.service_type,
      priority: order.priority,
      additionalTeamIds,
      assignmentSource: 'automatic_support',
    });
  }
  return orders.length;
}

module.exports = { routeOperationalOrder, routeUnassignedOperationalOrders, rebalanceAutomaticallyRoutedCorrectives, HU_CORRECTIVE_TYPES };
