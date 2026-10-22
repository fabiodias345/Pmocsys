const { pool } = require('./db');

async function completeRobotExecution(session, db = pool, sync) {
  const pending = (await db.query(
    `SELECT * FROM app_pending_executions
     WHERE company_id=$1 AND source_id=$2 AND equipment_id=$3 AND team_id=$4 AND technician_id=$5
       AND details->>'robotEvidenceSessionCode'=$6`,
    [session.company_id, session.source_id, session.equipment_id, session.team_id, session.technician_id, session.session_code],
  )).rows[0];
  if (!pending) return { status: 'not_pending' };
  // Reuse APK validation, ledger and transaction instead of changing only the order status.
  const synchronize = sync || require('./app-routes').syncServices;
  let result;
  let status;
  await synchronize({ headers: {} }, {
    writeHead(code) { status = code; },
    end(body) { result = JSON.parse(body); },
  }, { technicianId: session.technician_id }, {
    records: [{ ...pending.details, orderId: Number(pending.source_id), orderSource: pending.source_type,
      equipmentId: Number(pending.equipment_id), serviceType: 'duct',
      clientExecutionId: session.client_execution_id || `robot-session-${session.id}` }],
  });
  if (status !== 200 || result?.synced !== 1) throw Error('robot_execution_completion_failed');
  return { status: 'completed' };
}

module.exports = { completeRobotExecution };
