const { google } = require('googleapis');
const { pool } = require('./db');

const ACTIVE_AGENDA = "'planned','released','scheduled','in_progress','partially_completed','pending_weather','pending_capacity'";
const ACTIVE_ORDERS = "'planned','scheduled','in_progress','partially_completed'";
const ACTIVE_ROOMS = "'scheduled','sent','in_progress','incomplete'";

async function currentTechnician(user) {
  if (!user?.technicianId || !user?.teamId || !user?.companyId) return false;
  const result = await pool.query(`SELECT 1 FROM technicians t
    JOIN team_compositions tc ON tc.technician_id=t.id
    JOIN teams tm ON tm.id=tc.team_id
    WHERE t.id=$1 AND tc.team_id=$2 AND t.company_id=$3 AND tm.company_id=$3
      AND t.active=true AND tm.active=true`,
  [user.technicianId, user.teamId, user.companyId]);
  return result.rowCount > 0;
}

async function registerInstallation(user, body) {
  if (!(await currentTechnician(user))) return { status: 403, body: { error: 'forbidden' } };
  const fid = String(body?.fid || '').trim();
  if (fid.length < 10 || fid.length > 2048 || /\s/.test(fid)) return { status: 400, body: { error: 'invalid_installation_id' } };
  await pool.query(`INSERT INTO app_push_installations(fid,company_id,technician_id,team_id)
    VALUES($1,$2,$3,$4) ON CONFLICT(fid) DO UPDATE SET company_id=EXCLUDED.company_id,
      technician_id=EXCLUDED.technician_id,team_id=EXCLUDED.team_id,active=true,updated_at=now()`,
  [fid, user.companyId, user.technicianId, user.teamId]);
  return { status: 200, body: { registered: true } };
}

async function removeInstallation(user, body) {
  const fid = String(body?.fid || '').trim();
  if (!fid) return { status: 400, body: { error: 'invalid_installation_id' } };
  await pool.query(`UPDATE app_push_installations SET active=false,updated_at=now()
    WHERE fid=$1 AND technician_id=$2 AND company_id=$3`, [fid, user.technicianId, user.companyId]);
  return { status: 200, body: { registered: false } };
}

async function batchTasks(batchId, teamId) {
  const [agenda, orders, rooms] = await Promise.all([
    pool.query(`SELECT 'agenda' AS type, ag.id, to_char(ag.scheduled_for,'YYYY-MM-DD') AS date,
      ag.service_type AS service, eq.tag AS title, eq.location, eq.sector
      FROM app_task_assignment_events ev JOIN agenda_services ag ON ag.id=ev.source_id
      JOIN equipment eq ON eq.id=ag.equipment_id
      WHERE ev.batch_id=$1 AND ev.team_id=$2 AND ev.source_type='agenda'
        AND ag.team_id=$2 AND ag.status IN (${ACTIVE_AGENDA})`, [batchId, teamId]),
    pool.query(`SELECT 'service_order' AS type, o.id,
      to_char(COALESCE(o.scheduled_for,o.request_date),'YYYY-MM-DD') AS date,
      o.service_type AS service, COALESCE(eq.tag,'OS ' || o.id::text) AS title,
      eq.location, eq.sector
      FROM app_task_assignment_events ev JOIN service_orders o ON o.id=ev.source_id
      LEFT JOIN equipment eq ON eq.id=o.equipment_id
      WHERE ev.batch_id=$1 AND ev.team_id=$2 AND ev.source_type='service_order'
        AND o.team_id=$2 AND o.status IN (${ACTIVE_ORDERS})`, [batchId, teamId]),
    pool.query(`SELECT 'room_evaluation' AS type, t.id,
      to_char(t.scheduled_for,'YYYY-MM-DD') AS date,
      t.evaluation_type AS service, r.name AS title, r.code AS location, r.sector
      FROM app_task_assignment_events ev JOIN room_evaluation_tasks t ON t.id=ev.source_id
      JOIN room_evaluation_rooms r ON r.id=t.room_id
      WHERE ev.batch_id=$1 AND ev.team_id=$2 AND ev.source_type='room_evaluation'
        AND t.team_id=$2 AND t.status IN (${ACTIVE_ROOMS})`, [batchId, teamId]),
  ]);
  const tasks = [...new Map([...agenda.rows, ...orders.rows, ...rooms.rows]
    .map((task) => [`${task.type}:${task.id}`, task])).values()];
  tasks.sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.title).localeCompare(String(b.title)));
  return tasks;
}

async function getNotification(user, batchId) {
  if (!(await currentTechnician(user))) return { status: 403, body: { error: 'forbidden' } };
  const batch = (await pool.query(`SELECT id,team_id,created_at FROM app_task_notification_batches
    WHERE id=$1 AND team_id=$2 AND company_id=$3`, [batchId, user.teamId, user.companyId])).rows[0];
  if (!batch) return { status: 404, body: { error: 'notification_not_found' } };
  return { status: 200, body: { id: batch.id, createdAt: batch.created_at, tasks: await batchTasks(batch.id, batch.team_id) } };
}

function firebaseCredentials() {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_JSON_B64;
  if (!encoded) return null;
  const credentials = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'));
  if (!credentials.project_id || !credentials.client_email || !credentials.private_key) throw new Error('firebase_credentials_invalid');
  return credentials;
}

