const PDFDocument = require('pdfkit');
const { pool } = require('./db');
const { fullAdmin, webAdmin } = require('./access');
const { uploadPageUrl } = require('./robot-evidence');
const { hasCompleteEvidence, isCompletedReportRow } = require('./pmoc-eligibility');

const SERVICE_LABELS = {
  filter_cleaning: 'Limpeza de filtros', hygienization: 'Higienização', condenser_cleaning: 'Limpeza de condensadora',
  corrective: 'Corretiva', duct: 'Duto', exhaust: 'Exaustão', air_curtain: 'Cortina de ar', pressure: 'Pressão', air_quality: 'Qualidade do ar', movement: 'Movimentação',
};
const REPORTS = new Set(['daily', 'monthly', 'equipment', 'team', 'corrective', 'audit']);
const csv = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
const text = (value) => String(value ?? '').trim() || null;
const iso = (value, fallback) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? value : fallback;
const today = () => new Date().toISOString().slice(0, 10);
function airQualityLabUrl(token) {
  const baseUrl = process.env.PMOC_WEB_PUBLIC_URL || process.env.WEB_BASE_URL || 'http://localhost:4173';
  return `${baseUrl.replace(/\/$/, '')}/qualidade-ar-laboratorio.html?token=${encodeURIComponent(token)}`;
}

function mergeAirQualityLabLinks(details, links) {
  if (!details || !links.length) return details;
  const samples = Array.isArray(details.samples) ? details.samples : [];
  const merged = [...samples];
  for (const link of links) {
    const index = merged.findIndex((sample) =>
      (link.sampleKey && sample.clientKey === link.sampleKey) ||
      (link.sampleId && sample.sampleId === link.sampleId),
    );
    const sample = { sampleId: link.sampleId, clientKey: link.sampleKey, labUrl: airQualityLabUrl(link.token) };
    if (index >= 0) merged[index] = { ...merged[index], ...sample };
    else merged.push(sample);
  }
  return { ...details, samples: merged };
}

function temperatureSummary(details) {
  const answers = Array.isArray(details?.checklistAnswers) ? details.checklistAnswers : [];
  return answers
    .filter((answer) => answer?.unit === '\u00b0C' && answer.value !== '' && answer.value != null)
    .map((answer) => `${answer.label || 'Temperatura'}: ${String(answer.value).replace('.', ',')} \u00b0C`)
    .join(' | ');
}

function json(response, status, body, request) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': ['http://localhost:4173', 'http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request.headers.origin : 'http://localhost:4173', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function visibleEstablishment(user) {
  if (fullAdmin(user)) return null;
  if (user.role === 'technician') return null;
  const code = user.role === 'admin_financial' ? 'AEHU' : 'HU';
  return (await pool.query('SELECT id FROM establishments WHERE company_id=$1 AND code=$2 AND active=true LIMIT 1', [user.companyId, code])).rows[0]?.id || null;
}

function filters(url, user, establishmentId) {
  const from = iso(url.searchParams.get('from'), today());
  const to = iso(url.searchParams.get('to'), from);
  const params = [user.companyId, from, to];
  const clauses = ['x.company_id=$1', 'x.performed_at::date BETWEEN $2 AND $3'];
  const add = (sql, value) => { if (value) { params.push(value); clauses.push(sql.replace('?', `$${params.length}`)); } };
  if (establishmentId) add('x.establishment_id=?', establishmentId);
  else add('x.establishment_id=?', url.searchParams.get('establishmentId'));
  add('x.team_id=?', url.searchParams.get('teamId'));
  add('x.technician_id=?', url.searchParams.get('technicianId'));
  add('x.service_type=?', text(url.searchParams.get('serviceType')));
  add('x.equipment_id=?', url.searchParams.get('equipmentId'));
  add('x.source_type=?', text(url.searchParams.get('sourceType')));
  add('x.source_id=?', url.searchParams.get('sourceId'));
  add('x.qr_code ILIKE ?', text(url.searchParams.get('qrCode')) ? `%${url.searchParams.get('qrCode').trim()}%` : null);
  add('x.fuel ILIKE ?', text(url.searchParams.get('fuel')) ? `%${url.searchParams.get('fuel').trim()}%` : null);
  add('x.sector ILIKE ?', text(url.searchParams.get('sector')) ? `%${url.searchParams.get('sector').trim()}%` : null);
  add('x.location ILIKE ?', text(url.searchParams.get('location')) ? `%${url.searchParams.get('location').trim()}%` : null);
  add('x.status=?', text(url.searchParams.get('status')));
  add('x.request_number ILIKE ?', text(url.searchParams.get('requestNumber')) ? `%${url.searchParams.get('requestNumber').trim()}%` : null);
  return { from, to, params, where: clauses.join(' AND ') };
}

