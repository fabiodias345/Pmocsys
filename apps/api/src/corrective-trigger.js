// Gatilho de prioridade corretiva (regra do negócio): a equipe de papel
// 'corrective' (Equipe 4) é prioridade de manutenção corretiva. Quando entra
// uma O.S. corretiva num estabelecimento, ela é atribuída à equipe e as
// higienizações preventivas abertas dela são CANCELADAS NA HORA (rolando as
// máquinas para o próximo dia útil, onde outra equipe pode absorver na próxima
// geração) — sem esperar o admin regenerar a agenda. Quando a última corretiva
// fecha, o caminho inverso acontece naturalmente: a equipe volta a ser
// elegível na próxima geração (correctiveBusy deixa de conter o estabelecimento).
const { pool } = require('./db');
const { nextWorkingDayKey } = require('./planner');
const { addDays, isWorkingDay } = require('../../../packages/shared/src/domain');
const { nationalHolidaySet } = require('../../../packages/shared/src/holidays');

// Dias bloqueados (feriados + bloqueios da empresa) a partir de uma data, para
// a rolagem usar o próximo dia realmente útil.
async function blockedKeysFrom(companyId, fromDate) {
  const year = Number(fromDate.slice(0, 4));
  const keys = nationalHolidaySet([year, year + 1]);
  const result = await pool.query(`SELECT to_char(date, 'YYYY-MM-DD') AS d FROM non_working_days WHERE company_id = $1`, [companyId]);
  for (const row of result.rows) keys.add(row.d);
  return keys;
}

async function nextWorkingDay(companyId, fromDate) {
  const keys = await blockedKeysFrom(companyId, fromDate);
  let day = fromDate;
  while (!isWorkingDay(day) || keys.has(day)) day = addDays(day, 1);
  return day;
}

// Chamado quando uma O.S. corretiva é criada (ou reaberta) num estabelecimento.
// 1. Atribui a O.S. à equipe corrective do estabelecimento (team_name como
//    fallback legível).
// 2. Cancela as higienizações preventivas abertas dessa equipe — do dia da O.S.
//    em diante (passado/concluído não se mexe) — rolando a MÁQUINA para o
//    próximo dia útil: ela volta a ser elegível na próxima geração (Equipe 3
//    absorve quando couber). Idempotente: só rola quem ainda está no dia de
//    origem com a equipe corrective.
async function onCorrectiveOrderCreated({ companyId, serviceOrderId, establishmentId }) {
  if (!establishmentId) return { assigned: false, rolledOrders: 0 };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const team = (await client.query(`SELECT id, name FROM teams WHERE company_id = $1 AND establishment_id = $2 AND role = 'corrective' AND active = true ORDER BY sort, id LIMIT 1`, [companyId, establishmentId])).rows[0];
    if (!team) {
      await client.query('ROLLBACK');
      return { assigned: false, rolledOrders: 0 };
    }
    // 1. Atribui a O.S. à equipe (se ainda não tem equipe executante).
    await client.query(`UPDATE service_orders SET team_name = COALESCE(NULLIF(team_name, ''), $2) WHERE id = $1`, [serviceOrderId, team.name]);
    // 2. Higienizações preventivas abertas da equipe corrective do estabelecimento.
    const open = (await client.query(`SELECT ag.id, to_char(ag.scheduled_for, 'YYYY-MM-DD') AS day FROM agenda_services ag
      JOIN teams t ON t.id = ag.team_id
      WHERE t.company_id = $1 AND t.establishment_id = $2 AND t.role = 'corrective'
        AND ag.service_type = 'hygienization' AND ag.status IN ('planned', 'scheduled', 'in_progress')
      ORDER BY ag.scheduled_for`, [companyId, establishmentId])).rows;
    // Rolagem: máquina volta para o próximo dia útil SEM equipe (fila de
    // reserva) — a próxima geração distribui de novo com as regras do mês
    // (Equipe 3 primeiro, backup nos últimos dias, sem duplicar).
    let rolled = 0;
    for (const row of open) {
      const nextDay = await nextWorkingDay(companyId, row.day);
      await client.query(`UPDATE agenda_services SET team_id = NULL, scheduled_for = $2, status = 'planned' WHERE id = $1`, [row.id, nextDay]);
      rolled++;
    }
    await client.query('COMMIT');
    return { assigned: true, teamId: team.id, rolledOrders: rolled };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Chamado quando uma O.S. corretiva é concluída ou cancelada. Se o
// estabelecimento ficou sem nenhuma corretiva aberta, a equipe corrective volta
// a ser elegível para higienização na PRÓXIMA geração — nada a fazer aqui além
// de devolver a contagem (o motor já respeita via correctiveBusy). Mantido como
// ponto de extensão explícito da regra.
async function onCorrectiveOrderClosed({ companyId, establishmentId }) {
  if (!establishmentId) return { correctiveBusy: null };
  const result = await pool.query(`SELECT COUNT(*)::int AS open FROM service_orders o
    WHERE COALESCE(o.establishment_id, (SELECT u.establishment_id FROM units u WHERE u.id = o.unit_id)) = $1
      AND o.status IN ('planned', 'scheduled', 'in_progress')`, [establishmentId]);
  return { establishmentId, openCorrectiveOrders: result.rows[0].open, correctiveBusy: result.rows[0].open > 0 };
}

module.exports = { onCorrectiveOrderCreated, onCorrectiveOrderClosed };
