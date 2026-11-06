// API do aplicativo técnico (PWA offline-first): fornece a rota do dia,
// recebe registros sincronizados e valida o cadastro do técnico.
// Autenticação: JWT com technician_id e team_id (login do APK via /app/login).
const { pool } = require('./db');
const { signToken, verifyToken } = require('./security');
const { SERVICE_DURATION_MINUTES, isWorkingDay, addDays } = require('../../../packages/shared/src/domain');
const { nationalHolidaySet } = require('../../../packages/shared/src/holidays');
const crypto = require('node:crypto');
const { createSession, getSession, ROBOT_EVIDENCE_STATUS, requiredEvidenceReason, robotWasUsed, robotEvidenceValidationReason } = require('./robot-evidence');
const { routeUnassignedOperationalOrders } = require('./service-order-routing');
const { closeCampaignIfReady } = require('./room-evaluations');
const taskPush = require('./task-push');
const { handleAppTeamReport } = require('./reports');

// Aceita qualquer origem localhost (flutter run -d chrome usa porta aleatória).
function corsOrigin(request) {
  const origin = request?.headers?.origin || '';
  const allowed = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173', ...(process.env.WEB_BASE_URL ? [process.env.WEB_BASE_URL] : [])];
  return allowed.includes(origin) ? origin : '';
}

function json(response, status, body, request) {
  response.writeHead(status, {
    'content-type': 'application/json',
    ...(corsOrigin(request) ? { 'access-control-allow-origin': corsOrigin(request), vary: 'Origin' } : {}),
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  });
  response.end(JSON.stringify(body));
}

function appUser(request) {
  const header = request.headers.authorization || '';
  return verifyToken(header.startsWith('Bearer ') ? header.slice(7) : null);
}

function sha256(data) {
  // Aceita string (hash do texto) ou Buffer (hash dos bytes da foto).
  return crypto.createHash('sha256').update(data).digest('hex');
}

function executionTeamSnapshotPayload(snapshot) {
  return JSON.stringify([snapshot.teamId, snapshot.technicianId, snapshot.technicianName, sha256(snapshot.technicianPhoto || ''), snapshot.assistantId, snapshot.assistantName, sha256(snapshot.assistantPhoto || ''), snapshot.capturedAt]);
}

function validateExecutionTeamSnapshot(snapshot, tech) {
  if (!snapshot) return null; // Registros enviados por versões antigas do APK.
  if (String(snapshot.teamId) !== String(tech.team_id) || String(snapshot.technicianId) !== String(tech.id)) return false;
  const expected = crypto.createHmac('sha256', process.env.API_JWT_SECRET).update(executionTeamSnapshotPayload(snapshot)).digest('base64url');
  const actual = String(snapshot.signature || '');
  if (actual.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(actual), Buffer.from(expected))) return false;
  return snapshot;
}

function airQualityLabUrl(token) {
  const baseUrl = process.env.PMOC_WEB_PUBLIC_URL || process.env.WEB_BASE_URL || 'http://localhost:4173';
  return `${baseUrl.replace(/\/$/, '')}/qualidade-ar-laboratorio.html?token=${encodeURIComponent(token)}`;
}

async function operationalDate(companyId, date) {
  const year = Number(date.slice(0, 4));
  const excluded = nationalHolidaySet([year, year + 1]);
  const result = await pool.query('SELECT to_char(date, \'YYYY-MM-DD\') AS date FROM non_working_days WHERE company_id = $1', [companyId]);
  result.rows.forEach((row) => excluded.add(row.date));
  let current = date;
  while (!isWorkingDay(current) || excluded.has(current)) current = addDays(current, 1);
  return current;
}

