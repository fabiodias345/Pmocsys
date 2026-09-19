const { pool } = require('./db');

const ROUTING = {
  duct: { hu: ['hygienization', 'corrective'], aehu: ['general'] },
  exhaust: { hu: ['corrective', 'hygienization'], aehu: ['general'] },
  pressure: { hu: ['corrective', 'hygienization'], aehu: ['general'] },
  air_quality: { hu: ['corrective', 'hygienization'], aehu: ['general'] },
  air_curtain: { hu: ['corrective', 'hygienization'], aehu: ['general'] },
  movement: { hu: ['filter', 'hygienization'], aehu: ['general'] },
};

async function routeOperationalOrder({ companyId, serviceOrderId, establishmentId, serviceType, priority }) {
  const establishment = (await pool.query('SELECT code FROM establishments WHERE id=$1 AND company_id=$2', [establishmentId, companyId])).rows[0];
  const roles = ROUTING[serviceType]?.[String(establishment?.code || '').toUpperCase() === 'HE' ? 'aehu' : 'hu'];
  if (!roles) return { assigned: false, reason: 'service_type_keeps_manual_triage' };
  const teams = (await pool.query(`
    SELECT t.id, t.name, t.role, t.capacity_minutes AS capacity,
      (SELECT COALESCE(SUM(GREATEST(o.quantity, 1) * 60), 0)::int FROM service_orders o
       WHERE o.team_id=t.id AND o.status IN ('planned','scheduled','in_progress')) AS order_load,
      (SELECT COALESCE(SUM(CASE ag.service_type WHEN 'hygienization' THEN 90 WHEN 'condenser_cleaning' THEN 60 ELSE 10 END), 0)::int FROM agenda_services ag
       WHERE ag.team_id=t.id AND ag.scheduled_for=CURRENT_DATE
         AND ag.status IN ('planned','released','scheduled','in_progress','partially_completed','pending_capacity')) AS agenda_load
    FROM teams t
    WHERE t.company_id=$1 AND t.establishment_id=$2 AND t.active=true
      AND t.name !~* '(^|[^0-9])equipe\\s*5($|[^0-9])'
  `, [companyId, establishmentId])).rows.filter((team) => roles.includes(team.role));
  if (!teams.length) return { assigned: false, reason: 'no_compatible_team' };
  teams.sort((a, b) => {
    const aLoad = Number(a.order_load) + Number(a.agenda_load);
    const bLoad = Number(b.order_load) + Number(b.agenda_load);
    return Number(aLoad >= Number(a.capacity)) - Number(bLoad >= Number(b.capacity)) || aLoad - bLoad || Number(a.id) - Number(b.id);
  });
  const team = teams[0];
  const load = Number(team.order_load) + Number(team.agenda_load);
  const dispatchStatus = priority === 'urgent' || priority === 'high' ? 'ready' : 'pending';
  await pool.query(`UPDATE service_orders SET team_id=$2, team_name=$3, dispatch_status=$4
    WHERE id=$1 AND status IN ('planned','scheduled')`, [serviceOrderId, team.id, team.name, dispatchStatus]);
  return { assigned: true, teamId: team.id, teamName: team.name, capacityUsed: load, capacity: Number(team.capacity), dispatchStatus };
}

async function routeUnassignedOperationalOrders(companyId) {
  const orders = (await pool.query(`
    SELECT o.id, COALESCE(o.establishment_id, u.establishment_id) AS establishment_id, o.service_type, o.priority
    FROM service_orders o
    LEFT JOIN establishments e ON e.id = o.establishment_id
    LEFT JOIN units u ON u.id = o.unit_id
    LEFT JOIN clients c ON c.id = u.client_id
    WHERE (e.company_id = $1 OR c.company_id = $1)
      AND team_id IS NULL
      AND service_type IN ('exhaust', 'air_quality', 'air_curtain')
      AND status IN ('planned', 'scheduled')
    ORDER BY id
  `, [companyId])).rows;
  for (const order of orders) {
    await routeOperationalOrder({
      companyId,
      serviceOrderId: order.id,
      establishmentId: order.establishment_id,
      serviceType: order.service_type,
      priority: order.priority,
    });
  }
  return orders.length;
}

module.exports = { routeOperationalOrder, routeUnassignedOperationalOrders };
