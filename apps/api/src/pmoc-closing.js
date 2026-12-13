const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const PDFDocument = require('pdfkit');
const { pool } = require('./db');
const { fullAdmin, webAdmin, sameEstablishment } = require('./access');
const { sendGmailEmail } = require('./gmail-email');
const { hasCompleteEvidence, completedPmocRecords } = require('./pmoc-eligibility');
const { drawMachineSheet } = require('./pmoc-machine-sheet');

const serviceLabels = {
  filter_cleaning: 'Limpeza de filtros', hygienization: 'Preventiva / higienização', condenser_cleaning: 'Preventiva - etapa da condensadora',
  corrective: 'Corretiva', duct: 'Duto', exhaust: 'Exaustão', air_quality: 'Qualidade do ar', movement: 'Movimentação', pressure: 'Pressão',
};
const pdfFontCandidates = [
  {
    regular: process.env.PMOC_PDF_FONT_REGULAR || '/usr/share/fonts/liberation/LiberationSans-Regular.ttf',
    bold: process.env.PMOC_PDF_FONT_BOLD || '/usr/share/fonts/liberation/LiberationSans-Bold.ttf',
  },
  { regular: 'C:/Windows/Fonts/arial.ttf', bold: 'C:/Windows/Fonts/arialbd.ttf' },
];
const storageRoot = () => process.env.PMOC_STORAGE_DIR || path.join(process.cwd(), 'output', 'pmoc');
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

function verifyAssinafyWebhook(rawBody, headers, secret) {
  if (Buffer.byteLength(secret) < 32) return false;
  const webhookId = String(headers['webhook-id'] || '');
  const timestamp = String(headers['webhook-timestamp'] || '');
  const standardSignature = String(headers['webhook-signature'] || '');
  if (webhookId && timestamp && standardSignature) {
    const timestampSeconds = Number(timestamp);
    if (!Number.isFinite(timestampSeconds) || Math.abs(Date.now() / 1000 - timestampSeconds) > 300) return false;
    const key = secret.startsWith('whsec_') ? Buffer.from(secret.slice(6), 'base64') : Buffer.from(secret);
    const signedContent = Buffer.concat([Buffer.from(`${webhookId}.${timestamp}.`), rawBody]);
    const expected = crypto.createHmac('sha256', key).update(signedContent).digest();
    return standardSignature.split(/\s+/).some((versioned) => {
      const [version, value] = versioned.split(',', 2);
      if (version !== 'v1' || !value) return false;
      const actual = Buffer.from(value, 'base64');
      return actual.length === expected.length && crypto.timingSafeEqual(expected, actual);
    });
  }
  const header = String(process.env.ASSINAFY_SIGNATURE_HEADER || 'x-assinafy-signature').toLowerCase();
  const legacySignature = String(headers[header] || '').replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(legacySignature)) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  return crypto.timingSafeEqual(expected, Buffer.from(legacySignature, 'hex'));
}

async function deliverSignedPdf(dossierId, recipientId, { force = false } = {}) {
  const recipient = (await pool.query(`SELECT r.id, r.company_id, r.establishment_id, r.label, r.email, d.signed_pdf_path, d.period,
      d.kind, d.recipient_ids, d.recipient_emails
    FROM pmoc_signed_recipients r JOIN pmoc_dossiers d ON d.establishment_id=r.establishment_id
    WHERE r.id=$1 AND d.id=$2 AND r.company_id=d.company_id`, [recipientId, dossierId])).rows[0];
  if (!recipient?.signed_pdf_path || !fs.existsSync(recipient.signed_pdf_path)) throw new Error('signed_pdf_unavailable');
  const snapshotIndex = recipient.kind === 'partial' ? recipient.recipient_ids.map(String).indexOf(String(recipientId)) : -1;
  if (recipient.kind === 'partial' && snapshotIndex < 0) throw new Error('recipient_not_in_partial_dossier');
  const deliveryEmail = snapshotIndex < 0 ? recipient.email : recipient.recipient_emails[snapshotIndex];
  const inserted = await pool.query(`INSERT INTO pmoc_signed_deliveries (dossier_id, recipient_id, status, attempts)
    VALUES ($1,$2,'sending',1) ON CONFLICT (dossier_id, recipient_id) DO NOTHING RETURNING id`, [dossierId, recipientId]);
  const claimed = inserted.rowCount ? inserted : force ? await pool.query(`UPDATE pmoc_signed_deliveries SET status='sending', attempts=attempts+1, last_error=NULL, updated_at=now()
    WHERE dossier_id=$1 AND recipient_id=$2 AND status IN ('failed','sending') RETURNING id`, [dossierId, recipientId]) : { rowCount: 0 };
  if (!claimed.rowCount) return { skipped: true };
  try {
    const content = fs.readFileSync(recipient.signed_pdf_path);
    await sendGmailEmail(recipient.company_id, { to: deliveryEmail, subject: `PMOC assinado - ${recipient.label} - ${recipient.period}`, html: `<p>Segue em anexo o PMOC assinado da competência ${recipient.period}.</p>`, attachment: { filename: path.basename(recipient.signed_pdf_path), contentType: 'application/pdf', content } });
    await pool.query("UPDATE pmoc_signed_deliveries SET status='sent', sent_at=now(), last_error=NULL, updated_at=now() WHERE dossier_id=$1 AND recipient_id=$2", [dossierId, recipientId]);
    return { sent: true };
  } catch (error) {
    await pool.query("UPDATE pmoc_signed_deliveries SET status='failed', last_error=$3, updated_at=now() WHERE dossier_id=$1 AND recipient_id=$2", [dossierId, recipientId, String(error.message || 'email_delivery_failed').slice(0, 500)]);
    console.error('PMOC_SIGNED_EMAIL_ERROR', { dossierId, recipientId, error: error.message });
    return { failed: true };
  }
}

async function deliverSignedPdfToActiveRecipients(dossierId) {
  const dossier = (await pool.query('SELECT kind,recipient_ids FROM pmoc_dossiers WHERE id=$1', [dossierId])).rows[0];
  const ids = dossier.kind === 'partial' ? dossier.recipient_ids : (await pool.query(`SELECT r.id FROM pmoc_signed_recipients r JOIN pmoc_dossiers d ON d.establishment_id=r.establishment_id
    WHERE d.id=$1 AND r.company_id=d.company_id AND r.active=true ORDER BY r.id`, [dossierId])).rows.map((row) => row.id);
  for (const id of ids) await deliverSignedPdf(dossierId, id);
}

function registerPdfFonts(doc) {
  const fonts = pdfFontCandidates.find(({ regular, bold }) => fs.existsSync(regular) && fs.existsSync(bold));
  if (!fonts) throw new Error('pmoc_pdf_font_not_found');
  doc.registerFont('PmocSans', fonts.regular);
  doc.registerFont('PmocSans-Bold', fonts.bold);
}