// GET /app/route?date=YYYY-MM-DD
// Retorna a rota do dia da equipe do técnico: ordens da agenda + checklists
// + dados das máquinas + versão dos checklists (para o app saber se precisa
// baixar a versão nova).
async function getRoute(request, response, user, date, { allOpen = false, serviceType = null } = {}) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return json(response, 400, { error: 'invalid_date' }, request);
  }

  // 1. Busca o técnico e a equipe dele
  const tech = (await pool.query(
    `SELECT t.id, t.full_name, t.company_id, t.photo_data AS technician_photo_data, t.photo_mime_type AS technician_photo_mime_type,
            tc.team_id, tm.name AS team_name, tm.role AS team_role, tm.establishment_id,
            tc.assistant_id, a.full_name AS assistant_name, a.photo_data AS assistant_photo_data, a.photo_mime_type AS assistant_photo_mime_type,
            e.code AS establishment_code
     FROM technicians t
     JOIN team_compositions tc ON tc.technician_id = t.id
     JOIN teams tm ON tm.id = tc.team_id
     JOIN establishments e ON e.id = tm.establishment_id
     LEFT JOIN assistants a ON a.id = tc.assistant_id
     WHERE t.id = $1 AND t.active = true AND tc.team_id = $2 AND tm.active = true`,
    [user.technicianId, user.teamId],
  )).rows[0];

  if (!tech) {
    return json(response, 404, { error: 'technician_not_found' }, request);
  }
  const routeDate = await operationalDate(tech.company_id, date);
  if (!allOpen && tech.team_role !== 'qai_temporary') await routeUnassignedOperationalOrders(tech.company_id, routeDate);

  // 2. Ordens da agenda e corretivas atribuídas à equipe
  let orders = tech.team_role === 'qai_temporary' ? [] : (await pool.query(
    `SELECT ag.id, ag.equipment_id AS "equipmentId", ag.service_type AS "serviceType",
            ag.status, ag.preventive_cycle_id AS "preventiveCycleId", ag.preventive_stage AS "preventiveStage",
            CASE WHEN ag.preventive_cycle_id IS NULL OR pc.condenser_due = false
              OR (ag.preventive_stage = 'evaporator' AND pc.condenser_completed_at IS NOT NULL)
              OR (ag.preventive_stage = 'condenser' AND pc.evaporator_completed_at IS NOT NULL)
              THEN true ELSE false END AS "preventiveFinal",
            ag.weather_reason AS "weatherReason", to_char(ag.scheduled_for, 'YYYY-MM-DD') AS "scheduledFor",
            eq.tag AS fuel, eq.location, eq.sector, eq.criticality,
            eq.qr_code AS "qrCode",
            NULL::text AS "serviceDescription",
            COALESCE(eq.establishment_id, u.establishment_id) AS "establishmentId",
            NULL::text AS "checklistType"
     FROM agenda_services ag
     JOIN equipment eq ON eq.id = ag.equipment_id
     JOIN units u ON u.id = eq.unit_id
     LEFT JOIN preventive_cycles pc ON pc.id = ag.preventive_cycle_id
     WHERE ag.team_id = $1 AND ($3::boolean OR ag.scheduled_for = $2)
       AND ag.status IN ('planned', 'released', 'scheduled', 'in_progress', 'partially_completed')
     UNION ALL
     SELECT o.id, o.equipment_id AS "equipmentId", o.service_type AS "serviceType",
            o.status, NULL::bigint AS "preventiveCycleId", NULL::text AS "preventiveStage", NULL::boolean AS "preventiveFinal", NULL::text AS "weatherReason",
            to_char(COALESCE(o.scheduled_for, o.request_date), 'YYYY-MM-DD') AS "scheduledFor",
            eq.tag AS fuel, COALESCE(eq.location, o.execution_location) AS location, COALESCE(eq.sector, o.requesting_org) AS sector, eq.criticality,
            eq.qr_code AS "qrCode",
            o.service_description AS "serviceDescription",
            COALESCE(eq.establishment_id, u.establishment_id, o.establishment_id) AS "establishmentId",
            COALESCE(o.checklist_type, o.service_type) AS "checklistType"
     FROM service_orders o
     LEFT JOIN equipment eq ON eq.id = o.equipment_id
     LEFT JOIN units u ON u.id = eq.unit_id
       WHERE o.team_id = $1 AND o.service_type IN ('corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement')
       AND ($3::boolean OR COALESCE(o.scheduled_for, o.request_date) <= $2)
       AND o.status IN ('planned', 'scheduled', 'in_progress', 'partially_completed')
     ORDER BY 8, 6`,
    [tech.team_id, routeDate, allOpen],
  )).rows;

  // 3. Checklists ativos para os tipos de serviço encontrados no dia
  let roomEvaluations = (await pool.query(
    `SELECT t.id, t.room_id AS "roomId", t.evaluation_type AS "evaluationType", t.status,
            to_char(t.scheduled_for, 'YYYY-MM-DD') AS "scheduledFor",
            r.code AS "roomCode", r.name AS "roomName", r.qr_code AS "roomQrCode", r.sector, r.classification,
            c.id AS "campaignId"
     FROM room_evaluation_tasks t
     JOIN room_evaluation_rooms r ON r.id = t.room_id
     JOIN room_evaluation_campaigns c ON c.id = t.campaign_id
     WHERE t.team_id = $1 AND ($3::boolean OR t.scheduled_for <= $2)
       AND t.status IN ('scheduled', 'sent', 'in_progress', 'incomplete')
     ORDER BY r.sector, r.name`,
    [tech.team_id, routeDate, allOpen],
  )).rows;
  const taskCounts = {};
  const addCount = (type) => { taskCounts[type] = (taskCounts[type] || 0) + 1; };
  orders.forEach((order) => addCount(order.checklistType || order.serviceType));
  roomEvaluations.forEach((task) => addCount(task.evaluationType));
  if (allOpen && serviceType) {
    orders = orders.filter((order) => {
      if (serviceType === 'preventive') return ['hygienization', 'condenser_cleaning'].includes(order.serviceType);
      if (serviceType === 'pressure') return order.serviceType === 'pressure' || order.checklistType === 'pressure';
      if (serviceType === 'corrective') return order.serviceType === 'corrective' && order.checklistType !== 'pressure';
      return order.serviceType === serviceType || order.checklistType === serviceType;
    });
    roomEvaluations = roomEvaluations.filter((task) => task.evaluationType === serviceType);
  }
  const serviceTypes = [...new Set(orders.map((o) => o.serviceType))];
  roomEvaluations.forEach((item) => { if (!serviceTypes.includes(item.evaluationType)) serviceTypes.push(item.evaluationType); });
  const checklistTypes = [...new Set([
    ...serviceTypes,
    ...orders.map((order) => order.checklistType).filter(Boolean),
  ])];
  if (serviceTypes.includes('air_curtain') && !checklistTypes.includes('exhaust')) {
    checklistTypes.push('exhaust');
  }
  if (serviceTypes.some((type) => ['exhaust', 'air_curtain'].includes(type)) && !checklistTypes.includes('corrective')) {
    checklistTypes.push('corrective');
  }
  const checklists = [];
  for (const st of checklistTypes) {
    const def = (await pool.query(
      `SELECT d.id, d.service_type, d.equipment_type, d.version,
              json_agg(json_build_object(
                'id', f.id, 'field_order', f.field_order, 'label', f.label,
                'field_type', f.field_type, 'required', f.required,
                'min_value', f.min_value, 'max_value', f.max_value,
                'unit', f.unit, 'help_text', f.help_text
              ) ORDER BY f.field_order) AS fields
       FROM service_checklist_defs d
       JOIN service_checklist_fields f ON f.checklist_id = d.id
       WHERE d.company_id = $1 AND d.service_type = $2 AND d.active = true
       GROUP BY d.id`,
      [tech.company_id, st],
    )).rows[0];
    if (def) checklists.push(def);
  }

  // 4. Dados extras das máquinas (para o app mostrar ficha)
  const equipmentIds = orders.map((o) => o.equipmentId).filter(Boolean);
  const equipmentDetails = equipmentIds.length
    ? (await pool.query(
        `SELECT eq.id, eq.tag AS fuel, eq.model, eq.sector, eq.location,
                eq.criticality, eq.qr_code AS "qrCode",
                eq.establishment_id AS "establishmentId"
         FROM equipment eq WHERE eq.id = ANY($1)`,
        [equipmentIds],
      )).rows
    : [];

  // 5. Histórico recente das máquinas (últimas 5 conclusões)
  const recentHistory = equipmentIds.length
    ? (await pool.query(
        `SELECT DISTINCT ON (ag.equipment_id, ag.service_type)
                ag.equipment_id AS "equipmentId", ag.service_type AS "serviceType",
                ag.completed_at AS "completedAt", t.name AS "teamName"
         FROM agenda_services ag
         JOIN teams t ON t.id = ag.team_id
         WHERE ag.equipment_id = ANY($1) AND ag.status = 'completed'
         ORDER BY ag.equipment_id, ag.service_type, ag.completed_at DESC
         LIMIT 20`,
        [equipmentIds],
      )).rows
    : [];

  const executionTeamSnapshot = {
    teamId: String(tech.team_id), technicianId: String(tech.id), technicianName: tech.full_name,
    technicianPhoto: tech.technician_photo_data ? `data:${tech.technician_photo_mime_type || 'image/jpeg'};base64,${tech.technician_photo_data}` : null,
    assistantId: tech.assistant_id == null ? null : String(tech.assistant_id), assistantName: tech.assistant_name || null,
    assistantPhoto: tech.assistant_photo_data ? `data:${tech.assistant_photo_mime_type || 'image/jpeg'};base64,${tech.assistant_photo_data}` : null,
    capturedAt: new Date().toISOString(),
  };
  executionTeamSnapshot.signature = crypto.createHmac('sha256', process.env.API_JWT_SECRET).update(executionTeamSnapshotPayload(executionTeamSnapshot)).digest('base64url');
  const result = {
    date: routeDate,
    team: { id: tech.team_id, name: tech.team_name, role: tech.team_role, establishmentCode: tech.establishment_code },
    technician: { id: tech.id, name: tech.full_name },
    executionTeamSnapshot,
    orders,
    checklists,
    equipment: equipmentDetails,
    recentHistory,
    roomEvaluations,
    checklistVersion: Math.max(...checklists.map((c) => c.version), 0),
  };
  if (allOpen) {
    result.taskCounts = taskCounts;
  }
  return json(response, 200, result, request);
}