async function queryReport(user, url, { teamId = null } = {}) {
  const visible = await visibleEstablishment(user);
  const f = filters(url, user, visible);
  if (teamId != null) {
    f.params.push(teamId);
    f.where += ` AND x.team_id=$${f.params.length}`;
  }
  const result = await pool.query(`WITH x AS (
    SELECT r.company_id, r.establishment_id, r.equipment_id, NULLIF(r.details->>'team_id', '')::bigint AS team_id, NULLIF(r.details->>'technician_id', '')::bigint AS technician_id,
      r.record_type AS service_type, r.performed_at, 'completed' AS status, eq.qr_code, eq.tag AS fuel, eq.serial_number,
      eq.sector, eq.location, NULL::text AS request_number, r.performed_by AS technician_name, NULL::text AS team_name,
      r.details, NULL::text AS service_description, r.source_type, r.source_id, true AS execution_completed,
      rs.session_code AS robot_evidence_code, rs.status AS robot_evidence_status,
      rs.duct_section AS robot_duct_section, rs.robot_id AS robot_id, rs.id AS robot_evidence_session_id
    FROM pmoc_records r JOIN equipment eq ON eq.id=r.equipment_id
    LEFT JOIN robot_evidence_sessions rs ON rs.session_code = r.details->>'robotEvidenceSessionCode'
      OR (r.source_type='app' AND r.record_type='duct' AND rs.source_id=r.source_id AND rs.equipment_id=r.equipment_id)
    WHERE r.company_id=$1
    UNION ALL
    SELECT COALESCE(e.company_id, c.company_id) AS company_id, COALESCE(o.establishment_id, u.establishment_id) AS establishment_id, o.equipment_id, o.team_id, o.assigned_to,
      o.service_type, COALESCE(o.completed_at, o.scheduled_for::timestamptz, o.request_date::timestamptz, o.created_at),
      o.status, eq.qr_code, eq.tag, eq.serial_number, eq.sector, COALESCE(eq.location, o.execution_location), o.request_number, o.technician_name, o.team_name,
      COALESCE(pe.details, jsonb_build_object('notes', o.notes, 'robotEvidenceSessionCode', rs.session_code)), o.service_description, 'service_order', o.id,
      (o.status='completed' AND o.completed_at IS NOT NULL) AS execution_completed, rs.session_code, rs.status, rs.duct_section, rs.robot_id, rs.id
    FROM service_orders o LEFT JOIN establishments e ON e.id=o.establishment_id LEFT JOIN units u ON u.id=o.unit_id LEFT JOIN clients c ON c.id=u.client_id LEFT JOIN equipment eq ON eq.id=o.equipment_id
    LEFT JOIN robot_evidence_sessions rs ON o.service_type='duct' AND rs.source_id=o.id AND rs.equipment_id=o.equipment_id AND rs.company_id=COALESCE(e.company_id, c.company_id)
    LEFT JOIN app_pending_executions pe ON pe.source_type='service_order' AND pe.source_id=o.id
    WHERE o.status <> 'cancelled'
      AND (o.establishment_id IS NOT NULL OR o.unit_id IS NOT NULL)
      AND NOT EXISTS (
        SELECT 1
        FROM pmoc_records p
        WHERE p.source_type = 'app' AND p.source_id = o.id
      )
    UNION ALL
    SELECT c.company_id, COALESCE(eq.establishment_id, u.establishment_id), ag.equipment_id, ag.team_id, NULL::bigint,
      ag.service_type, COALESCE(ag.completed_at, ag.scheduled_for::timestamptz), ag.status, eq.qr_code, eq.tag, eq.serial_number, eq.sector, eq.location,
      NULL::text, NULL::text, t.name,
      jsonb_build_object('preventiveCycleId', ag.preventive_cycle_id, 'preventiveStage', ag.preventive_stage, 'condenserDue', pc.condenser_due, 'weatherReason', ag.weather_reason), NULL::text, 'agenda', ag.id,
      (ag.status='completed' AND ag.completed_at IS NOT NULL) AS execution_completed,
      NULL::text, NULL::text, NULL::text, NULL::text, NULL::bigint
    FROM agenda_services ag
    JOIN equipment eq ON eq.id = ag.equipment_id
    JOIN units u ON u.id = eq.unit_id
    JOIN clients c ON c.id = u.client_id
    LEFT JOIN preventive_cycles pc ON pc.id = ag.preventive_cycle_id
    LEFT JOIN teams t ON t.id = ag.team_id
    WHERE c.company_id = $1
      AND ag.status <> 'cancelled'
      AND ag.preventive_stage IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM pmoc_records p WHERE p.source_type = 'app' AND p.source_id = ag.id)
  )
  SELECT x.*, e.code AS establishment_code,
    audit_tech.full_name AS audit_technician_name, audit_tech.photo_data AS audit_technician_photo_data, audit_tech.photo_mime_type AS audit_technician_photo_mime,
    audit_ass.full_name AS audit_assistant_name, audit_ass.photo_data AS audit_assistant_photo_data, audit_ass.photo_mime_type AS audit_assistant_photo_mime,
    COALESCE(t.name, x.team_name) AS resolved_team_name, u.name AS unit_name,
    (CASE WHEN jsonb_typeof(x.details->'checklistAnswers')='array' THEN jsonb_array_length(x.details->'checklistAnswers') > 0
      WHEN jsonb_typeof(x.details->'checklist')='array' THEN jsonb_array_length(x.details->'checklist') > 0
      WHEN jsonb_typeof(x.details->'checklist')='object' THEN x.details->'checklist' <> '{}'::jsonb ELSE false END) AS has_checklist,
    (CASE WHEN jsonb_typeof(x.details->'photos')='array' THEN jsonb_array_length(x.details->'photos') > 0
      WHEN jsonb_typeof(x.details->'photos')='object' THEN x.details->'photos' <> '{}'::jsonb ELSE false END) AS has_photos,
    (CASE WHEN jsonb_typeof(x.details->'signature')='string' THEN x.details->>'signature' <> ''
      WHEN jsonb_typeof(x.details->'signature')='object' THEN x.details->'signature' <> '{}'::jsonb ELSE false END) AS has_signature,
    (CASE WHEN jsonb_typeof(x.details->'gps')='object' THEN x.details->'gps' <> '{}'::jsonb
      WHEN jsonb_typeof(x.details->'gps')='array' THEN jsonb_array_length(x.details->'gps') > 0 ELSE false END) AS has_gps,
    COALESCE(x.details->>'notes', '') AS notes
  FROM x LEFT JOIN establishments e ON e.id=x.establishment_id LEFT JOIN teams t ON t.id=x.team_id
    LEFT JOIN equipment eq ON eq.id=x.equipment_id LEFT JOIN units u ON u.id=eq.unit_id
  LEFT JOIN technicians audit_tech ON audit_tech.id=x.technician_id AND audit_tech.company_id=x.company_id
  LEFT JOIN team_compositions audit_tc ON audit_tc.technician_id=audit_tech.id AND audit_tc.team_id=x.team_id
  LEFT JOIN assistants audit_ass ON audit_ass.id=audit_tc.assistant_id AND audit_ass.company_id=x.company_id
  WHERE ${f.where} ORDER BY x.performed_at DESC, x.equipment_id NULLS LAST`, f.params);
  const serviceTypes = [...new Set(result.rows.map((row) => row.service_type).filter(Boolean))];
  const fields = serviceTypes.length
    ? await pool.query(`SELECT f.id, f.label, f.field_type AS "fieldType"
       FROM service_checklist_fields f
       JOIN service_checklist_defs d ON d.id = f.checklist_id
     WHERE d.company_id = $1 AND d.service_type = ANY($2::text[]) AND d.active = true`, [user.companyId, serviceTypes])
    : { rows: [] };
  const fieldMap = new Map(fields.rows.map((field) => [Number(field.id), field]));
  const airQualityRows = result.rows.filter((row) => row.service_type === 'air_quality' && row.source_id && row.equipment_id);
  const labLinks = airQualityRows.length
    ? await pool.query(
      `SELECT source_id AS "sourceId", equipment_id AS "equipmentId", sample_id AS "sampleId", sample_key AS "sampleKey", token
       FROM air_quality_lab_links
       WHERE company_id = $1 AND source_id = ANY($2::bigint[]) AND equipment_id = ANY($3::bigint[])`,
      [user.companyId, airQualityRows.map((row) => row.source_id), airQualityRows.map((row) => row.equipment_id)],
    )
    : { rows: [] };
  const linksByRecord = new Map();
  for (const link of labLinks.rows) {
    const key = `${link.sourceId}:${link.equipmentId}`;
    linksByRecord.set(key, [...(linksByRecord.get(key) || []), link]);
  }
  const sessionIds = result.rows.map((row) => row.robot_evidence_session_id).filter(Boolean);
  const evidenceFiles = sessionIds.length ? await pool.query('SELECT session_id, id, original_name AS name, mime_type AS "mimeType", size_bytes AS size FROM robot_evidence_files WHERE session_id = ANY($1::bigint[]) ORDER BY id', [sessionIds]) : { rows: [] };
  const filesBySession = new Map();
  evidenceFiles.rows.forEach((file) => filesBySession.set(file.session_id, [...(filesBySession.get(file.session_id) || []), file]));
  const enriched = result.rows.map((row) => {
    const { audit_technician_name, audit_technician_photo_data, audit_technician_photo_mime, audit_assistant_name, audit_assistant_photo_data, audit_assistant_photo_mime, ...reportRow } = row;
    let details = row.details ? { ...row.details, checklistAnswers: enrichChecklistAnswers(row.details.checklistAnswers, fieldMap) } : row.details;
    const storedTeamSnapshot = details?.executionTeamSnapshot || {};
    if (details && ((!storedTeamSnapshot.technicianPhoto && audit_technician_photo_data) || (!storedTeamSnapshot.assistantPhoto && audit_assistant_photo_data) || (!storedTeamSnapshot.technicianName && audit_technician_name) || (!storedTeamSnapshot.assistantName && audit_assistant_name))) {
      details.executionTeamSnapshot = {
        ...storedTeamSnapshot,
        technicianName: storedTeamSnapshot.technicianName || audit_technician_name || row.technician_name || row.performed_by || null,
        technicianPhoto: storedTeamSnapshot.technicianPhoto || (audit_technician_photo_data ? `data:${audit_technician_photo_mime || 'image/jpeg'};base64,${audit_technician_photo_data}` : null),
        assistantName: storedTeamSnapshot.assistantName || audit_assistant_name || null,
        assistantPhoto: storedTeamSnapshot.assistantPhoto || (audit_assistant_photo_data ? `data:${audit_assistant_photo_mime || 'image/jpeg'};base64,${audit_assistant_photo_data}` : null),
      };
    }
    if (row.service_type === 'air_quality') {
      details = mergeAirQualityLabLinks(details, linksByRecord.get(`${row.source_id}:${row.equipment_id}`) || []);
    }
    const robotNotUsed = (details?.checklistAnswers || []).some((answer) => answer.value === true && String(answer.label || '').toLowerCase().includes('sem utiliza') && String(answer.label || '').toLowerCase().includes('rob'));
    const robotEvidence = row.robot_evidence_session_id && !robotNotUsed ? { code: row.robot_evidence_code, status: row.robot_evidence_status, uploadUrl: uploadPageUrl(row.robot_evidence_code), ductSection: row.robot_duct_section, robotId: row.robot_id, sessionId: row.robot_evidence_session_id, files: filesBySession.get(row.robot_evidence_session_id) || [] } : null;
    return { ...reportRow, details, robotEvidence, temperature_summary: temperatureSummary(details) };
  });
  return { filters: f, rows: consolidatePreventiveRows(enriched) };
}