function previousPeriod(date = new Date().toISOString().slice(0, 10)) {
  const [year, month] = date.slice(0, 7).split('-').map(Number);
  const previous = new Date(Date.UTC(year, month - 2, 1));
  return `${previous.getUTCFullYear()}-${String(previous.getUTCMonth() + 1).padStart(2, '0')}`;
}

function buildConformanceSummary({ expected = [], records = [] }) {
  const expectedIds = new Set(expected.map((row) => String(row.equipmentId || row.equipment_id)));
  const eligibleRecords = completedPmocRecords(records);
  const executedIds = new Set(eligibleRecords.map((row) => String(row.equipment_id)).filter((id) => expectedIds.has(id)));
  const incomplete = records.filter((row) => !hasCompleteEvidence(row));
  return { totals: { expected: expectedIds.size, executed: executedIds.size, pending: Math.max(0, expectedIds.size - executedIds.size), incomplete: incomplete.length }, pendingEquipmentIds: [...expectedIds].filter((id) => !executedIds.has(id)).map(Number), incompleteEquipmentIds: incomplete.map((row) => Number(row.equipment_id)) };
}

function dossierFilename(code, period, type) {
  return `PMOC_${code}_${period}_${type === 'technical' ? 'tecnico' : 'conformidades'}.pdf`;
}

function shouldCreateDossier(dossier) { return !dossier || !['sent', 'signed'].includes(dossier.status); }
function pdfBuffer(title, period, rows, footer) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true }); const chunks = [];
    registerPdfFonts(doc);
    doc.on('data', (chunk) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.font('PmocSans-Bold').fontSize(18).fillColor('#145f4b').text('PMOCSYS'); doc.font('PmocSans-Bold').fontSize(14).fillColor('#162b25').text(title);
    doc.font('PmocSans').fontSize(9).fillColor('#555').text(`Competência: ${period} | Gerado em: ${new Date().toLocaleString('pt-BR')}`); doc.moveDown();
    rows.forEach((row) => { doc.font('PmocSans').fontSize(8).fillColor('#222').text(row); });
    if (footer) { doc.moveDown(); doc.font('PmocSans').fontSize(10).fillColor('#162b25').text(footer); }
    const range = doc.bufferedPageRange(); for (let i = range.start; i < range.start + range.count; i += 1) { doc.switchToPage(i); doc.font('PmocSans').fontSize(8).fillColor('#666').text(`PMOCSYS | Página ${i + 1} de ${range.count}`, 36, 790, { align: 'center', width: 523 }); }
    doc.end();
  });
}

function equipmentSections(expected, records) {
  const machines = new Map();
  for (const item of expected) {
    const id = String(item.equipment_id ?? item.equipmentId);
    machines.set(id, { ...item, equipment_id: Number(id), records: [] });
  }
  for (const record of records) {
    const id = String(record.equipment_id);
    const machine = machines.get(id) || { ...record, records: [] };
    machine.records.push(record);
    machines.set(id, machine);
  }
  const sorted = [...machines.values()].sort((a, b) =>
    String(a.location || 'Sem local').localeCompare(String(b.location || 'Sem local'), 'pt-BR') ||
    String(a.sector || 'Sem setor').localeCompare(String(b.sector || 'Sem setor'), 'pt-BR') ||
    String(a.tag || a.equipment_id).localeCompare(String(b.tag || b.equipment_id), 'pt-BR', { numeric: true }));
  const groups = new Map();
  for (const machine of sorted) {
    const location = machine.location || 'Sem local';
    const sector = machine.sector || 'Sem setor';
    const key = `${location}\u0000${sector}`;
    if (!groups.has(key)) groups.set(key, { location, sector, machines: [] });
    groups.get(key).machines.push(machine);
  }
  return [...groups.values()];
}

function completePdf(establishmentCode, period, expected, records, summary, fieldMap = new Map(), { demo = false, partialLabel = '' } = {}) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 34, size: 'A4', bufferPages: true }); const chunks = [];
    registerPdfFonts(doc);
    doc.on('data', (chunk) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks)));
    const groups = equipmentSections(expected, records);
    doc.rect(0, 0, 595, 12).fill('#0b4c52');
    doc.fillColor('#0b4c52').font('PmocSans-Bold').fontSize(20).text('PMOCSYS', 40, 34);
    doc.fillColor('#183a42').fontSize(17).text(partialLabel ? 'PMOC parcial de manutenção' : 'Relatório mensal de manutenção', 40, 63);
    doc.fillColor('#49666b').font('PmocSans').fontSize(10).text(`Estabelecimento ${establishmentCode}  |  Competência ${period}`, 40, 91);
    if (demo) doc.fillColor('#a45c00').font('PmocSans-Bold').fontSize(9).text('DEMONSTRAÇÃO - NÃO OFICIAL', 360, 40, { width: 195, align: 'right' });
    if (partialLabel) doc.fillColor('#0b4c52').font('PmocSans-Bold').fontSize(9).text(`PARCIAL - ${partialLabel}`, 350, 40, { width: 205, align: 'right' });
    doc.moveTo(40, 116).lineTo(555, 116).lineWidth(1).strokeColor('#c9ddda').stroke();
    doc.roundedRect(40, 134, 515, 82, 8).fill('#eff7f4');
    doc.fillColor('#49666b').font('PmocSans-Bold').fontSize(9).text('RESUMO DA COMPETÊNCIA', 54, 146);
    const totals = partialLabel
      ? [['MÁQUINAS', summary.totals.expected], ['EXECUTADAS', summary.totals.executed], ['REGISTROS', records.length], ['INCOMPLETAS', summary.totals.incomplete]]
      : [['PREVISTAS', summary.totals.expected], ['EXECUTADAS', summary.totals.executed], ['PENDENTES', summary.totals.pending], ['INCOMPLETAS', summary.totals.incomplete]];
    totals.forEach(([label, value], index) => {
      const x = 54 + index * 122;
      doc.fillColor('#49666b').font('PmocSans-Bold').fontSize(8).text(label, x, 166, { width: 112 });
      doc.fillColor('#0b4c52').fontSize(15).text(String(value), x, 181, { width: 112 });
    });
    doc.fillColor('#0b4c52').font('PmocSans-Bold').fontSize(11).text('UNIDADES INCLUÍDAS', 40, 239);
    let groupY = 260;
    groups.forEach((group, index) => {
      if (groupY > 735) {
        doc.addPage({ margin: 34, size: 'A4' });
        groupY = 50;
        doc.fillColor('#0b4c52').font('PmocSans-Bold').fontSize(11).text('UNIDADES INCLUÍDAS (continuação)', 40, groupY);
        groupY += 22;
      }
      const y = groupY;
      doc.roundedRect(40, y, 515, 25, 4).fill(index % 2 ? '#f6faf9' : '#eaf3f1');
      doc.fillColor('#243c43').font('PmocSans').fontSize(9).text(`${group.location} / ${group.sector}`, 50, y + 8, { width: 390 });
      doc.fillColor('#0b4c52').font('PmocSans-Bold').fontSize(9).text(`${group.machines.length} máquina(s)`, 440, y + 8, { width: 105, align: 'right' });
      groupY += 30;
    });
    for (const group of groups) {
      for (const machine of group.machines) {
        doc.addPage({ margin: 0, size: 'A4' });
        drawMachineSheet(doc, machine, group, establishmentCode, period, fieldMap, demo, serviceLabels, partialLabel);
      }
    }
    doc.addPage({ margin: 34, size: 'A4' }).font('PmocSans-Bold').fillColor('#145f4b').fontSize(16).text(partialLabel ? 'Escopo do PMOC parcial' : 'Conformidades e pendências');
    doc.font('PmocSans').fillColor('#222').fontSize(9).moveDown();
    if (partialLabel) {
      doc.text(`Seleção: ${partialLabel}`);
      doc.text(`Máquinas incluídas: ${summary.totals.expected}`);
      doc.text(`Execuções concluídas incluídas: ${records.length}`);
      doc.text('Este documento parcial não representa o fechamento integral da competência.');
    } else {
      doc.text(`Máquinas previstas: ${summary.totals.expected}`);
      doc.text(`Máquinas com execução registrada: ${summary.totals.executed}`);
      doc.text(`Máquinas pendentes: ${summary.totals.pending}`);
      doc.text(`Execuções com evidência incompleta: ${summary.totals.incomplete}`);
      doc.moveDown();
      doc.text(summary.pendingEquipmentIds.length ? `Equipamentos pendentes: ${summary.pendingEquipmentIds.join(', ')}` : 'Não há máquinas pendentes na competência.');
    }
    doc.moveDown();
    doc.text('Este relatório reúne os registros disponíveis no sistema na data da geração e deve ser revisado pelo responsável técnico antes da assinatura.');
    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.font('PmocSans').fontSize(8).fillColor('#666').text(`PMOCSYS | Página ${index + 1} de ${range.count}`, 36, 760, { align: 'center', width: 523, lineBreak: false });
    }
    doc.end();
  });
}