async function createAirQualityLabLink(request, response, user, body) {
  const orderId = Number(body.orderId);
  const equipmentId = Number(body.equipmentId);
  const roomEvaluationId = Number(body.roomEvaluationId);
  const sampleId = String(body.sampleId || '').trim() || null;
  const sampleKey = String(body.sampleKey || '').trim() || 'legacy';
  if (Number.isInteger(roomEvaluationId) && roomEvaluationId > 0) {
    const task = (await pool.query(`SELECT t.id,t.campaign_id
      FROM room_evaluation_tasks t JOIN room_evaluation_campaigns c ON c.id=t.campaign_id
      WHERE t.id=$1 AND t.company_id=$2 AND t.team_id=$3 AND t.evaluation_type='air_quality'
        AND t.status IN ('scheduled','sent','in_progress','incomplete','completed')
        AND c.status NOT IN ('completed','cancelled')`, [roomEvaluationId, user.companyId, user.teamId])).rows[0];
    if (!task) return json(response, 404, { error: 'room_evaluation_not_found_or_not_yours' }, request);
    const existing = (await pool.query(`SELECT token,status,sample_id AS "sampleId",sample_key AS "sampleKey",created_at AS "createdAt"
      FROM air_quality_lab_links WHERE source_type='room_evaluation' AND source_id=$1 AND sample_key=$2`, [roomEvaluationId, sampleKey])).rows[0];
    if (existing) return json(response, 200, { ...existing, labUrl: airQualityLabUrl(existing.token) }, request);
    const token = crypto.randomBytes(32).toString('base64url');
    const link = (await pool.query(`INSERT INTO air_quality_lab_links
      (company_id,source_id,source_type,technician_id,team_id,sample_id,sample_key,token,room_campaign_id)
      VALUES ($1,$2,'room_evaluation',$3,$4,$5,$6,$7,$8)
      RETURNING token,status,sample_id AS "sampleId",sample_key AS "sampleKey",created_at AS "createdAt"`,
    [user.companyId, roomEvaluationId, user.technicianId, user.teamId, sampleId, sampleKey, token, task.campaign_id])).rows[0];
    return json(response, 201, { ...link, labUrl: airQualityLabUrl(link.token) }, request);
  }
  if (!Number.isInteger(orderId) || !Number.isInteger(equipmentId)) {
    return json(response, 400, { error: 'invalid_air_quality_context' }, request);
  }

  const order = (await pool.query(
    `SELECT id, equipment_id, service_type, team_id, 'agenda' AS source_type
     FROM agenda_services
     WHERE id = $1 AND team_id = $2 AND service_type = 'air_quality'
       AND status IN ('released', 'planned', 'scheduled', 'in_progress', 'partially_completed')
     UNION ALL
     SELECT id, equipment_id, service_type, team_id, 'service_order' AS source_type
     FROM service_orders
     WHERE id = $1 AND team_id = $2 AND service_type = 'air_quality'
       AND status IN ('planned', 'scheduled', 'in_progress', 'partially_completed')
     LIMIT 1`,
    [orderId, user.teamId],
  )).rows[0];
  if (!order || Number(order.equipment_id) !== equipmentId) {
    return json(response, 404, { error: 'air_quality_order_not_found' }, request);
  }

  const existing = (await pool.query(
    `SELECT token, status, sample_id AS "sampleId", sample_key AS "sampleKey", created_at AS "createdAt"
     FROM air_quality_lab_links
     WHERE source_type = $1 AND source_id = $2 AND sample_key = $3`,
    [order.source_type, order.id, sampleKey],
  )).rows[0];
  if (existing) {
    return json(response, 200, { ...existing, labUrl: airQualityLabUrl(existing.token) }, request);
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const result = await pool.query(
    `INSERT INTO air_quality_lab_links
      (company_id, source_id, source_type, equipment_id, technician_id, team_id, sample_id, sample_key, token)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING token, status, sample_id AS "sampleId", sample_key AS "sampleKey", created_at AS "createdAt"`,
    [user.companyId, order.id, order.source_type, equipmentId, user.technicianId, user.teamId, sampleId, sampleKey, token],
  );
  const link = result.rows[0];
  return json(response, 201, { ...link, labUrl: airQualityLabUrl(link.token) }, request);
}

// GET /app/equipment
// Frota visível para o técnico: apenas o estabelecimento da própria equipe.
// Administradores técnicos mantêm acesso à frota da empresa inteira.
async function getEquipment(request, response, user) {
  const params = [user.companyId];
  let scope = '';

  if (!['admin', 'admin_technical'].includes(user.role)) {
    const team = (await pool.query(
      `SELECT tm.establishment_id
       FROM technicians t
       JOIN team_compositions tc ON tc.technician_id = t.id
       JOIN teams tm ON tm.id = tc.team_id
       WHERE t.id = $1 AND t.company_id = $2 AND t.active = true`,
      [user.technicianId, user.companyId],
    )).rows[0];
    if (!team) return json(response, 403, { error: 'technician_without_team' }, request);
    params.push(team.establishment_id);
    scope = ' AND COALESCE(eq.establishment_id, u.establishment_id) = $2';
  }

  const equipment = await pool.query(
    `SELECT eq.id, eq.tag AS fuel, eq.qr_code, eq.location, eq.model,
            eq.manufacturer, eq.serial_number, eq.capacity_label,
            eq.criticality, eq.sector, u.name AS unit_name,
            est.code AS establishment_code, est.name AS establishment_name
     FROM equipment eq
     JOIN units u ON u.id = eq.unit_id
     JOIN clients c ON c.id = u.client_id
     LEFT JOIN establishments est ON est.id = COALESCE(eq.establishment_id, u.establishment_id)
     WHERE c.company_id = $1${scope}
     ORDER BY CASE WHEN eq.tag IS NULL THEN 1 ELSE 0 END, lower(eq.tag), eq.tag, eq.serial_number`,
    params,
  );
  return json(response, 200, { equipment: equipment.rows }, request);
}

// POST /app/profile-photo
// Recebe a foto de identificação do técnico (data URL base64, máx. 5 MB),
// valida e grava no cadastro com sha256 e timestamp. Mesmo formato do web.
async function updateProfilePhoto(request, response, user, body) {
  const raw = String(body.photoData || '');
  const match = raw.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return json(response, 400, { error: 'invalid_photo' }, request);

  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
    return json(response, 400, { error: 'invalid_photo' }, request);
  }

  await pool.query(
    `UPDATE technicians SET photo_data = $2, photo_mime_type = $3,
            photo_sha256 = $4, photo_captured_at = now(),
            photo_source = 'app', updated_at = now()
     WHERE id = $1`,
    [user.technicianId, match[2], match[1], sha256(buffer)],
  );

  return json(response, 200, { updated: true }, request);
}