async function handleAppTeamReport(request, response, user, url) {
  if (request.method !== 'GET') return false;
  if (user?.role !== 'technician' || !Number.isInteger(Number(user.technicianId)) || !Number.isInteger(Number(user.teamId))) {
    return json(response, 403, { error: 'team_report_forbidden' }, request);
  }
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  const validDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  };
  if (!validDate(from) || !validDate(to) || from > to) {
    return json(response, 400, { error: 'invalid_date_range' }, request);
  }
  try {
    const membership = await pool.query(
      `SELECT tm.name FROM technicians tech
       JOIN team_compositions tc ON tc.technician_id=tech.id
       JOIN teams tm ON tm.id=tc.team_id
       WHERE tech.id=$1 AND tech.company_id=$2 AND tech.active=true
         AND tm.id=$3 AND tm.company_id=$2 AND tm.active=true`,
      [user.technicianId, user.companyId, user.teamId],
    );
    if (!membership.rows[0]) return json(response, 403, { error: 'team_report_forbidden' }, request);
    const queried = await queryReport(user, url, { teamId: Number(user.teamId) });
    const rows = reportRows('team', queried.rows);
    const totals = summary(rows);
    totals.pending = rows.filter((row) => !['completed', 'cancelled'].includes(row.status)).length;
    return json(response, 200, {
      teamName: membership.rows[0].name,
      filters: { from: queried.filters.from, to: queried.filters.to },
      summary: totals,
      rows: rows.map((row) => ({
        performed_at: row.performed_at,
        service_type: row.service_type,
        fuel: row.fuel,
        qr_code: row.qr_code,
        location: row.location || row.unit_name,
        status: row.status,
        has_checklist: row.has_checklist,
        has_photos: row.has_photos,
        has_signature: row.has_signature,
        has_gps: row.has_gps,
      })),
    }, request);
  } catch (error) {
    console.error('APP_TEAM_REPORT_ERROR:', error.message);
    return json(response, 500, { error: 'team_report_failed' }, request);
  }
}