async function establishmentContext(companyId, code, { requireContacts = true } = {}) {
  const result = await pool.query(`SELECT e.id, e.code, c.pmoc_signer_name AS signer_name, c.pmoc_signer_email AS signer_email, c.pmoc_signer_registry AS signer_registry
    FROM establishments e JOIN companies c ON c.id=e.company_id WHERE e.company_id=$1 AND e.code=$2 AND e.active=true LIMIT 1`, [companyId, code]);
  if (!result.rows[0]) throw new Error(`${String(code).toLowerCase()}_establishment_not_found`);
  let configured = { rows: [] };
  try { configured = await pool.query('SELECT email FROM pmoc_dossier_recipients WHERE company_id=$1 AND establishment_id=$2 AND active=true ORDER BY id', [companyId, result.rows[0].id]); } catch (error) { if (error.code !== '42P01') throw error; }
  const envKey = `PMOC_${code}_RECIPIENT_EMAILS`;
  const recipients = configured.rows.length ? configured.rows.map((row) => row.email.toLowerCase()) : String(process.env[envKey] || (code === 'HU' ? process.env.PMOC_HU_RECIPIENT_EMAILS : '') || '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (requireContacts && !result.rows[0].signer_email) throw new Error('pmoc_signer_email_required');
  if (requireContacts && !recipients.length) throw new Error('pmoc_recipient_emails_required');
  return { ...result.rows[0], recipients };
}

async function huContext(companyId, options = {}) { return establishmentContext(companyId, 'HU', options); }

async function periodRows(companyId, establishmentId, period) {
  const [records, expected] = await Promise.all([
    pool.query(`SELECT r.id, r.equipment_id, r.record_type, r.performed_at, r.performed_by, r.details, eq.tag, eq.qr_code, eq.location, eq.sector,
      audit_tech.full_name AS audit_technician_name, audit_tech.photo_data AS audit_technician_photo_data, audit_tech.photo_mime_type AS audit_technician_photo_mime,
      audit_ass.full_name AS audit_assistant_name, audit_ass.photo_data AS audit_assistant_photo_data, audit_ass.photo_mime_type AS audit_assistant_photo_mime,
      eq.model, eq.manufacturer, eq.serial_number, eq.capacity_label, eq.criticality,
      (CASE WHEN jsonb_typeof(r.details->'checklistAnswers')='array' THEN jsonb_array_length(r.details->'checklistAnswers') > 0
        WHEN jsonb_typeof(r.details->'checklist')='array' THEN jsonb_array_length(r.details->'checklist') > 0
        WHEN jsonb_typeof(r.details->'checklist')='object' THEN r.details->'checklist' <> '{}'::jsonb ELSE false END) AS has_checklist,
      (CASE WHEN jsonb_typeof(r.details->'photos')='array' THEN jsonb_array_length(r.details->'photos') > 0
        WHEN jsonb_typeof(r.details->'photos')='object' THEN r.details->'photos' <> '{}'::jsonb ELSE false END) AS has_photos,
      (CASE WHEN jsonb_typeof(r.details->'signature')='string' THEN r.details->>'signature' <> ''
        WHEN jsonb_typeof(r.details->'signature')='object' THEN r.details->'signature' <> '{}'::jsonb ELSE false END) AS has_signature,
      (CASE WHEN jsonb_typeof(r.details->'gps')='object' THEN r.details->'gps' <> '{}'::jsonb
        WHEN jsonb_typeof(r.details->'gps')='array' THEN jsonb_array_length(r.details->'gps') > 0 ELSE false END) AS has_gps
      FROM pmoc_records r JOIN equipment eq ON eq.id=r.equipment_id
      LEFT JOIN technicians audit_tech ON audit_tech.id=NULLIF(r.details->>'technician_id','')::bigint AND audit_tech.company_id=r.company_id
      LEFT JOIN team_compositions audit_tc ON audit_tc.technician_id=audit_tech.id AND audit_tc.team_id=NULLIF(r.details->>'team_id','')::bigint
      LEFT JOIN assistants audit_ass ON audit_ass.id=audit_tc.assistant_id AND audit_ass.company_id=r.company_id
      WHERE r.company_id=$1 AND r.establishment_id=$2 AND to_char(r.performed_at,'YYYY-MM')=$3 ORDER BY eq.tag, r.performed_at`, [companyId, establishmentId, period]),
    pool.query(`SELECT DISTINCT ag.equipment_id, eq.tag, eq.qr_code, eq.location, eq.sector,
        eq.model, eq.manufacturer, eq.serial_number, eq.capacity_label, eq.criticality
      FROM agenda_services ag JOIN equipment eq ON eq.id=ag.equipment_id
      JOIN units u ON u.id=eq.unit_id
      WHERE COALESCE(eq.establishment_id, (SELECT establishment_id FROM units WHERE id=eq.unit_id))=$1
        AND to_char(ag.scheduled_for,'YYYY-MM')=$2 AND ag.status <> 'cancelled'
      UNION SELECT DISTINCT o.equipment_id, eq.tag, eq.qr_code, eq.location, eq.sector,
        eq.model, eq.manufacturer, eq.serial_number, eq.capacity_label, eq.criticality
      FROM service_orders o JOIN equipment eq ON eq.id=o.equipment_id
      LEFT JOIN units u ON u.id=eq.unit_id
      WHERE COALESCE(o.establishment_id, eq.establishment_id, u.establishment_id)=$1
        AND to_char(COALESCE(o.scheduled_for,o.request_date),'YYYY-MM')=$2 AND o.status <> 'cancelled'`, [establishmentId, period]),
  ]);
  const enrichedRecords = records.rows.map((record) => {
    const { audit_technician_name, audit_technician_photo_data, audit_technician_photo_mime, audit_assistant_name, audit_assistant_photo_data, audit_assistant_photo_mime, ...row } = record;
    const snapshot = row.details?.executionTeamSnapshot || {};
    const needsFallback = (!snapshot.technicianPhoto && audit_technician_photo_data) || (!snapshot.assistantPhoto && audit_assistant_photo_data) || (!snapshot.technicianName && audit_technician_name) || (!snapshot.assistantName && audit_assistant_name);
    if (!row.details || !needsFallback) return row;
    return { ...row, details: { ...row.details, executionTeamSnapshot: {
      ...snapshot,
      technicianName: snapshot.technicianName || audit_technician_name || row.performed_by || null,
      technicianPhoto: snapshot.technicianPhoto || (audit_technician_photo_data ? `data:${audit_technician_photo_mime || 'image/jpeg'};base64,${audit_technician_photo_data}` : null),
      assistantName: snapshot.assistantName || audit_assistant_name || null,
      assistantPhoto: snapshot.assistantPhoto || (audit_assistant_photo_data ? `data:${audit_assistant_photo_mime || 'image/jpeg'};base64,${audit_assistant_photo_data}` : null),
    } } };
  });
  return { records: enrichedRecords, expected: expected.rows };
}

async function assinafyRequest(method, endpoint, body, headers = {}) {
  const base = (process.env.ASSINAFY_API_URL || 'https://api.assinafy.com.br/v1').replace(/\/$/, '');
  if (!process.env.ASSINAFY_API_KEY || !process.env.ASSINAFY_ACCOUNT_ID) throw new Error('assinafy_not_configured');
  const response = await fetch(`${base}${endpoint}`, { method, headers: { 'x-api-key': process.env.ASSINAFY_API_KEY, ...headers }, body });
  if (!response.ok) throw new Error(`assinafy_http_${response.status}`);
  if (response.status === 204) return {};
  return response.json();
}

async function downloadSignedDocument(documentId, targetPath) {
  const base = (process.env.ASSINAFY_API_URL || 'https://api.assinafy.com.br/v1').replace(/\/$/, '');
  const response = await fetch(`${base}/documents/${documentId}/download/certificated`, { headers: { 'x-api-key': process.env.ASSINAFY_API_KEY } });
  if (!response.ok) throw new Error(`assinafy_download_http_${response.status}`);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, Buffer.from(await response.arrayBuffer()));
}

