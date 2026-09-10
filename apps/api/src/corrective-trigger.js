// Gatilho de prioridade corretiva (regra do negócio): a equipe de papel
// 'corrective' (Equipe 3) é prioridade de manutenção corretiva. Quando entra
// uma O.S. corretiva num estabelecimento, ela é atribuída à equipe e as
// higienizações preventivas abertas dela são CANCELADAS NA HORA (as máquinas
// voltam à fila de candidatos e a próxima geração as redistribui com as regras
// do mês) — sem esperar o admin regenerar a agenda. Quando a última corretiva
// fecha, o caminho inverso acontece naturalmente: a equipe volta a ser
// elegível na próxima geração (correctiveBusy deixa de conter o estabelecimento).
const { pool } = require('./db');

// Chamado quando uma O.S. corretiva é criada (ou reaberta) num estabelecimento.
// 1. Atribui a O.S. à equipe corrective do estabelecimento (team_name como
//    fallback legível).
// 2. Remove as higienizações preventivas abertas dessa equipe (somente status
//    aberto — concluídas/pagas não se mexem, é histórico de faturamento).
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
    await client.query(`UPDATE service_orders SET team_id = $2, team_name = COALESCE(NULLIF(team_name, ''), $3) WHERE id = $1`, [serviceOrderId, team.id, team.name]);
    // 2. Higienizações preventivas abertas da equipe corrective do estabelecimento.
    const open = (await client.query(`SELECT ag.id, to_char(ag.scheduled_for, 'YYYY-MM-DD') AS day FROM agenda_services ag
      JOIN teams t ON t.id = ag.team_id
      WHERE t.company_id = $1 AND t.establishment_id = $2 AND t.role = 'corrective'
        AND ag.service_type = 'hygienization' AND ag.status IN ('planned', 'released', 'scheduled', 'partially_completed', 'pending_capacity')
      ORDER BY ag.scheduled_for`, [companyId, establishmentId])).rows;
    // Cancela (remove) as ordens preventivas abertas da equipe: as máquinas
    // voltam à fila de candidatos da reserva mensal e a próxima geração as
    // redistribui com as regras do mês (Equipe 3 primeiro, backup das equipes
    // 1–2 nos últimos dias úteis, sem duplicar e sem órfãs).
    let rolled = 0;
    for (const row of open) {
      await client.query(`DELETE FROM agenda_services WHERE id = $1 AND status IN ('planned', 'released', 'scheduled', 'partially_completed', 'pending_capacity')`, [row.id]);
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