function enrichChecklistAnswers(answers, fieldMap) {
  if (!Array.isArray(answers)) return [];
  return answers.map((answer) => {
    const field = fieldMap.get(Number(answer?.fieldId));
    const value = (field?.fieldType === 'photo' || typeof answer?.value === 'string' && answer.value.length > 180)
      ? 'Foto ou evidência anexada'
      : answer?.value;
    return { ...answer, ...(field?.label && !answer.label ? { label: field.label } : {}), ...(field?.fieldType ? { fieldType: field.fieldType } : {}), value };
  });
}

function preventiveAggregateStatus(stages) {
  const evaporator = stages.evaporator;
  const condenser = stages.condenser;
  if (condenser?.status === 'pending_weather') return 'pending_weather';
  if (evaporator?.status === 'completed' && (!condenser || condenser.status === 'completed' || condenser.details?.condenserDue === false)) return 'completed';
  if (evaporator?.status === 'completed') return 'partially_completed';
  return evaporator?.status || condenser?.status || 'planned';
}

function consolidatePreventiveRows(rows) {
  const groups = new Map();
  const output = [];
  for (const row of rows) {
    const stage = row.details?.preventiveStage;
    if (!stage || !['hygienization', 'condenser_cleaning'].includes(row.service_type)) {
      output.push(row);
      continue;
    }
    const key = row.details?.preventiveCycleId
      ? `cycle:${row.details.preventiveCycleId}`
      : `${row.equipment_id}:${new Date(row.performed_at).getUTCFullYear()}`;
    const existing = groups.get(key);
    if (!existing) {
      const merged = { ...row, service_type: 'hygienization', preventive: { evaporator: null, condenser: null } };
      merged.preventive[stage === 'condenser' ? 'condenser' : 'evaporator'] = row;
      merged.status = preventiveAggregateStatus(merged.preventive);
      groups.set(key, merged);
      output.push(merged);
      continue;
    }
    existing.preventive[stage === 'condenser' ? 'condenser' : 'evaporator'] = row;
    existing.details = {
      ...existing.details,
      checklistAnswers: [...(existing.details?.checklistAnswers || []), ...(row.details?.checklistAnswers || [])],
      photos: [...(existing.details?.photos || []), ...(row.details?.photos || [])],
      signature: existing.details?.signature || row.details?.signature,
      responsible: existing.details?.responsible || row.details?.responsible,
      ppe: mergePpe(existing.details?.ppe, row.details?.ppe),
    };
    existing.has_checklist ||= row.has_checklist;
    existing.has_photos ||= row.has_photos;
    existing.has_signature ||= row.has_signature;
    existing.has_gps ||= row.has_gps;
    existing.status = preventiveAggregateStatus(existing.preventive);
  }
  return output;
}