// POST /app/sync
// Recebe registros concluídos do app (com fotos, GPS, timestamps, respostas
// do checklist). Cada registro é validado (equipe, data) e sincronizado.
async function syncServices(request, response, user, body) {
  if (!Array.isArray(body.records) || !body.records.length) {
    return json(response, 400, { error: 'records_required' }, request);
  }

  const tech = (await pool.query(
    `SELECT t.id, t.company_id, t.full_name, tc.team_id, tm.name AS team_name, tm.role AS team_role
     FROM technicians t
     JOIN team_compositions tc ON tc.technician_id = t.id
     JOIN teams tm ON tm.id = tc.team_id
     WHERE t.id = $1 AND t.active = true AND tm.active = true`,
    [user.technicianId],
  )).rows[0];

  if (!tech) {
    return json(response, 404, { error: 'technician_not_found' }, request);
  }

  const client = await pool.connect();
  const results = [];

  try {
    await client.query('BEGIN');

    for (const record of body.records) {
      const { orderId, roomEvaluationId, equipmentId, serviceType, startedAt, completedAt, gps, ppe, responsible, checklistAnswers, photos, signature, robotEvidenceSessionCode, preventiveFinal = false } = record;
      const clientExecutionId = String(record.clientExecutionId || '').trim();
      if (clientExecutionId) {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [clientExecutionId]);
        const previous = (await client.query(
          `SELECT result FROM app_sync_idempotency WHERE company_id=$1 AND technician_id=$2 AND client_execution_id=$3`,
          [tech.company_id, tech.id, clientExecutionId],
        )).rows[0];
        if (previous) { results.push(previous.result); continue; }
      }

      const saveIdempotency = async (result) => {
        if (!clientExecutionId) return;
        await client.query(
          `INSERT INTO app_sync_idempotency (company_id, technician_id, client_execution_id, result)
           VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT DO NOTHING`,
          [tech.company_id, tech.id, clientExecutionId, JSON.stringify(result)],
        );
      };

      const roomTaskId = Number(roomEvaluationId || 0);
      if (Number.isInteger(roomTaskId) && roomTaskId > 0 && ['pressure', 'air_quality'].includes(serviceType)) {
        const teamSnapshot = validateExecutionTeamSnapshot(record.executionTeamSnapshot, tech);
        if (record.executionTeamSnapshot && !teamSnapshot) { results.push({ orderId: roomTaskId, status: 'rejected', reason: 'invalid_execution_team_snapshot' }); continue; }
        const roomTask = (await client.query(
          `SELECT t.id, t.evaluation_type, t.status, t.campaign_id
           FROM room_evaluation_tasks t
           WHERE t.id=$1 AND t.company_id=$2 AND t.team_id=$3
             AND t.evaluation_type=$4 AND t.status IN ('scheduled','sent','in_progress','incomplete')`,
          [roomTaskId, tech.company_id, tech.team_id, serviceType],
        )).rows[0];
        if (!roomTask) { results.push({ orderId: roomTaskId, status: 'rejected', reason: 'room_evaluation_not_found_or_not_yours' }); continue; }
        if (tech.team_role === 'qai_temporary' && serviceType !== 'air_quality') { results.push({ orderId: roomTaskId, status: 'rejected', reason: 'qai_team_air_quality_only' }); continue; }
        const evidenceReason = requiredEvidenceReason({ checklistAnswers, photos, signature, responsible });
        if (evidenceReason) { results.push({ orderId: roomTaskId, status: 'rejected', reason: evidenceReason }); continue; }
        const details = { team_id: String(tech.team_id), team_name: tech.team_name, technician_id: String(tech.id), executionTeamSnapshot: teamSnapshot, checklistAnswers: checklistAnswers || [], samples: Array.isArray(record.samples) ? record.samples : [], photos: (photos || []).map((p) => ({ hash: sha256(p.data || ''), ...p })), gps, ppe: ppe || null, responsible: responsible || null, signature, notes: record.notes || null, startedAt, completedAt, syncTime: new Date().toISOString() };
        await client.query(`UPDATE room_evaluation_tasks SET status='completed', started_at=COALESCE($2::timestamptz, started_at), completed_at=COALESCE($3::timestamptz, now()), result=$4::jsonb WHERE id=$1`, [roomTaskId, startedAt, completedAt, JSON.stringify(details)]);
        await closeCampaignIfReady(client, roomTask.campaign_id);
        const result = { orderId: roomTaskId, status: 'synced' };
        await saveIdempotency(result);
        results.push(result);
        continue;
      }

      if (tech.team_role === 'qai_temporary') { results.push({ orderId, status: 'rejected', reason: 'qai_team_air_quality_only' }); continue; }

      // Validação: a ordem pertence à equipe do técnico?
      const order = (await client.query(
        `SELECT ag.id, ag.equipment_id, ag.service_type, ag.status, ag.preventive_cycle_id, ag.preventive_stage,
                pc.condenser_due, pc.evaporator_completed_at, pc.condenser_completed_at, 'agenda' AS order_source FROM agenda_services ag
         LEFT JOIN preventive_cycles pc ON pc.id = ag.preventive_cycle_id
         WHERE ag.id = $1 AND ag.team_id = $2 AND ($3::text IS NULL OR $3='agenda') AND ag.status IN ('released', 'planned', 'scheduled', 'in_progress', 'partially_completed')
         UNION ALL
         SELECT id, equipment_id, service_type, status, NULL::bigint, NULL::text, NULL::boolean, NULL::timestamptz, NULL::timestamptz, 'service_order' AS order_source FROM service_orders
         WHERE id = $1 AND team_id = $2 AND ($3::text IS NULL OR $3='service_order') AND service_type IN ('corrective', 'duct', 'exhaust', 'pressure', 'air_quality', 'air_curtain', 'movement')
           AND status IN ('planned', 'scheduled', 'in_progress', 'partially_completed')
         LIMIT 1`,
        [orderId, tech.team_id, record.orderSource || null],
      )).rows[0];

      if (!order) {
        results.push({ orderId, status: 'rejected', reason: 'order_not_found_or_not_yours' });
        continue;
      }

      const teamSnapshot = validateExecutionTeamSnapshot(record.executionTeamSnapshot, tech);
      if (record.executionTeamSnapshot && !teamSnapshot) { results.push({ orderId, status: 'rejected', reason: 'invalid_execution_team_snapshot' }); continue; }

      const preventiveCycleFinal = order.order_source === 'agenda' && ['hygienization', 'condenser_cleaning'].includes(order.service_type)
        ? (order.condenser_due === false || (order.preventive_stage === 'evaporator' ? order.condenser_completed_at != null : order.evaporator_completed_at != null))
        : preventiveFinal;
      const requiresFinalEvidence = preventiveCycleFinal || order.order_source !== 'agenda' || !['hygienization', 'condenser_cleaning'].includes(order.service_type);
      const cycleFinal = preventiveCycleFinal;
      const evidenceReason = requiredEvidenceReason({ checklistAnswers, photos, signature: requiresFinalEvidence ? signature : 'intermediate-preventive-stage', requireSignature: order.service_type !== 'filter_cleaning' });
      if (evidenceReason) {
        results.push({ orderId, status: 'rejected', reason: evidenceReason });
        continue;
      }

      let robotEvidenceSession = null;
      if (order.service_type === 'duct' && robotWasUsed(checklistAnswers)) {
        if (robotEvidenceSessionCode) await client.query('SELECT id FROM robot_evidence_sessions WHERE session_code=$1 AND company_id=$2 FOR UPDATE', [robotEvidenceSessionCode, tech.company_id]);
        robotEvidenceSession = robotEvidenceSessionCode
          ? (await client.query(
              `SELECT rs.status, COUNT(rf.id)::int AS "fileCount"
               FROM robot_evidence_sessions rs
               LEFT JOIN robot_evidence_files rf ON rf.session_id = rs.id
               WHERE rs.session_code = $1 AND rs.company_id = $2
                 AND rs.source_id = $3 AND rs.equipment_id = $4
                 AND rs.team_id = $5 AND rs.technician_id = $6
               GROUP BY rs.id`,
              [robotEvidenceSessionCode, tech.company_id, order.id, order.equipment_id, tech.team_id, tech.id],
            )).rows[0]
          : null;
        const robotEvidenceReason = robotEvidenceValidationReason({
          serviceType: order.service_type,
          checklistAnswers,
          sessionCode: robotEvidenceSessionCode,
          session: robotEvidenceSession,
        });
        if (robotEvidenceReason) {
          if (robotEvidenceReason !== 'robot_evidence_files_required') {
            results.push({ orderId, status: 'rejected', reason: robotEvidenceReason });
            continue;
          }
        }
      }

      const details = JSON.stringify({
        team_id: String(tech.team_id),
        team_name: tech.team_name,
        technician_id: String(tech.id),
        executionTeamSnapshot: teamSnapshot,
        checklistAnswers: checklistAnswers || [],
        samples: Array.isArray(record.samples) ? record.samples.map(({ labUrl, ...sample }) => sample) : [],
        photos: (photos || []).map((p) => ({ hash: sha256(p.data || ''), ...p })),
        gps,
        ppe: ppe || null,
        responsible: responsible || null,
        preventiveFinal: cycleFinal,
        preventiveStage: order.preventive_stage || null,
        preventiveCycleId: order.preventive_cycle_id || null,
        condenserDue: order.condenser_due,
        signature,
        robotEvidenceSessionCode: robotEvidenceSessionCode || null,
        notes: record.notes || null,
        startedAt,
        completedAt,
        syncTime: new Date().toISOString(),
      });

      if (order.service_type === 'duct' && robotEvidenceSession?.status === ROBOT_EVIDENCE_STATUS.WAITING) {
        await client.query(
          order.order_source === 'service_order'
            ? `UPDATE service_orders SET status='partially_completed', started_at=COALESCE($2::timestamptz, started_at), completed_at=NULL WHERE id=$1`
            : `UPDATE agenda_services SET status='partially_completed', started_at=COALESCE($2::timestamptz, started_at), completed_at=NULL WHERE id=$1`,
          [orderId, startedAt],
        );
        await client.query(
          `INSERT INTO app_pending_executions (company_id, source_type, source_id, equipment_id, team_id, technician_id, details, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, now())
           ON CONFLICT (source_type, source_id) DO UPDATE SET details=EXCLUDED.details, updated_at=now()`,
          [tech.company_id, order.order_source, orderId, order.equipment_id, tech.team_id, tech.id, details],
        );
        results.push({ orderId, status: 'pending', reason: 'robot_evidence_files_required' });
        continue;
      }

      const billingPrice = (await client.query(
        `SELECT id, unit_price FROM service_prices
         WHERE company_id = $1 AND service_type = $2 AND active = true LIMIT 1`,
        [tech.company_id, order.service_type],
      )).rows[0] || null;

      // Marca como concluída
      const updateQuery = order.order_source === 'service_order'
        ? `UPDATE service_orders SET status = 'completed',
                started_at = COALESCE($2::timestamptz, started_at),
                completed_at = $3::timestamptz
         WHERE id = $1 AND status IN ('planned', 'scheduled', 'in_progress', 'partially_completed')`
        : `UPDATE agenda_services SET status = 'completed',
                started_at = COALESCE($2::timestamptz, started_at),
                completed_at = $3::timestamptz,
                billing_unit_price = COALESCE(billing_unit_price, $4::numeric),
                billing_price_id = COALESCE(billing_price_id, $5::bigint),
                billing_price_source = COALESCE(billing_price_source, CASE WHEN $4::numeric IS NULL THEN NULL ELSE 'execution' END),
                billing_priced_at = COALESCE(billing_priced_at, CASE WHEN $4::numeric IS NULL THEN NULL ELSE now() END)
         WHERE id = $1 AND status IN ('released', 'planned', 'scheduled', 'in_progress', 'partially_completed')`;
      await client.query(
        updateQuery,
        order.order_source === 'service_order'
          ? [orderId, startedAt, completedAt]
          : [orderId, startedAt, completedAt, billingPrice?.unit_price ?? null, billingPrice?.id ?? null],
      );

      if (order.order_source === 'agenda' && order.preventive_cycle_id) {
        const stage = order.preventive_stage === 'condenser' ? 'condenser' : 'evaporator';
        await client.query(`UPDATE preventive_cycles pc SET
          ${stage === 'condenser' ? 'condenser_started_at = COALESCE(pc.condenser_started_at, $2::timestamptz), condenser_completed_at = $3::timestamptz' : 'evaporator_started_at = COALESCE(pc.evaporator_started_at, $2::timestamptz), evaporator_completed_at = $3::timestamptz'},
          status = CASE WHEN $4::boolean AND ${stage === 'condenser' ? 'pc.evaporator_completed_at IS NOT NULL' : '(pc.condenser_due = false OR pc.condenser_completed_at IS NOT NULL)'} THEN 'completed' ELSE 'partially_completed' END, responsible = CASE WHEN $4::boolean THEN $5::jsonb ELSE pc.responsible END, updated_at = now()
          WHERE pc.id = $1`, [order.preventive_cycle_id, startedAt, completedAt, cycleFinal, JSON.stringify(responsible || null)]);
      }

      // Cria registro no ledger PMOC (se o equipment_id existir)
      if (order.equipment_id) {
        // Busca o hash anterior dessa máquina
        const prev = (await client.query(
          `SELECT record_hash FROM pmoc_records
           WHERE equipment_id = $1 ORDER BY id DESC LIMIT 1`,
          [order.equipment_id],
        )).rows[0];

        const recordHash = sha256(
          `${prev?.record_hash || ''}${tech.company_id}${order.equipment_id}${order.service_type || serviceType}app${orderId}${completedAt || ''}${details}`,
        );

        // Busca establishment_id da máquina
        const eqInfo = (await client.query(
          `SELECT COALESCE(eq.establishment_id, u.establishment_id) AS est_id
           FROM equipment eq JOIN units u ON u.id = eq.unit_id WHERE eq.id = $1`,
          [order.equipment_id],
        )).rows[0];

        await client.query(
          'INSERT INTO pmoc_records (company_id, establishment_id, equipment_id, record_type, source_type, source_id, performed_at, performed_by, details, record_hash, previous_hash)'
          + ' VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)'
          + ' ON CONFLICT (source_type, source_id) DO UPDATE SET'
          + ' performed_at = EXCLUDED.performed_at, details = EXCLUDED.details,'
          + ' record_hash = EXCLUDED.record_hash, performed_by = EXCLUDED.performed_by',
          [tech.company_id, eqInfo?.est_id, order.equipment_id, order.service_type || serviceType, 'app', orderId, completedAt, tech.full_name || `tech_${tech.id}`, details, recordHash, prev?.record_hash || null],
        );

        await client.query('DELETE FROM app_pending_executions WHERE source_type=$1 AND source_id=$2', [order.order_source, orderId]);
      }

      const result = { orderId, status: 'synced' };
      await saveIdempotency(result);
      results.push(result);
    }

    await client.query('COMMIT');
    return json(response, 200, { synced: results.filter((r) => r.status === 'synced').length, pending: results.filter((r) => r.status === 'pending').length, rejected: results.filter((r) => r.status === 'rejected').length, results }, request);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('SYNC ERROR:', error.message, error.detail || '');
    return json(response, 500, { error: 'sync_failed', detail: error.message }, request);
  } finally {
    client.release();
  }
}