async function findAssinafySigner(email) {
  for (let page = 1; page <= 100; page += 1) {
    const result = await assinafyRequest('GET', `/accounts/${process.env.ASSINAFY_ACCOUNT_ID}/signers?page=${page}&per-page=100`);
    const signers = result.data || [];
    const found = signers.find((item) => item.email?.toLowerCase() === email.toLowerCase());
    if (found) return found;
    if (signers.length < 100) break;
  }
  return null;
}

async function sendToAssinafy({ pdf, filename, signer, period, establishment, onUploaded }) {
  let signerData = await findAssinafySigner(signer.email);
  if (!signerData) {
    try {
      const created = await assinafyRequest('POST', `/accounts/${process.env.ASSINAFY_ACCOUNT_ID}/signers`, JSON.stringify({ full_name: signer.name, email: signer.email }), { 'content-type': 'application/json' });
      signerData = created.data || created;
    } catch (error) {
      if (error.message !== 'assinafy_http_400') throw error;
      signerData = await findAssinafySigner(signer.email);
      if (!signerData) throw error;
    }
  }
  const form = new FormData(); form.append('file', new Blob([pdf], { type: 'application/pdf' }), filename); form.append('name', filename); form.append('metadata[period]', period);
  const upload = await assinafyRequest('POST', `/accounts/${process.env.ASSINAFY_ACCOUNT_ID}/documents`, form);
  const document = upload.data || upload;
  if (onUploaded) await onUploaded(document.id);
  const assignment = await assinafyRequest('POST', `/documents/${document.id}/assignments`, JSON.stringify({ method: 'virtual', signers: [{ id: signerData.id }], message: `PMOC ${establishment} - competência ${period}` }), { 'content-type': 'application/json' });
  return { documentId: document.id, assignmentId: (assignment.data || assignment).id };
}

async function createMonthlyDossier(companyId, period, { force = false } = {}) {
  const context = await huContext(companyId); const existing = (await pool.query("SELECT * FROM pmoc_dossiers WHERE establishment_id=$1 AND period=$2 AND kind='monthly' ORDER BY revision DESC LIMIT 1", [context.id, period])).rows[0];
  if (!force && !shouldCreateDossier(existing)) return existing;
  const { records, expected } = await periodRows(companyId, context.id, period); const eligibleRecords = completedPmocRecords(records); const conformance = buildConformanceSummary({ expected, records });
  const fields = await pool.query('SELECT f.id, f.label FROM service_checklist_fields f JOIN service_checklist_defs d ON d.id=f.checklist_id WHERE d.company_id=$1', [companyId]);
  const fieldMap = new Map(fields.rows.map((field) => [Number(field.id), field.label]));
  const complete = await completePdf(context.code, period, expected, eligibleRecords, conformance, fieldMap);
  const dir = path.join(storageRoot(), String(companyId), period); fs.mkdirSync(dir, { recursive: true });
  const completePath = path.join(dir, `PMOC_${context.code}_${period}_completo.pdf`); fs.writeFileSync(completePath, complete);
  const revision = existing ? Number(existing.revision) + 1 : 0; const inserted = await pool.query(`INSERT INTO pmoc_dossiers (company_id, establishment_id, period, revision, parent_dossier_id, status, record_ids, record_count, pdf_path, pdf_hash, conformance_pdf_path, conformance_pdf_hash, signer_name, signer_registry, recipient_emails)
    VALUES ($1,$2,$3,$4,$5,'draft',$6,$7,$8,$9,NULL,NULL,$10,$11,$12) RETURNING *`, [companyId, context.id, period, revision, existing?.id || null, eligibleRecords.map((row) => row.id), eligibleRecords.length, completePath, sha256(complete), context.signer_name, context.signer_registry, context.recipients]);
  const dossier = inserted.rows[0]; await pool.query('UPDATE pmoc_records SET dossier_id=COALESCE(dossier_id,$1) WHERE id=ANY($2::bigint[])', [dossier.id, eligibleRecords.map((row) => row.id)]);
  try { const result = await sendToAssinafy({ pdf: complete, filename: path.basename(completePath), signer: { name: context.signer_name, email: context.signer_email }, recipients: context.recipients, period, establishment: context.code }); await pool.query("UPDATE pmoc_dossiers SET status='sent', assinafy_id=$1, assinafy_status='pending_signature' WHERE id=$2", [result.documentId, dossier.id]); await pool.query("INSERT INTO pmoc_signing_events (dossier_id,event_type,payload) VALUES ($1,'sent',$2)", [dossier.id, JSON.stringify(result)]); return { ...dossier, status: 'sent', assinafy_id: result.documentId }; }
  catch (error) { await pool.query("UPDATE pmoc_dossiers SET status='failed', assinafy_status=$1 WHERE id=$2", [error.message, dossier.id]); await pool.query("INSERT INTO pmoc_signing_events (dossier_id,event_type,payload) VALUES ($1,'failed',$2)", [dossier.id, JSON.stringify({ error: error.message })]); throw error; }
}