function mergePpe(first, second) {
  if (!first && !second) return undefined;
  const confirmed = [...new Set([
    ...(Array.isArray(first?.confirmed) ? first.confirmed : []),
    ...(Array.isArray(second?.confirmed) ? second.confirmed : []),
  ])];
  return {
    ...(first || {}),
    ...(second || {}),
    workAtHeight: Boolean(first?.workAtHeight || second?.workAtHeight),
    confirmed,
    confirmedAt: second?.confirmedAt || first?.confirmedAt || null,
  };
}

function reportRows(reportType, rows) {
  if (reportType === 'monthly') return rows.filter(isCompletedReportRow);
  if (reportType === 'corrective') return rows.filter((row) => row.service_type === 'corrective');
  if (reportType === 'audit') return rows.filter((row) => row.status !== 'completed' || !hasCompleteEvidence(row) || !row.team_id);
  if (reportType === 'equipment') return rows;
  if (reportType === 'team') return rows.filter((row) => row.team_id || row.team_name);
  return rows;
}

function summary(rows) {
  const completed = rows.filter((row) => row.status === 'completed');
  const missingEvidence = rows.filter((row) => !hasCompleteEvidence(row));
  return { total: rows.length, completed: completed.length, pending: rows.filter((row) => ['planned', 'scheduled', 'in_progress', 'partially_completed', 'pending_weather'].includes(row.status)).length, cancelled: rows.filter((row) => row.status === 'cancelled').length, uniqueEquipment: new Set(rows.map((row) => row.equipment_id).filter(Boolean)).size, missingEvidence: missingEvidence.length };
}