// GET /app/profile-status
// Retorna se o cadastro do técnico está completo (foto, telefone, etc.)
// e quando foi a última verificação (1x/mês).
async function getProfileStatus(request, response, user) {
  const tech = (await pool.query(
    `SELECT t.id, t.full_name, t.email, t.phone, t.login,
            t.photo_data, t.photo_mime_type, t.photo_captured_at
     FROM technicians t WHERE t.id = $1`,
    [user.technicianId],
  )).rows[0];

  if (!tech) {
    return json(response, 404, { error: 'technician_not_found' }, request);
  }

  const missing = [];
  if (!tech.phone) missing.push('phone');
  if (!tech.photo_data) missing.push('photo');
  if (!tech.email) missing.push('email');

  // Verifica se precisa rechecar (1x/mês)
  const lastCheck = (await pool.query(
    `SELECT MAX(created_at) AS last_check FROM pmoc_records
     WHERE performed_by = $1 AND record_type = 'profile_check'`,
    [tech.full_name || `tech_${tech.id}`],
  )).rows[0]?.last_check;

  const now = new Date();
  const needsRecheck = !lastCheck || (now - new Date(lastCheck)) > 30 * 24 * 60 * 60 * 1000;

  return json(response, 200, {
    technicianId: tech.id,
    name: tech.full_name,
    complete: missing.length === 0,
    missing,
    needsRecheck,
    lastCheck: lastCheck || null,
  }, request);
}