async function partialSectors(companyId, period, code) {
  const context = await establishmentContext(companyId, code, { requireContacts: false });
  const { records } = await periodRows(companyId, context.id, period);
  return [...new Set(completedPmocRecords(records).map((row) => row.sector?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

async function createPartialDossier(companyId, period, code, sector) {
  const context = await establishmentContext(companyId, code, { requireContacts: false });
  if (!context.signer_name || !context.signer_email) throw new Error('pmoc_signer_required');
  const { records, expected: scheduled } = await periodRows(companyId, context.id, period);
  const eligible = completedPmocRecords(records).filter((row) => !sector || row.sector?.trim() === sector);
  if (!eligible.length) throw new Error('no_completed_records_for_scope');
  const recipients = (await pool.query(`SELECT id,email FROM pmoc_signed_recipients
    WHERE company_id=$1 AND establishment_id=$2 AND active=true AND ($3::text IS NULL OR lower(trim(label))=lower($3)) ORDER BY id`,
  [companyId, context.id, sector])).rows;
  if (!recipients.length) throw new Error(sector ? 'sector_recipient_required' : 'active_recipients_required');
  const completedIds = new Set(eligible.map((record) => String(record.equipment_id)));
  const included = new Map(scheduled.filter((item) => completedIds.has(String(item.equipment_id)) && (!sector || item.sector?.trim() === sector))
    .map((item) => [String(item.equipment_id), item]));
  for (const record of eligible) if (!included.has(String(record.equipment_id))) included.set(String(record.equipment_id), record);
  const expected = [...included.values()];
  const summary = buildConformanceSummary({ expected, records: eligible });
  const fields = await pool.query('SELECT f.id, f.label FROM service_checklist_fields f JOIN service_checklist_defs d ON d.id=f.checklist_id WHERE d.company_id=$1', [companyId]);
  const fieldMap = new Map(fields.rows.map((field) => [Number(field.id), field.label]));
  const pdf = await completePdf(code, period, expected, eligible, summary, fieldMap, { partialLabel: sector || 'TODOS OS SETORES' });
  const client = await pool.connect();
  let dossier;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`pmoc-partial:${context.id}:${period}:${sector || ''}`]);
    const previous = (await client.query(`SELECT id,revision FROM pmoc_dossiers
      WHERE establishment_id=$1 AND period=$2 AND kind='partial' AND sector IS NOT DISTINCT FROM $3::text
      ORDER BY revision DESC LIMIT 1`, [context.id, period, sector])).rows[0];
    dossier = (await client.query(`INSERT INTO pmoc_dossiers
      (company_id,establishment_id,period,kind,sector,revision,parent_dossier_id,status,record_ids,record_count,pdf_hash,signer_name,signer_email,signer_registry,recipient_ids,recipient_emails)
      VALUES ($1,$2,$3,'partial',$4,$5,$6,'draft',$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id,status,period,sector,record_count,revision,created_at`,
    [companyId, context.id, period, sector, previous ? Number(previous.revision) + 1 : 0, previous?.id || null,
      eligible.map((row) => row.id), eligible.length, sha256(pdf), context.signer_name, context.signer_email, context.signer_registry,
      recipients.map((row) => row.id), recipients.map((row) => row.email.toLowerCase())])).rows[0];
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  const dir = path.join(storageRoot(), 'partial', String(companyId), period);
  const pdfPath = path.join(dir, `PMOC_${code}_${period}_parcial_${dossier.id}.pdf`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(pdfPath, pdf, { flag: 'wx' });
    await pool.query('UPDATE pmoc_dossiers SET pdf_path=$1 WHERE id=$2', [pdfPath, dossier.id]);
  } catch (error) {
    await pool.query("UPDATE pmoc_dossiers SET status='failed',assinafy_status=$1 WHERE id=$2", [String(error.message).slice(0, 500), dossier.id]);
    throw error;
  }
  return dossier;
}

async function sendPartialDossier(companyId, dossierId) {
  const dossier = (await pool.query(`SELECT d.*, e.code AS establishment_code
    FROM pmoc_dossiers d JOIN establishments e ON e.id=d.establishment_id
    WHERE d.id=$1 AND d.company_id=$2 AND d.kind='partial'`, [dossierId, companyId])).rows[0];
  if (!dossier) throw new Error('partial_dossier_not_found');
  if (dossier.status !== 'draft') throw new Error('partial_dossier_already_sent');
  if (!dossier.pdf_path || !fs.existsSync(dossier.pdf_path)) throw new Error('partial_pdf_unavailable');
  const pdf = fs.readFileSync(dossier.pdf_path);
  if (sha256(pdf) !== dossier.pdf_hash) throw new Error('partial_pdf_changed');
  const claimed = await pool.query("UPDATE pmoc_dossiers SET status='sending' WHERE id=$1 AND company_id=$2 AND status='draft' RETURNING id", [dossierId, companyId]);
  if (!claimed.rowCount) throw new Error('partial_dossier_already_sent');
  try {
    const result = await sendToAssinafy({ pdf, filename: path.basename(dossier.pdf_path),
      signer: { name: dossier.signer_name, email: dossier.signer_email }, recipients: dossier.recipient_emails,
      period: dossier.period, establishment: `${dossier.establishment_code}${dossier.sector ? ` - ${dossier.sector}` : ''}`,
      onUploaded: (documentId) => pool.query('UPDATE pmoc_dossiers SET assinafy_id=$1 WHERE id=$2', [documentId, dossierId]) });
    await pool.query("UPDATE pmoc_dossiers SET status='sent',assinafy_status='pending_signature' WHERE id=$1 AND status='sending'", [dossierId]);
    await pool.query("INSERT INTO pmoc_signing_events (dossier_id,event_type,payload) VALUES ($1,'sent',$2)", [dossierId, JSON.stringify(result)]);
    return { id: dossierId, status: 'sent' };
  } catch (error) {
    await pool.query("UPDATE pmoc_dossiers SET status='failed',assinafy_status=$1 WHERE id=$2 AND status='sending'", [String(error.message).slice(0, 500), dossierId]);
    await pool.query("INSERT INTO pmoc_signing_events (dossier_id,event_type,payload) VALUES ($1,'failed',$2)", [dossierId, JSON.stringify({ error: error.message })]);
    throw error;
  }
}

async function generatePreview(companyId, period) {
  return generateEstablishmentPreview(companyId, period, 'HU');
}

async function generateEstablishmentPreview(companyId, period, code = 'HU') {
  if (!['HU', 'AEHU'].includes(code)) throw new Error('invalid_establishment_code');
  const context = await establishmentContext(companyId, code, { requireContacts: false });
  const { records, expected: scheduled } = await periodRows(companyId, context.id, period);
  const eligibleRecords = completedPmocRecords(records);
  const completedIds = new Set(eligibleRecords.map((record) => String(record.equipment_id)));
  const expected = scheduled.filter((item) => completedIds.has(String(item.equipment_id)));
  const summary = buildConformanceSummary({ expected, records });
  const fields = await pool.query('SELECT f.id, f.label FROM service_checklist_fields f JOIN service_checklist_defs d ON d.id=f.checklist_id WHERE d.company_id=$1', [companyId]);
  const fieldMap = new Map(fields.rows.map((field) => [Number(field.id), field.label]));
  const complete = await completePdf(context.code, period, expected, eligibleRecords, summary, fieldMap, { demo: true });
  const dir = path.join(storageRoot(), 'preview', String(companyId), period); fs.mkdirSync(dir, { recursive: true });
  const suffix = 'completo';
  const completePath = path.join(dir, `PMOC_${context.code}_${period}_${suffix}.pdf`); fs.writeFileSync(completePath, complete);
  return { period, companyId, establishment: context.code, summary, completePath, filename: path.basename(completePath), pdf: complete };
}

async function handlePmocClosing(request, response, user, url) {
  const allowedOrigins = ['http://localhost:4173', 'http://127.0.0.1:4173'];
  const origin = allowedOrigins.includes(request.headers.origin) ? request.headers.origin : 'http://localhost:4173';
  const corsHeaders = { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' };
  if (url.pathname.startsWith('/pmoc/') && request.method === 'OPTIONS') { response.writeHead(204, corsHeaders); response.end(); return true; }
  const json = (status, body) => { response.writeHead(status, { ...corsHeaders, 'content-type': 'application/json' }); response.end(JSON.stringify(body)); };
  const readBody = async () => { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; };
  if (url.pathname === '/webhooks/assinafy' && request.method === 'POST') {
    const secret = process.env.ASSINAFY_WEBHOOK_SECRET || '';
    const chunks = [];
    let size = 0;
    for await (const chunk of request) { size += chunk.length; if (size > 1024 * 1024) return json(413, { error: 'payload_too_large' }); chunks.push(chunk); }
    const raw = Buffer.concat(chunks);
    if (!verifyAssinafyWebhook(raw, request.headers, secret)) return json(401, { error: 'invalid_webhook_signature' });
    let body; try { body = JSON.parse(raw.toString('utf8') || '{}'); } catch { return json(400, { error: 'invalid_json' }); }
    const data = body.data || body.object || body.payload || body;
    const documentId = data.document_id || data.id || body.document_id || body.id;
    const dossier = (await pool.query('SELECT id, assinafy_id, signed_pdf_path FROM pmoc_dossiers WHERE assinafy_id=$1', [documentId])).rows[0];
    if (dossier) {
      const event = String(body.event || body.type || data.status || 'webhook_received');
      const signed = ['signed', 'document_signed', 'document_ready', 'signer_signed_document'].includes(event.toLowerCase());
      const rejected = ['rejected', 'document_rejected', 'signer_rejected_document'].includes(event.toLowerCase());
      await pool.query("UPDATE pmoc_dossiers SET status=$1, assinafy_status=$2, signed_at=CASE WHEN $1='signed' THEN COALESCE(signed_at,now()) ELSE signed_at END WHERE id=$3", [signed ? 'signed' : (rejected ? 'rejected' : 'sent'), event, dossier.id]);
      if (signed && process.env.ASSINAFY_API_KEY && process.env.ASSINAFY_ACCOUNT_ID) {
        try {
          const target = dossier.signed_pdf_path || path.join(storageRoot(), `signed-${dossier.id}.pdf`);
          if (!dossier.signed_pdf_path || !fs.existsSync(dossier.signed_pdf_path)) await downloadSignedDocument(dossier.assinafy_id, target);
          await pool.query('UPDATE pmoc_dossiers SET signed_pdf_path=$1 WHERE id=$2', [target, dossier.id]);
          await deliverSignedPdfToActiveRecipients(dossier.id);
        } catch (error) { console.error('PMOC_SIGNED_PROCESSING_ERROR', { dossierId: dossier.id, error: error.message }); }
      }
      await pool.query('INSERT INTO pmoc_signing_events (dossier_id,event_type,payload) VALUES ($1,\'webhook_received\',$2)', [dossier.id, JSON.stringify(body)]);
    }
    response.writeHead(204, corsHeaders);
    response.end();
    return true;
  }
  if (!webAdmin(user) || (!fullAdmin(user) && !user.establishmentId)) return json(403, { error: 'forbidden' });
  const scope = fullAdmin(user) ? null : user.establishmentId;
  const defaultCode = scope ? 'AEHU' : 'HU';
  const requestedCode = (value) => String(value || defaultCode);
  if (scope && ['/pmoc/recipients', '/pmoc/monthly-close', '/pmoc/dossiers'].includes(url.pathname)) return json(403, { error: 'forbidden' });
  const mayAccessCode = async (code) => !scope || (code === 'AEHU' && Boolean((await pool.query(
    'SELECT id FROM establishments WHERE id=$1 AND company_id=$2 AND code=$3 AND active=true',
    [scope, user.companyId, code],
  )).rows[0]));
  if (url.pathname === '/pmoc/signed-recipients' && request.method === 'GET') {
    const code = requestedCode(url.searchParams.get('establishment'));
    if (!await mayAccessCode(code)) return json(403, { error: 'forbidden' });
    if (!['HU', 'AEHU'].includes(code)) return json(400, { error: 'invalid_establishment' });
    const result = await pool.query(`SELECT r.id,r.label,r.email,r.active,e.code AS establishment FROM pmoc_signed_recipients r
      JOIN establishments e ON e.id=r.establishment_id WHERE r.company_id=$1 AND e.code=$2 AND ($3::bigint IS NULL OR e.id=$3) ORDER BY r.label`, [user.companyId, code, scope]);
    return json(200, { recipients: result.rows });
  }
  if (url.pathname === '/pmoc/signed-recipients' && request.method === 'PUT') {
    const code = requestedCode(url.searchParams.get('establishment'));
    if (!await mayAccessCode(code)) return json(403, { error: 'forbidden' });
    if (!['HU', 'AEHU'].includes(code)) return json(400, { error: 'invalid_establishment' });
    const { recipients = [] } = await readBody();
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!Array.isArray(recipients) || recipients.some((item) => !String(item.label || '').trim() || !emailPattern.test(String(item.email || '').trim()))) return json(400, { error: 'invalid_signed_recipient' });
    const labels = recipients.map((item) => String(item.label).trim().toLocaleLowerCase('pt-BR'));
    if (new Set(labels).size !== labels.length) return json(400, { error: 'duplicate_recipient_sector' });
    const establishment = (await pool.query('SELECT id FROM establishments WHERE company_id=$1 AND code=$2 AND active=true LIMIT 1', [user.companyId, code])).rows[0];
    if (!establishment || !sameEstablishment(user, establishment.id)) return json(404, { error: 'establishment_not_found' });
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE pmoc_signed_recipients SET active=false,updated_at=now() WHERE company_id=$1 AND establishment_id=$2', [user.companyId, establishment.id]);
      for (const item of recipients) await client.query(`INSERT INTO pmoc_signed_recipients (company_id,establishment_id,label,email,active)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (establishment_id,label) DO UPDATE
        SET email=EXCLUDED.email,active=EXCLUDED.active,updated_at=now()`, [user.companyId, establishment.id, String(item.label).trim(), String(item.email).trim().toLowerCase(), item.active !== false]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
    return json(200, { recipients: (await pool.query(`SELECT id,label,email,active FROM pmoc_signed_recipients WHERE company_id=$1 AND establishment_id=$2 ORDER BY label`, [user.companyId, establishment.id])).rows });
  }
  if (url.pathname === '/pmoc/signed-deliveries' && request.method === 'GET') {
    const code = requestedCode(url.searchParams.get('establishment'));
    if (!await mayAccessCode(code)) return json(403, { error: 'forbidden' });
    if (!['HU', 'AEHU'].includes(code)) return json(400, { error: 'invalid_establishment' });
    const result = await pool.query(`SELECT x.id,x.status,x.attempts,x.sent_at,x.last_error,d.id AS dossier_id,d.period,d.kind,d.sector,e.code AS establishment,r.label,
      CASE WHEN d.kind='partial' THEN d.recipient_emails[array_position(d.recipient_ids,x.recipient_id)] ELSE r.email END AS email
      FROM pmoc_signed_deliveries x JOIN pmoc_dossiers d ON d.id=x.dossier_id
      JOIN establishments e ON e.id=d.establishment_id JOIN pmoc_signed_recipients r ON r.id=x.recipient_id
      WHERE d.company_id=$1 AND e.code=$2 AND ($3::bigint IS NULL OR e.id=$3) ORDER BY d.period DESC,x.updated_at DESC LIMIT 100`, [user.companyId, code, scope]);
    return json(200, { deliveries: result.rows });
  }
  const resendMatch = url.pathname.match(/^\/pmoc\/signed-deliveries\/(\d+)\/resend$/);
  if (resendMatch && request.method === 'POST') {
    const delivery = (await pool.query(`SELECT x.dossier_id,x.recipient_id FROM pmoc_signed_deliveries x
      JOIN pmoc_dossiers d ON d.id=x.dossier_id WHERE x.id=$1 AND d.company_id=$2 AND ($3::bigint IS NULL OR d.establishment_id=$3)`, [resendMatch[1], user.companyId, scope])).rows[0];
    if (!delivery) return json(404, { error: 'delivery_not_found' });
    try { const result = await deliverSignedPdf(delivery.dossier_id, delivery.recipient_id, { force: true }); return json(200, { result }); }
    catch (error) { return json(409, { error: error.message }); }
  }
  if (url.pathname === '/pmoc/partial-sectors' && request.method === 'GET') {
    const code = requestedCode(url.searchParams.get('establishment'));
    if (!await mayAccessCode(code)) return json(403, { error: 'forbidden' });
    const period = url.searchParams.get('period') || previousPeriod();
    if (!['HU', 'AEHU'].includes(code)) return json(400, { error: 'invalid_establishment' });
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return json(400, { error: 'invalid_period' });
    try { return json(200, { sectors: await partialSectors(user.companyId, period, code) }); }
    catch (error) { return json(500, { error: error.message }); }
  }
  if (url.pathname === '/pmoc/partial-dossiers' && request.method === 'POST') {
    const body = await readBody();
    const code = requestedCode(body.establishment);
    if (!await mayAccessCode(code)) return json(403, { error: 'forbidden' });
    const period = String(body.period || '');
    const sector = body.sector == null || body.sector === '' ? null : String(body.sector).trim();
    if (!['HU', 'AEHU'].includes(code)) return json(400, { error: 'invalid_establishment' });
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return json(400, { error: 'invalid_period' });
    if (sector !== null && (!sector || sector.length > 100)) return json(400, { error: 'invalid_sector' });
    try { return json(201, { dossier: await createPartialDossier(user.companyId, period, code, sector) }); }
    catch (error) {
      const expected = ['no_completed_records_for_scope', 'sector_recipient_required', 'active_recipients_required', 'pmoc_signer_required'];
      return json(expected.includes(error.message) ? 409 : error.message.endsWith('_establishment_not_found') ? 404 : 500, { error: error.message });
    }
  }
  if (url.pathname === '/pmoc/partial-dossiers' && request.method === 'GET') {
    const code = requestedCode(url.searchParams.get('establishment'));
    if (!await mayAccessCode(code)) return json(403, { error: 'forbidden' });
    if (!['HU', 'AEHU'].includes(code)) return json(400, { error: 'invalid_establishment' });
    const dossiers = (await pool.query(`SELECT d.id,d.period,d.sector,d.status,d.record_count,d.revision,d.assinafy_status,d.signed_at,d.created_at,
      d.signed_pdf_path IS NOT NULL AS has_signed_pdf
      FROM pmoc_dossiers d JOIN establishments e ON e.id=d.establishment_id
      WHERE d.company_id=$1 AND d.kind='partial' AND e.code=$2 AND ($3::bigint IS NULL OR e.id=$3) ORDER BY d.created_at DESC,d.id DESC LIMIT 100`, [user.companyId, code, scope])).rows;
    return json(200, { dossiers });
  }
  const partialDeleteMatch = url.pathname.match(/^\/pmoc\/partial-dossiers\/(\d+)$/);
  if (partialDeleteMatch && request.method === 'DELETE') {
    const dossier = (await pool.query(`SELECT id,status,assinafy_id,pdf_path,signed_pdf_path FROM pmoc_dossiers
      WHERE id=$1 AND company_id=$2 AND kind='partial' AND ($3::bigint IS NULL OR establishment_id=$3)`, [partialDeleteMatch[1], user.companyId, scope])).rows[0];
    if (!dossier) return json(404, { error: 'partial_dossier_not_found' });
    if (dossier.status !== 'failed') return json(409, { error: 'partial_dossier_not_failed' });
    if (dossier.assinafy_id) {
      try { await assinafyRequest('DELETE', `/documents/${encodeURIComponent(dossier.assinafy_id)}`); }
      catch (error) { if (error.message !== 'assinafy_http_404') return json(502, { error: error.message }); }
    }
    await pool.query("DELETE FROM pmoc_dossiers WHERE id=$1 AND company_id=$2 AND kind='partial' AND status='failed'", [dossier.id, user.companyId]);
    for (const file of [dossier.pdf_path, dossier.signed_pdf_path]) if (file) fs.rmSync(file, { force: true });
    return json(200, { deleted: true });
  }
  const partialPdfMatch = url.pathname.match(/^\/pmoc\/partial-dossiers\/(\d+)\/pdf$/);
  if (partialPdfMatch && request.method === 'GET') {
    const dossier = (await pool.query("SELECT pdf_path,pdf_hash,signed_pdf_path,status FROM pmoc_dossiers WHERE id=$1 AND company_id=$2 AND kind='partial' AND ($3::bigint IS NULL OR establishment_id=$3)", [partialPdfMatch[1], user.companyId, scope])).rows[0];
    if (!dossier) return json(404, { error: 'partial_dossier_not_found' });
    const signed = url.searchParams.get('signed') === 'true';
    const file = signed ? dossier.signed_pdf_path : dossier.pdf_path;
    if (signed && dossier.status !== 'signed') return json(409, { error: 'partial_pdf_not_signed' });
    if (!file || !fs.existsSync(file)) return json(404, { error: 'partial_pdf_unavailable' });
    const pdf = fs.readFileSync(file);
    if (!signed && sha256(pdf) !== dossier.pdf_hash) return json(409, { error: 'partial_pdf_changed' });
    response.writeHead(200, { ...corsHeaders, 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${path.basename(file)}"`, 'cache-control': 'private, no-store' });
    response.end(pdf);
    return true;
  }
  const partialSendMatch = url.pathname.match(/^\/pmoc\/partial-dossiers\/(\d+)\/send$/);
  if (partialSendMatch && request.method === 'POST') {
    if (scope) {
      const dossier = (await pool.query("SELECT id FROM pmoc_dossiers WHERE id=$1 AND company_id=$2 AND establishment_id=$3 AND kind='partial'", [partialSendMatch[1], user.companyId, scope])).rows[0];
      if (!dossier) return json(404, { error: 'partial_dossier_not_found' });
    }
    try { return json(200, { dossier: await sendPartialDossier(user.companyId, partialSendMatch[1]) }); }
    catch (error) {
      const conflict = ['partial_dossier_already_sent', 'partial_pdf_changed', 'partial_pdf_unavailable'];
      return json(error.message === 'partial_dossier_not_found' ? 404 : conflict.includes(error.message) ? 409 : 502, { error: error.message });
    }
  }
  if (request.method === 'GET' && url.pathname === '/pmoc/preview') {
    const code = requestedCode(url.searchParams.get('establishment'));
    if (!await mayAccessCode(code)) return json(403, { error: 'forbidden' });
    const period = url.searchParams.get('period') || previousPeriod();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return json(400, { error: 'invalid_period' });
    try {
      const preview = await generateEstablishmentPreview(user.companyId, period, code);
      response.writeHead(200, { ...corsHeaders, 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${preview.filename}"`, 'access-control-expose-headers': 'x-pmoc-expected, x-pmoc-executed, x-pmoc-pending, x-pmoc-incomplete', 'x-pmoc-expected': String(preview.summary.totals.expected), 'x-pmoc-executed': String(preview.summary.totals.executed), 'x-pmoc-pending': String(preview.summary.totals.pending), 'x-pmoc-incomplete': String(preview.summary.totals.incomplete) });
      response.end(preview.pdf);
      return true;
    } catch (error) {
      console.error('PMOC_PREVIEW_FAILED', { companyId: user.companyId, establishment: code, period, error: error.message });
      const missingEstablishment = ['hu_establishment_not_found', 'aehu_establishment_not_found'].includes(error.message);
      return json(missingEstablishment ? 404 : 500, { error: error.message });
    }
  }
  if (request.method === 'GET' && url.pathname === '/pmoc/recipients') return json(200, { recipients: (await pool.query(`SELECT r.id, r.label, r.email, r.active FROM pmoc_dossier_recipients r JOIN establishments e ON e.id=r.establishment_id WHERE r.company_id=$1 AND e.code='HU' ORDER BY r.id`, [user.companyId])).rows });
  if (request.method === 'PUT' && url.pathname === '/pmoc/recipients') { const body = await readBody(); const recipients = Array.isArray(body.recipients) ? body.recipients : []; if (recipients.some((item) => !String(item.email || '').trim().includes('@'))) return json(400, { error: 'invalid_recipient_email' }); const hu = await pool.query("SELECT id FROM establishments WHERE company_id=$1 AND code='HU' AND active=true LIMIT 1", [user.companyId]); if (!hu.rows[0]) return json(404, { error: 'hu_establishment_not_found' }); const client = await pool.connect(); try { await client.query('BEGIN'); await client.query('UPDATE pmoc_dossier_recipients SET active=false WHERE company_id=$1 AND establishment_id=$2', [user.companyId, hu.rows[0].id]); for (const item of recipients) { const email = String(item.email).trim().toLowerCase(); await client.query(`INSERT INTO pmoc_dossier_recipients (company_id, establishment_id, label, email, active) VALUES ($1,$2,$3,$4,true) ON CONFLICT (establishment_id,email) DO UPDATE SET label=EXCLUDED.label, active=true`, [user.companyId, hu.rows[0].id, String(item.label || email).trim(), email]); } await client.query('COMMIT'); return json(200, { recipients: (await pool.query('SELECT id,label,email,active FROM pmoc_dossier_recipients WHERE company_id=$1 AND establishment_id=$2 AND active=true ORDER BY id', [user.companyId, hu.rows[0].id])).rows }); } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); } }
  if (request.method === 'POST' && url.pathname === '/pmoc/monthly-close') { const period = /^\d{4}-\d{2}$/.test(url.searchParams.get('period') || '') ? url.searchParams.get('period') : previousPeriod(); return json(200, await createMonthlyDossier(user.companyId, period, { force: url.searchParams.get('force') === 'true' })); }
  if (request.method === 'GET' && url.pathname === '/pmoc/dossiers') return json(200, { dossiers: (await pool.query('SELECT * FROM pmoc_dossiers WHERE company_id=$1 ORDER BY period DESC, revision DESC', [user.companyId])).rows });
  return false;
}

module.exports = { previousPeriod, buildConformanceSummary, dossierFilename, shouldCreateDossier, equipmentSections, completePdf, createMonthlyDossier, generatePreview, generateEstablishmentPreview, handlePmocClosing };