function reportTitle(type) { return { daily: 'Relatório diário de execução', monthly: 'Relatório mensal de medição', equipment: 'Histórico por máquina', team: 'Produção por equipe', corrective: 'Relatório de corretivas', audit: 'Auditoria de evidências' }[type] || 'Relatório operacional'; }

function pdfBuffer(type, data, user) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true }); const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.fontSize(18).fillColor('#145f4b').text('PMOCSYS'); doc.fontSize(14).fillColor('#162b25').text(reportTitle(type));
    doc.fontSize(9).fillColor('#555').text(`Período: ${data.filters.from} a ${data.filters.to} | Emitido por: ${user.fullName || user.email || 'Usuário'} | ${new Date().toLocaleString('pt-BR')}`);
    doc.moveDown(); doc.fontSize(10).fillColor('#222').text(`Total: ${data.summary.total} | Concluídos: ${data.summary.completed} | Pendentes: ${data.summary.pending} | Sem evidências: ${data.summary.missingEvidence}`); doc.moveDown();
    const cols = ['Data', 'Serviço', 'FUEL/QR', 'Local', 'Equipe', 'Status', 'Evidências'];
    doc.fontSize(8).fillColor('#145f4b').text(cols.join(' | ')); doc.moveTo(36, doc.y + 2).lineTo(559, doc.y + 2).stroke('#b8ccc4'); doc.moveDown(0.5);
    data.rows.forEach((row) => { const evidence = [row.has_checklist && 'check', row.has_photos && 'foto', row.has_signature && 'assin', row.has_gps && 'gps'].filter(Boolean).join(',') || 'incompleta'; const values = [new Date(row.performed_at).toLocaleDateString('pt-BR'), SERVICE_LABELS[row.service_type] || row.service_type || '-', `${row.fuel || '-'}${row.qr_code ? `/${row.qr_code}` : ''}`, row.location || row.unit_name || '-', row.resolved_team_name || row.team_name || 'Sem equipe', row.status, evidence]; doc.fillColor('#222').fontSize(7).text(values.map((value) => String(value).slice(0, 30)).join(' | ')); });
    const range = doc.bufferedPageRange(); for (let index = range.start; index < range.start + range.count; index += 1) { doc.switchToPage(index); doc.fontSize(8).fillColor('#666').text(`PMOCSYS · Página ${index + 1} de ${range.count}`, 36, 806, { align: 'center', width: 523 }); }
    doc.end();
  });
}