// POST /app/login
// Login do APK (técnico) — retorna JWT com technician_id e team_id.
async function appLogin(request, response, body) {
  const { login, password } = body;
  if (!login || !password) {
    return json(response, 400, { error: 'login_and_password_required' }, request);
  }

  const tech = (await pool.query(
    `SELECT t.id, t.company_id, t.full_name, t.password_hash, t.active,
            tc.team_id, tm.name AS team_name, tm.role AS team_role
     FROM technicians t
     JOIN team_compositions tc ON tc.technician_id = t.id
     JOIN teams tm ON tm.id = tc.team_id
     WHERE lower(t.login) = lower($1) AND t.active = true AND tm.active = true`,
    [login],
  )).rows[0];

  if (!tech) {
    const { verifyPassword } = require('./security');
    const admin = (await pool.query(
      `SELECT u.id, u.company_id, u.full_name, u.email, u.password_hash, u.role, u.establishment_id
       FROM users u
       WHERE u.email = $1 AND u.active = true
         AND u.email_verified_at IS NOT NULL
         AND u.role IN ('admin', 'admin_technical')`,
      [String(login).toLowerCase()],
    )).rows[0];
    if (!admin || !await verifyPassword(password, admin.password_hash)) {
      return json(response, 401, { error: 'invalid_credentials' }, request);
    }
    const token = signToken({
      userId: admin.id,
      companyId: admin.company_id,
      role: admin.role,
      establishmentId: admin.establishment_id,
    });
    return json(response, 200, {
      token,
      role: admin.role,
      technician: { id: admin.id, name: admin.full_name },
      team: { id: 0, name: 'Administração técnica' },
    }, request);
  }

  const { verifyPassword } = require('./security');
  if (!await verifyPassword(password, tech.password_hash)) {
    return json(response, 401, { error: 'invalid_credentials' }, request);
  }

  const token = signToken({
    userId: tech.id,
    companyId: tech.company_id,
    role: 'technician',
    technicianId: tech.id,
    teamId: tech.team_id,
    teamRole: tech.team_role,
  });

  return json(response, 200, {
    token,
    role: 'technician',
    technician: { id: tech.id, name: tech.full_name },
    team: { id: tech.team_id, name: tech.team_name, role: tech.team_role },
  }, request);
}

