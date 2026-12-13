// GET /dashboard/summary?period=week|month
// Resumo da Visão geral:
//   teams — todos os serviços atribuídos por equipe (realizadas/meta + percentual)
//   os    — situação das ordens de serviço (pendentes, atrasadas, em andamento, concluídas)
// Acesso: qualquer usuário autenticado, sempre no escopo da própria empresa.
const { pool } = require('./db');
const { fullAdmin, technicalAdmin } = require('./access');

function json(response, status, body, request) {
  response.writeHead(status, {
    'content-type': 'application/json',
    'access-control-allow-origin': (['http://localhost:4173', 'http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'),
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, OPTIONS',
  });
  response.end(JSON.stringify(body));
}

function periodBounds(period) {
  // Valores controlados em handleDashboardSummary; nunca interpolar outro texto.
  if (period === 'month') {
    return {
      start: "date_trunc('month', current_date)::date",
      end: "(date_trunc('month', current_date) + interval '1 month - 1 day')::date",
    };
  }
  return {
    start: "date_trunc('week', current_date)::date",
    end: "(date_trunc('week', current_date)::date + 6)",
  };
}

async function handleDashboardSummary(request, response, user, url) {
  try {
    const period = url.searchParams.get('period') === 'month' ? 'month' : 'week';
    const bounds = periodBounds(period);
    const companyId = user.companyId;
    const establishmentId = fullAdmin(user) ? null : user.establishmentId;
    if (!fullAdmin(user) && !establishmentId) return json(response, 403, { error: 'forbidden' }, request);
    const teamScope = establishmentId ? ' AND e.id = $2' : '';
    const teamParams = establishmentId
      ? [companyId, establishmentId]
      : [companyId];
    const osScope = establishmentId
      ? 'AND COALESCE(o.establishment_id, u.establishment_id) = $2'
      : '';
    const osParams = establishmentId ? [companyId, establishmentId] : [companyId];

    // O progresso considera todas as atribuições, independentemente da data.
    const teamsResult = await pool.query(
      `SELECT t.id, t.name, t.role, t.sort,
              COALESCE(ag.realizadas, 0) + COALESCE(os.realizadas, 0) AS realizadas,
              COALESCE(ag.meta, 0) + COALESCE(os.meta, 0) AS meta,
              COALESCE(ag.em_execucao, 0) + COALESCE(os.em_execucao, 0) AS em_execucao,
              COALESCE(ag.atrasados, 0) + COALESCE(os.atrasados, 0) AS atrasados
       FROM teams t
       JOIN establishments e ON e.id = t.establishment_id
       LEFT JOIN (
         SELECT ag.team_id,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS realizadas,
                COUNT(*) FILTER (WHERE status NOT IN ('pending_weather', 'pending_capacity', 'cancelled'))::int AS meta,
                COUNT(*) FILTER (WHERE status IN ('in_progress', 'partially_completed'))::int AS em_execucao,
                COUNT(*) FILTER (WHERE status NOT IN ('completed', 'cancelled', 'pending_weather', 'pending_capacity')
                  AND scheduled_for < (current_timestamp AT TIME ZONE 'America/Sao_Paulo')::date)::int AS atrasados
         FROM agenda_services ag
         JOIN equipment eq ON eq.id=ag.equipment_id
         JOIN units u ON u.id=eq.unit_id
         JOIN clients c ON c.id=u.client_id
         WHERE c.company_id=$1 ${establishmentId ? 'AND COALESCE(eq.establishment_id,u.establishment_id)=$2' : ''}
         GROUP BY ag.team_id
       ) ag ON ag.team_id = t.id
       LEFT JOIN (
         SELECT o.team_id,
                COUNT(*) FILTER (WHERE o.status = 'completed')::int AS realizadas,
                COUNT(*)::int AS meta,
                COUNT(*) FILTER (WHERE o.status = 'in_progress')::int AS em_execucao,
                COUNT(*) FILTER (WHERE o.status <> 'completed'
                  AND o.scheduled_for < (current_timestamp AT TIME ZONE 'America/Sao_Paulo')::date)::int AS atrasados
         FROM service_orders o
         JOIN teams order_team ON order_team.id = o.team_id
         LEFT JOIN units u ON u.id=o.unit_id
         WHERE order_team.company_id = $1 ${osScope}
           AND o.status <> 'cancelled'
         GROUP BY o.team_id
       ) os ON os.team_id = t.id
       WHERE t.company_id = $1 AND t.active = true
         AND t.sort BETWEEN 1 AND 4
         AND t.name !~* '(^|[^0-9])equipe\\s*5($|[^0-9])'${teamScope}
       ORDER BY t.sort, t.name`,
      teamParams,
    );

    // Situação das O.S. (ordens corretivas/faturamento) sem contar canceladas.
    const osResult = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE o.status IN ('planned', 'scheduled')
                            AND (o.scheduled_for IS NULL OR o.scheduled_for >= current_date))::int AS pendentes,
         COUNT(*) FILTER (WHERE o.status IN ('planned', 'scheduled')
                            AND o.scheduled_for < current_date)::int AS atrasadas,
         COUNT(*) FILTER (WHERE o.status = 'in_progress')::int AS em_andamento,
         COUNT(*) FILTER (WHERE o.status = 'completed'
                            AND (o.completed_at IS NULL OR o.completed_at >= ${bounds.start}))::int AS concluidas
       FROM service_orders o
       LEFT JOIN units u ON u.id = o.unit_id
       LEFT JOIN clients c ON c.id = u.client_id
       LEFT JOIN establishments oe ON oe.id = o.establishment_id
       WHERE (c.company_id = $1 OR oe.company_id = $1)
         ${osScope}
         AND o.status <> 'cancelled'`,
      osParams,
    );

    const repeatedCalls = technicalAdmin(user) ? await pool.query(
      `SELECT eq.id AS "equipmentId", eq.tag, eq.location, e.code AS "establishmentCode",
              COUNT(*)::int AS "callCount", MAX(o.request_date) AS "lastCallDate"
       FROM service_orders o
       JOIN equipment eq ON eq.id = o.equipment_id
       JOIN units u ON u.id = eq.unit_id
       JOIN clients c ON c.id = u.client_id
       LEFT JOIN establishments e ON e.id = COALESCE(eq.establishment_id, u.establishment_id)
       WHERE c.company_id = $1
         AND ($2::bigint IS NULL OR COALESCE(eq.establishment_id, u.establishment_id) = $2)
         AND o.status <> 'cancelled'
         AND o.request_date BETWEEN current_date - 89 AND current_date
       GROUP BY eq.id, eq.tag, eq.location, e.code
       HAVING COUNT(*) >= 3
       ORDER BY COUNT(*) DESC, MAX(o.request_date) DESC, eq.tag`,
      [companyId, establishmentId],
    ) : { rows: [] };

    const teams = teamsResult.rows.map((team) => {
      const meta = team.meta || 0;
      const realizadas = team.realizadas || 0;
      return {
        id: team.id,
        name: team.name,
        role: team.role,
        realizadas,
        meta,
        emExecucao: team.em_execucao || 0,
        atrasados: team.atrasados || 0,
        percent: meta ? Math.round((realizadas / meta) * 100) : 0,
      };
    });

    const os = osResult.rows[0] || {};
    return json(response, 200, {
      period,
      updatedAt: new Date().toISOString(),
      teams,
      totals: teams.reduce((total, team) => ({
        atribuidos: total.atribuidos + team.meta,
        concluidos: total.concluidos + team.realizadas,
        emExecucao: total.emExecucao + team.emExecucao,
        atrasados: total.atrasados + team.atrasados,
      }), { atribuidos: 0, concluidos: 0, emExecucao: 0, atrasados: 0 }),
      repeatedCalls: repeatedCalls.rows,
      os: {
        pendentes: os.pendentes ?? 0,
        atrasadas: os.atrasadas ?? 0,
        emAndamento: os.em_andamento ?? 0,
        concluidas: os.concluidas ?? 0,
      },
    }, request);
  } catch (error) {
    console.error('DASHBOARD SUMMARY ERROR:', error.message, error.detail || '');
    return json(response, 500, { error: 'internal_error' }, request);
  }
}

module.exports = { handleDashboardSummary };