function reportListRow(row) {
  const { details, preventive, ...item } = row;
  return {
    ...item,
    detailsLoaded: false,
    ...(preventive ? { preventive: Object.fromEntries(Object.entries(preventive).map(([stage, value]) => [stage, value ? reportListRow(value) : null])) } : {}),
  };
}

function pendingDuctRows(rows) {
  return rows.filter((row) => row.service_type === 'duct' && row.status !== 'cancelled' && !isCompletedReportRow(row)).map(reportListRow);
}

async function handleReports(request, response, user, url) {
  if (!webAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
  const match = url.pathname.match(/^\/reports(?:\/([^/]+)\/pdf)?$/); if (!match) return false;
  const type = match[1] || text(url.searchParams.get('reportType')) || 'monthly'; if (!REPORTS.has(type)) return json(response, 400, { error: 'invalid_report_type' }, request);
  try {
    const queried = await queryReport(user, url); const rows = reportRows(type, queried.rows); const data = { reportType: type, filters: { from: queried.filters.from, to: queried.filters.to }, summary: summary(rows), rows, totals: summary(rows), warnings: rows.filter((row) => !hasCompleteEvidence(row)).length, generatedAt: new Date().toISOString() };
    if (match[1]) { const pdf = await pdfBufferWithRobotEvidence(type, data, user); const filename = `PMOCSYS_relatorio_${type}_${queried.filters.from}.pdf`; response.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${filename}"`, 'content-length': pdf.length }); return response.end(pdf); }
    if (url.searchParams.get('view') === 'summary') data.rows = data.rows.map(reportListRow);
    if (type === 'monthly') data.pendingRows = pendingDuctRows(queried.rows);
    return json(response, 200, data, request);
  } catch (error) { console.error('REPORT_ERROR', error); return json(response, 500, { error: 'report_generation_failed' }, request); }
}

module.exports = { pendingDuctRows, reportListRow, handleReports, handleAppTeamReport, enrichChecklistAnswers, mergeAirQualityLabLinks, consolidatePreventiveRows, preventiveAggregateStatus, reportRows, robotEvidencePdfData, pdfBufferWithRobotEvidence };
function robotEvidencePdfData(evidence) {
  if (!evidence) return null;
  const base = (process.env.PMOC_API_PUBLIC_URL || 'http://localhost:3003').replace(/\/$/, '');
  return {
    label: 'Evidências internas produzidas pelo robô',
    status: evidence.status || 'AGUARDANDO ARQUIVOS',
    code: evidence.code || '-',
    files: (evidence.files || []).map((file) => ({ ...file, url: `${base}/evidence-files/${encodeURIComponent(evidence.code)}/${file.id}` })),
  };
}
function pdfBufferWithRobotEvidence(type, data, user) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.fontSize(18).fillColor('#145f4b').text('PMOCSYS');
    doc.fontSize(14).fillColor('#162b25').text(reportTitle(type));
    doc.fontSize(9).fillColor('#555').text(`Período: ${data.filters.from} a ${data.filters.to} | Emitido por: ${user.fullName || user.email || 'Usuário'} | ${new Date().toLocaleString('pt-BR')}`);
    doc.moveDown();
    doc.fontSize(10).fillColor('#222').text(`Total: ${data.summary.total} | Concluídos: ${data.summary.completed} | Pendentes: ${data.summary.pending} | Sem evidências: ${data.summary.missingEvidence}`);
    doc.moveDown();
    doc.fontSize(8).fillColor('#145f4b').text('Data | Serviço | FUEL/QR | Local | Equipe | Status | Evidências');
    doc.moveDown(0.5);
    data.rows.forEach((row) => {
      const evidence = [row.has_checklist && 'check', row.has_photos && 'foto', row.has_signature && 'assin', row.has_gps && 'gps'].filter(Boolean).join(',') || 'incompleta';
      const values = [new Date(row.performed_at).toLocaleDateString('pt-BR'), SERVICE_LABELS[row.service_type] || row.service_type || '-', `${row.fuel || '-'}${row.qr_code ? `/${row.qr_code}` : ''}`, row.location || row.unit_name || '-', row.resolved_team_name || row.team_name || 'Sem equipe', row.status, evidence];
      doc.fillColor('#222').fontSize(7).text(values.map((value) => String(value).slice(0, 30)).join(' | '));
      const robot = robotEvidencePdfData(row.robotEvidence);
      if (robot) {
        doc.fontSize(7).fillColor('#145f4b').text(`${robot.label} | Sessão ${robot.code} | Status: ${robot.status}`);
        if (robot.files.length) robot.files.forEach((file) => doc.fontSize(7).fillColor('#145f4b').text(file.name, { link: file.url, underline: true }));
        else doc.fontSize(7).fillColor('#8a5a00').text('Arquivos ainda não enviados.');
      }
      if (row.service_type === 'air_quality') {
        const samples = Array.isArray(row.details?.samples) ? row.details.samples : [];
        samples.filter((sample) => sample?.labUrl).forEach((sample, index) => {
          const label = sample.sampleId || sample.clientKey || index + 1;
          doc.fontSize(7).fillColor('#145f4b').text(`Link laboratório - amostra ${label}`, { link: sample.labUrl, underline: true });
        });
      }
    });
    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.fontSize(8).fillColor('#666').text(`PMOCSYS | Página ${index + 1} de ${range.count}`, 36, 790, { align: 'center', width: 523, lineBreak: false });
    }
    doc.end();
  });
}
function robotEvidencePdfData(evidence) {
  if (!evidence) return null;
  const base = (process.env.PMOC_API_PUBLIC_URL || 'http://localhost:3003').replace(/\/$/, '');
  return {
    label: '\u0045vid\u00eancias internas produzidas pelo rob\u00f4',
    status: evidence.status || 'AGUARDANDO ARQUIVOS',
    code: evidence.code || '-',
    files: (evidence.files || []).map((file) => ({ ...file, url: `${base}/evidence-files/${encodeURIComponent(evidence.code)}/${file.id}` })),
  };
}