async function handleAppRoutes(request, response, user, url) {
  try {
    if (request.method === 'OPTIONS') {
      return json(response, 204, {}, request);
    }

    if (request.method === 'POST' && url.pathname === '/app/login') {
      const body = await readBody(request);
      return appLogin(request, response, body);
    }

    if (request.method === 'GET' && url.pathname.match(/^\/app\/robot-evidence\/[A-Z2-9]{8}$/)) {
      return getSession(request, response, url.pathname.split('/').pop());
    }

    // Todas as outras rotas exigem autenticação
    if (!user) return json(response, 401, { error: 'unauthorized' }, request);
    if (request.method === 'GET' && url.pathname === '/app/reports/team') {
      return handleAppTeamReport(request, response, user, url);
    }
    if (request.method === 'POST' && url.pathname === '/app/push-installations') {
      const result = await taskPush.registerInstallation(user, await readBody(request));
      return json(response, result.status, result.body, request);
    }
    if (request.method === 'DELETE' && url.pathname === '/app/push-installations') {
      const result = await taskPush.removeInstallation(user, await readBody(request));
      return json(response, result.status, result.body, request);
    }
    const taskNotice = url.pathname.match(/^\/app\/task-notifications\/(\d+)$/);
    if (request.method === 'GET' && taskNotice) {
      const result = await taskPush.getNotification(user, Number(taskNotice[1]));
      return json(response, result.status, result.body, request);
    }
    if (request.method === 'POST' && url.pathname === '/app/robot-evidence/session') {
      const body = await readBody(request);
      return createSession(request, response, user, body);
    }
    if (request.method === 'POST' && url.pathname === '/app/air-quality/lab-link') {
      const body = await readBody(request);
      return createAirQualityLabLink(request, response, user, body);
    }

    if (request.method === 'GET' && url.pathname === '/app/route') {
      return getRoute(request, response, user, url.searchParams.get('date'));
    }
    if (request.method === 'GET' && url.pathname === '/app/tasks') {
      const serviceType = url.searchParams.get('serviceType') || null;
      return getRoute(request, response, user, new Date().toISOString().slice(0, 10), { allOpen: true, serviceType });
    }

    if (request.method === 'GET' && url.pathname === '/app/equipment') {
      return getEquipment(request, response, user);
    }

    if (request.method === 'POST' && url.pathname === '/app/sync') {
      const body = await readBody(request);
      return syncServices(request, response, user, body);
    }

    if (request.method === 'GET' && url.pathname === '/app/profile-status') {
      return getProfileStatus(request, response, user);
    }

    if (request.method === 'POST' && url.pathname === '/app/profile-photo') {
      const body = await readBody(request);
      return updateProfilePhoto(request, response, user, body);
    }

    return json(response, 404, { error: 'not_found' }, request);
  } catch (error) {
    return json(response, 500, { error: 'internal_error' }, request);
  }
}

async function readBody(request) {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

module.exports = { handleAppRoutes, appLogin, syncServices };