async function formBatches() {
  const teams = (await pool.query(`SELECT team_id FROM app_task_assignment_events
    WHERE batch_id IS NULL GROUP BY team_id
    HAVING max(created_at) <= now() - interval '45 seconds'`)).rows;
  for (const team of teams) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [team.team_id]);
      const events = (await client.query(`SELECT id,company_id FROM app_task_assignment_events
        WHERE batch_id IS NULL AND team_id=$1 FOR UPDATE`, [team.team_id])).rows;
      if (events.length) {
        const batch = (await client.query(`INSERT INTO app_task_notification_batches(company_id,team_id,task_count)
          VALUES($1,$2,$3) RETURNING id`, [events[0].company_id, team.team_id, events.length])).rows[0];
        await client.query(`UPDATE app_task_assignment_events SET batch_id=$1 WHERE id=ANY($2::bigint[])`,
          [batch.id, events.map((event) => event.id)]);
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

async function sendFirebase(credentials, fid, batchId, taskCount) {
  const auth = new google.auth.GoogleAuth({ credentials, scopes: ['https://www.googleapis.com/auth/firebase.messaging'] });
  const accessToken = await (await auth.getClient()).getAccessToken();
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(credentials.project_id)}/messages:send`, {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: { authorization: `Bearer ${accessToken.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ message: {
      token: fid,
      notification: { title: 'Novas tarefas no PMOC', body: `${taskCount} ${taskCount === 1 ? 'tarefa atribuída' : 'tarefas atribuídas'} à sua equipe` },
      data: { type: 'task_batch', batchId: String(batchId) },
      android: { priority: 'high' },
    } }),
  });
  if (!response.ok) {
    const detail = await response.text();
    const error = new Error(`firebase_http_${response.status}: ${detail.slice(0, 500)}`);
    error.invalid = response.status === 404 || (response.status === 400 && /UNREGISTERED|INVALID_ARGUMENT/i.test(detail));
    throw error;
  }
}

async function deliverBatch(batch, credentials) {
  const tasks = await batchTasks(batch.id, batch.team_id);
  if (!tasks.length) {
    await pool.query(`UPDATE app_task_notification_batches SET status='sent',task_count=0,sent_at=now(),last_error=NULL WHERE id=$1`, [batch.id]);
    return;
  }
  const installations = (await pool.query(`SELECT i.fid FROM app_push_installations i
    JOIN team_compositions tc ON tc.technician_id=i.technician_id AND tc.team_id=i.team_id
    JOIN technicians t ON t.id=i.technician_id AND t.active=true
    WHERE i.team_id=$1 AND i.company_id=$2 AND i.active=true`, [batch.team_id, batch.company_id])).rows;
  if (!installations.length) {
    await pool.query(`UPDATE app_task_notification_batches SET status='waiting_device',
      next_attempt_at=now()+interval '5 minutes',last_error='no_registered_device' WHERE id=$1`, [batch.id]);
    return;
  }
  for (const installation of installations) {
    await pool.query(`INSERT INTO app_task_notification_deliveries(batch_id,fid) VALUES($1,$2) ON CONFLICT DO NOTHING`, [batch.id, installation.fid]);
    const delivery = (await pool.query(`SELECT status FROM app_task_notification_deliveries WHERE batch_id=$1 AND fid=$2`, [batch.id, installation.fid])).rows[0];
    if (delivery.status === 'sent' || delivery.status === 'invalid') continue;
    try {
      await sendFirebase(credentials, installation.fid, batch.id, tasks.length);
      await pool.query(`UPDATE app_task_notification_deliveries SET status='sent',attempts=attempts+1,
        sent_at=now(),last_error=NULL WHERE batch_id=$1 AND fid=$2`, [batch.id, installation.fid]);
    } catch (error) {
      await pool.query(`UPDATE app_task_notification_deliveries SET status=$3,attempts=attempts+1,
        last_error=$4 WHERE batch_id=$1 AND fid=$2`,
      [batch.id, installation.fid, error.invalid ? 'invalid' : 'failed', error.message.slice(0, 500)]);
      if (error.invalid) await pool.query(`UPDATE app_push_installations SET active=false WHERE fid=$1`, [installation.fid]);
    }
  }
  const failed = (await pool.query(`SELECT count(*)::int AS count FROM app_task_notification_deliveries
    WHERE batch_id=$1 AND status='failed'`, [batch.id])).rows[0].count;
  await pool.query(`UPDATE app_task_notification_batches SET status=$2,task_count=$3,
    attempts=attempts+1,next_attempt_at=now()+make_interval(secs => LEAST(3600,60*power(2,LEAST(attempts,6))::int)),
    sent_at=CASE WHEN $2='sent' THEN now() ELSE NULL END,
    last_error=CASE WHEN $2='sent' THEN NULL ELSE 'delivery_failed' END WHERE id=$1`,
  [batch.id, failed ? 'failed' : 'sent', tasks.length]);
}

let dispatching = false;
async function dispatchTaskPush() {
  if (dispatching) return;
  dispatching = true;
  try {
    const credentials = firebaseCredentials();
    if (!credentials) return;
    await formBatches();
    for (let i = 0; i < 20; i += 1) {
      const batch = (await pool.query(`UPDATE app_task_notification_batches SET status='sending',
        next_attempt_at=now()+interval '5 minutes'
        WHERE id=(SELECT id FROM app_task_notification_batches
          WHERE status IN ('pending','sending','waiting_device','failed') AND next_attempt_at<=now()
          ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING *`)).rows[0];
      if (!batch) break;
      await deliverBatch(batch, credentials);
    }
  } finally {
    dispatching = false;
  }
}

module.exports = { registerInstallation, removeInstallation, getNotification, dispatchTaskPush };
