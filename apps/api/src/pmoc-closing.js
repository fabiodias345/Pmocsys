const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const PDFDocument = require('pdfkit');
const { pool } = require('./db');

const serviceLabels = {
  filter_cleaning: 'Limpeza de filtros', hygienization: 'Higienização', condenser_cleaning: 'Limpeza de condensadora',
  corrective: 'Corretiva', duct: 'Duto', exhaust: 'Exaustão', air_quality: 'Qualidade do ar', movement: 'Movimentação', pressure: 'Pressão',
};
const storageRoot = () => process.env.PMOC_STORAGE_DIR || path.join(process.cwd(), 'output', 'pmoc');
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

function previousPeriod(date = new Date().toISOString().slice(0, 10)) {
  const [year, month] = date.slice(0, 7).split('-').map(Number);
  const previous = new Date(Date.UTC(year, month - 2, 1));
  return `${previous.getUTCFullYear()}-${String(previous.getUTCMonth() + 1).padStart(2, '0')}`;
}

function buildConformanceSummary({ expected = [], records = [] }) {
  const expectedIds = new Set(expected.map((row) => String(row.equipmentId || row.equipment_id)));
  const executedIds = new Set(records.map((row) => String(row.equipment_id)).filter((id) => expectedIds.has(id)));
  const incomplete = records.filter((row) => !row.has_checklist || !row.has_photos || !row.has_signature || !row.has_gps);
  return { totals: { expected: expectedIds.size, executed: executedIds.size, pending: Math.max(0, expectedIds.size - executedIds.size), incomplete: incomplete.length }, pendingEquipmentIds: [...expectedIds].filter((id) => !executedIds.has(id)).map(Number), incompleteEquipmentIds: incomplete.map((row) => Number(row.equipment_id)) };
}

function dossierFilename(code, period, type) {
  return `PMOC_${code}_${period}_${type === 'technical' ? 'tecnico' : 'conformidades'}.pdf`;
}

function shouldCreateDossier(dossier) { return !dossier || !['sent', 'signed'].includes(dossier.status); }
function pdfBuffer(title, period, rows, footer) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4', bufferPages: true }); const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.fontSize(18).fillColor('#145f4b').text('PMOCSYS'); doc.fontSize(14).fillColor('#162b25').text(title);
    doc.fontSize(9).fillColor('#555').text(`Competência: ${period} | Gerado em: ${new Date().toLocaleString('pt-BR')}`); doc.moveDown();
    rows.forEach((row) => { doc.fontSize(8).fillColor('#222').text(row); });
    if (footer) { doc.moveDown(); doc.fontSize(10).fillColor('#162b25').text(footer); }
    const range = doc.bufferedPageRange(); for (let i = range.start; i < range.start + range.count; i += 1) { doc.switchToPage(i); doc.fontSize(8).fillColor('#666').text(`PMOCSYS | Página ${i + 1} de ${range.count}`, 36, 790, { align: 'center', width: 523 }); }
    doc.end();
  });
}

function imageBuffer(value) {
  const source = typeof value === 'string' ? value : value?.data || value?.base64 || value?.uri;
  if (!source) return null;
  try { return Buffer.from(source.replace(/^data:[^;]+;base64,/, ''), 'base64'); } catch (error) { return null; }
}
function displayAnswer(value) {
  if (value == null || value === '') return '-';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 180 || text.startsWith('data:image/') ? 'Foto/evidência anexada' : text;
}

function completePdf(period, records, summary, fieldMap = new Map()) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 42, size: 'A4', bufferPages: true }); const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks)));
    const grouped = new Map(); records.forEach((record) => { const key = String(record.equipment_id); grouped.set(key, [...(grouped.get(key) || []), record]); });
    doc.fillColor('#145f4b').fontSize(22).text('PMOCSYS'); doc.fillColor('#162b25').fontSize(17).text('Relatório mensal do PMOC'); doc.fillColor('#555').fontSize(9).text(`HU | Competência ${period} | Documento de demonstração`); doc.moveDown();
    doc.fillColor('#222').fontSize(10).text(`Máquinas previstas: ${summary.totals.expected} | Executadas: ${summary.totals.executed} | Pendentes: ${summary.totals.pending}`); doc.moveDown(1.5);
    for (const machineRecords of grouped.values()) {
      const first = machineRecords[0]; doc.addPage(); doc.fillColor('#145f4b').fontSize(15).text(`Máquina ${first.tag || '-'}  |  QR Code ${first.qr_code || '-'}`); doc.fillColor('#222').fontSize(9).text(`Equipamento: ${first.equipment_id} | Local: ${first.location || '-'} | Setor: ${first.sector || '-'}`); doc.moveDown();
      machineRecords.forEach((record, index) => {
        const details = record.details || {}; doc.fillColor('#162b25').fontSize(12).text(`${index + 1}. ${serviceLabels[record.record_type] || record.record_type}`); doc.fillColor('#222').fontSize(9).text(`Data: ${new Date(record.performed_at).toLocaleString('pt-BR')} | Técnico: ${record.performed_by || '-'}`); doc.text(`Equipe: ${details.team_name || '-'} | Responsável no local: ${details.responsible?.name || details.responsible?.fullName || details.responsible || '-'}`); doc.text(`Início: ${details.startedAt || '-'} | Conclusão: ${details.completedAt || '-'}`); if (details.gps) doc.text(`GPS: ${JSON.stringify(details.gps)}`); if (details.notes) doc.text(`Observações: ${details.notes}`); doc.moveDown(0.4);
        if (Array.isArray(details.checklistAnswers) && details.checklistAnswers.length) { doc.fillColor('#145f4b').fontSize(10).text('Checklist'); doc.fillColor('#222').fontSize(8); details.checklistAnswers.forEach((answer) => doc.text(`${answer.label || fieldMap.get(Number(answer.fieldId)) || `Campo ${answer.fieldId || '-'}`}: ${displayAnswer(answer.value)}`)); doc.moveDown(0.4); }
        const photos = Array.isArray(details.photos) ? details.photos : []; if (photos.length) { doc.fillColor('#145f4b').fontSize(10).text(`Fotos e evidências (${photos.length})`); photos.forEach((photo, photoIndex) => { const image = imageBuffer(photo); if (image) { try { doc.image(image, { fit: [220, 150], align: 'left' }); doc.moveDown(0.2); } catch (error) { doc.fillColor('#8a5a00').fontSize(8).text(`Foto ${photoIndex + 1}: arquivo não pôde ser incorporado`); } } else doc.fillColor('#222').fontSize(8).text(`Foto ${photoIndex + 1}: evidência registrada`); }); }
        const signature = imageBuffer(details.signature); doc.fillColor('#145f4b').fontSize(10).text('Assinatura da execução'); if (signature) { try { doc.image(signature, { fit: [180, 80], align: 'left' }); } catch (error) { doc.fillColor('#222').fontSize(8).text('Assinatura registrada no sistema.'); } } else doc.fillColor('#222').fontSize(8).text(details.signature ? 'Assinatura registrada no sistema.' : 'Assinatura não localizada.'); doc.moveDown();
      });
    }
    doc.addPage().fillColor('#145f4b').fontSize(16).text('Conformidades e pendências'); doc.fillColor('#222').fontSize(10).moveDown(); doc.text(`Máquinas previstas: ${summary.totals.expected}`); doc.text(`Máquinas com execução registrada: ${summary.totals.executed}`); doc.text(`Máquinas pendentes: ${summary.totals.pending}`); doc.text(`Execuções com evidência incompleta: ${summary.totals.incomplete}`); doc.moveDown(); doc.text(summary.pendingEquipmentIds.length ? `Equipamentos pendentes: ${summary.pendingEquipmentIds.join(', ')}` : 'Não há máquinas pendentes na competência.'); doc.moveDown(); doc.text('Este relatório reúne os registros disponíveis no sistema na data da geração e deve ser revisado pelo responsável técnico antes da assinatura.');
    const range = doc.bufferedPageRange(); for (let i = range.start; i < range.start + range.count; i += 1) { doc.switchToPage(i); doc.fillColor('#666').fontSize(8).text(`PMOCSYS | Página ${i + 1} de ${range.count}`, 42, 790, { align: 'center', width: 511 }); } doc.end();
  });
}

async function huContext(companyId, { requireContacts = true } = {}) {
  const result = await pool.query(`SELECT e.id, e.code, c.pmoc_signer_name AS signer_name, c.pmoc_signer_email AS signer_email, c.pmoc_signer_registry AS signer_registry
    FROM establishments e JOIN companies c ON c.id=e.company_id WHERE e.company_id=$1 AND e.code='HU' AND e.active=true LIMIT 1`, [companyId]);
  if (!result.rows[0]) throw new Error('hu_establishment_not_found');
  let configured = { rows: [] };
  try { configured = await pool.query('SELECT email FROM pmoc_dossier_recipients WHERE company_id=$1 AND establishment_id=$2 AND active=true ORDER BY id', [companyId, result.rows[0].id]); } catch (error) { if (error.code !== '42P01') throw error; }
  const recipients = configured.rows.length ? configured.rows.map((row) => row.email.toLowerCase()) : String(process.env.PMOC_HU_RECIPIENT_EMAILS || '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (requireContacts && !result.rows[0].signer_email) throw new Error('pmoc_signer_email_required');
  if (requireContacts && !recipients.length) throw new Error('pmoc_recipient_emails_required');
  return { ...result.rows[0], recipients };
}

async function periodRows(companyId, establishmentId, period) {
  const [records, expected] = await Promise.all([
    pool.query(`SELECT r.id, r.equipment_id, r.record_type, r.performed_at, r.performed_by, r.details, eq.tag, eq.qr_code, eq.location, eq.sector,
      (r.details ? 'checklistAnswers' OR r.details ? 'checklist') AS has_checklist, (r.details ? 'photos') AS has_photos,
      (r.details ? 'signature') AS has_signature, (r.details ? 'gps') AS has_gps
      FROM pmoc_records r JOIN equipment eq ON eq.id=r.equipment_id
      WHERE r.company_id=$1 AND r.establishment_id=$2 AND to_char(r.performed_at,'YYYY-MM')=$3 ORDER BY eq.tag, r.performed_at`, [companyId, establishmentId, period]),
    pool.query(`SELECT DISTINCT ag.equipment_id, eq.tag, eq.qr_code, eq.location, eq.sector
      FROM agenda_services ag JOIN equipment eq ON eq.id=ag.equipment_id
      WHERE COALESCE(eq.establishment_id, (SELECT establishment_id FROM units WHERE id=eq.unit_id))=$1
        AND to_char(ag.scheduled_for,'YYYY-MM')=$2 AND ag.status <> 'cancelled'
      UNION SELECT DISTINCT o.equipment_id, eq.tag, eq.qr_code, eq.location, eq.sector
      FROM service_orders o JOIN equipment eq ON eq.id=o.equipment_id
      WHERE o.establishment_id=$1 AND to_char(COALESCE(o.scheduled_for,o.request_date),'YYYY-MM')=$2 AND o.status <> 'cancelled'`, [establishmentId, period]),
  ]);
  return { records: records.rows, expected: expected.rows };
}

async function assinafyRequest(method, endpoint, body, headers = {}) {
  const base = (process.env.ASSINAFY_API_URL || 'https://api.assinafy.com.br/v1').replace(/\/$/, '');
  if (!process.env.ASSINAFY_API_KEY || !process.env.ASSINAFY_ACCOUNT_ID) throw new Error('assinafy_not_configured');
  const response = await fetch(`${base}${endpoint}`, { method, headers: { 'x-api-key': process.env.ASSINAFY_API_KEY, ...headers }, body });
  if (!response.ok) throw new Error(`assinafy_http_${response.status}`);
  return response.json();
}

async function downloadSignedDocument(documentId, targetPath) {
  const base = (process.env.ASSINAFY_API_URL || 'https://api.assinafy.com.br/v1').replace(/\/$/, '');
  const response = await fetch(`${base}/accounts/${process.env.ASSINAFY_ACCOUNT_ID}/documents/${documentId}/download/certificated`, { headers: { 'x-api-key': process.env.ASSINAFY_API_KEY } });
  if (!response.ok) throw new Error(`assinafy_download_http_${response.status}`);
  fs.writeFileSync(targetPath, Buffer.from(await response.arrayBuffer()));
}

async function sendToAssinafy({ pdf, filename, signer, recipients, period }) {
  const form = new FormData(); form.append('file', new Blob([pdf], { type: 'application/pdf' }), filename); form.append('name', filename); form.append('metadata[period]', period);
  const upload = await assinafyRequest('POST', `/accounts/${process.env.ASSINAFY_ACCOUNT_ID}/documents`, form);
  const document = upload.data || upload;
  const signerResponse = await assinafyRequest('POST', `/accounts/${process.env.ASSINAFY_ACCOUNT_ID}/signers`, JSON.stringify({ full_name: signer.name, email: signer.email }), { 'content-type': 'application/json' });
  const signerData = signerResponse.data || signerResponse;
  const copies = [];
  for (const email of recipients) {
    const copy = await assinafyRequest('POST', `/accounts/${process.env.ASSINAFY_ACCOUNT_ID}/signers`, JSON.stringify({ full_name: email, email }), { 'content-type': 'application/json' });
    copies.push((copy.data || copy).id);
  }
  const assignment = await assinafyRequest('POST', `/accounts/${process.env.ASSINAFY_ACCOUNT_ID}/documents/${document.id}/assignments`, JSON.stringify({ method: 'virtual', signers: [{ id: signerData.id }], copy_receivers: copies, message: `PMOC HU - competência ${period}` }), { 'content-type': 'application/json' });
  return { documentId: document.id, assignmentId: (assignment.data || assignment).id };
}

async function createMonthlyDossier(companyId, period, { force = false } = {}) {
  const context = await huContext(companyId); const existing = (await pool.query('SELECT * FROM pmoc_dossiers WHERE establishment_id=$1 AND period=$2 ORDER BY revision DESC LIMIT 1', [context.id, period])).rows[0];
  if (!force && !shouldCreateDossier(existing)) return existing;
  const { records, expected } = await periodRows(companyId, context.id, period); const conformance = buildConformanceSummary({ expected, records });
  const technicalRows = records.map((row) => `${row.tag || '-'} | ${row.qr_code || '-'} | ${row.location || '-'} | ${serviceLabels[row.record_type] || row.record_type} | ${new Date(row.performed_at).toLocaleDateString('pt-BR')} | ${row.performed_by || '-'}`);
  const technicalContent = technicalRows.length ? technicalRows : ['Nenhuma execução registrada na competência.'];
  const technical = await pdfBuffer('Relatório técnico mensal do PMOC', period, technicalContent, `Máquinas executadas: ${conformance.totals.executed}`);
  const pending = conformance.pendingEquipmentIds.length ? conformance.pendingEquipmentIds.join(', ') : 'Nenhuma';
  const conformancePdf = await pdfBuffer('Relatório de conformidades e pendências', period, [`Previstas: ${conformance.totals.expected}`, `Executadas: ${conformance.totals.executed}`, `Pendentes: ${conformance.totals.pending}`, `Com evidência incompleta: ${conformance.totals.incomplete}`, `Máquinas pendentes: ${pending}`], 'As pendências permanecem registradas para acompanhamento administrativo.');
  const packagePdf = await pdfBuffer('Pacote mensal do PMOC para assinatura', period, [...technicalContent, '', 'RELATÓRIO DE CONFORMIDADES', `Previstas: ${conformance.totals.expected}`, `Executadas: ${conformance.totals.executed}`, `Pendentes: ${conformance.totals.pending}`, `Com evidência incompleta: ${conformance.totals.incomplete}`], 'Assinatura do engenheiro responsável.');
  const dir = path.join(storageRoot(), String(companyId), period); fs.mkdirSync(dir, { recursive: true });
  const technicalPath = path.join(dir, dossierFilename(context.code, period, 'technical')); const conformancePath = path.join(dir, dossierFilename(context.code, period, 'conformance')); fs.writeFileSync(technicalPath, technical); fs.writeFileSync(conformancePath, conformancePdf);
  const revision = existing ? Number(existing.revision) + 1 : 0; const inserted = await pool.query(`INSERT INTO pmoc_dossiers (company_id, establishment_id, period, revision, parent_dossier_id, status, record_ids, record_count, pdf_path, pdf_hash, conformance_pdf_path, conformance_pdf_hash, signer_name, signer_registry, recipient_emails)
    VALUES ($1,$2,$3,$4,$5,'draft',$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`, [companyId, context.id, period, revision, existing?.id || null, records.map((row) => row.id), records.length, technicalPath, sha256(technical), conformancePath, sha256(conformancePdf), context.signer_name, context.signer_registry, context.recipients]);
  const dossier = inserted.rows[0]; await pool.query('UPDATE pmoc_records SET dossier_id=COALESCE(dossier_id,$1) WHERE id=ANY($2::bigint[])', [dossier.id, records.map((row) => row.id)]);
  try { const result = await sendToAssinafy({ pdf: packagePdf, filename: `PMOC_HU_${period}_pacote.pdf`, signer: { name: context.signer_name, email: context.signer_email }, recipients: context.recipients, period }); await pool.query("UPDATE pmoc_dossiers SET status='sent', assinafy_id=$1, assinafy_status='pending_signature' WHERE id=$2", [result.documentId, dossier.id]); await pool.query("INSERT INTO pmoc_signing_events (dossier_id,event_type,payload) VALUES ($1,'sent',$2)", [dossier.id, JSON.stringify(result)]); return { ...dossier, status: 'sent', assinafy_id: result.documentId }; }
  catch (error) { await pool.query("UPDATE pmoc_dossiers SET status='failed', assinafy_status=$1 WHERE id=$2", [error.message, dossier.id]); await pool.query("INSERT INTO pmoc_signing_events (dossier_id,event_type,payload) VALUES ($1,'failed',$2)", [dossier.id, JSON.stringify({ error: error.message })]); throw error; }
}

async function generatePreview(companyId, period) {
  const context = await huContext(companyId, { requireContacts: false }); const { records, expected } = await periodRows(companyId, context.id, period); const summary = buildConformanceSummary({ expected, records }); const fields = await pool.query('SELECT f.id, f.label FROM service_checklist_fields f JOIN service_checklist_defs d ON d.id=f.checklist_id WHERE d.company_id=$1', [companyId]); const fieldMap = new Map(fields.rows.map((field) => [Number(field.id), field.label]));
  const rows = records.map((row) => `${row.tag || '-'} | ${row.qr_code || '-'} | ${row.location || '-'} | ${serviceLabels[row.record_type] || row.record_type} | ${new Date(row.performed_at).toLocaleDateString('pt-BR')} | ${row.performed_by || '-'}`);
  const complete = await completePdf(period, records, summary, fieldMap);
  const dir = path.join(storageRoot(), 'preview', String(companyId), period); fs.mkdirSync(dir, { recursive: true });
  const completePath = path.join(dir, `PMOC_${context.code}_${period}_completo.pdf`); fs.writeFileSync(completePath, complete);
  return { period, companyId, establishment: context.code, summary, completePath };
}

async function handlePmocClosing(request, response, user, url) {
  const json = (status, body) => { response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': 'http://localhost:4173' }); response.end(JSON.stringify(body)); };
  const readBody = async () => { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; };
  if (url.pathname === '/webhooks/assinafy' && request.method === 'POST') { let raw = ''; for await (const chunk of request) raw += chunk; const body = JSON.parse(raw || '{}'); const data = body.data || body; const dossier = (await pool.query('SELECT id, assinafy_id, signed_pdf_path FROM pmoc_dossiers WHERE assinafy_id=$1', [data.document_id || data.id])).rows[0]; if (dossier) { const event = String(body.event || body.type || data.status || 'webhook_received'); const signed = ['signed','document_signed','signer_signed_document'].includes(event); const rejected = ['rejected','document_rejected','signer_rejected_document'].includes(event); await pool.query('UPDATE pmoc_dossiers SET status=$1, assinafy_status=$2, signed_at=CASE WHEN $1=\'signed\' THEN now() ELSE signed_at END WHERE id=$3', [signed ? 'signed' : (rejected ? 'rejected' : 'sent'), event, dossier.id]); if (signed && process.env.ASSINAFY_API_KEY && process.env.ASSINAFY_ACCOUNT_ID) { try { const target = dossier.signed_pdf_path || path.join(storageRoot(), `signed-${dossier.id}.pdf`); await downloadSignedDocument(dossier.assinafy_id, target); await pool.query('UPDATE pmoc_dossiers SET signed_pdf_path=$1 WHERE id=$2', [target, dossier.id]); } catch (error) { console.error('PMOC_SIGNED_DOWNLOAD_ERROR', error.message); } } await pool.query('INSERT INTO pmoc_signing_events (dossier_id,event_type,payload) VALUES ($1,\'webhook_received\',$2)', [dossier.id, JSON.stringify(body)]); } return json(204, {}); }
  if (!user || !['admin', 'admin_technical'].includes(user.role)) return json(403, { error: 'forbidden' });
  if (request.method === 'GET' && url.pathname === '/pmoc/recipients') return json(200, { recipients: (await pool.query(`SELECT r.id, r.label, r.email, r.active FROM pmoc_dossier_recipients r JOIN establishments e ON e.id=r.establishment_id WHERE r.company_id=$1 AND e.code='HU' ORDER BY r.id`, [user.companyId])).rows });
  if (request.method === 'PUT' && url.pathname === '/pmoc/recipients') { const body = await readBody(); const recipients = Array.isArray(body.recipients) ? body.recipients : []; if (recipients.some((item) => !String(item.email || '').trim().includes('@'))) return json(400, { error: 'invalid_recipient_email' }); const hu = await pool.query("SELECT id FROM establishments WHERE company_id=$1 AND code='HU' AND active=true LIMIT 1", [user.companyId]); if (!hu.rows[0]) return json(404, { error: 'hu_establishment_not_found' }); const client = await pool.connect(); try { await client.query('BEGIN'); await client.query('UPDATE pmoc_dossier_recipients SET active=false WHERE company_id=$1 AND establishment_id=$2', [user.companyId, hu.rows[0].id]); for (const item of recipients) { const email = String(item.email).trim().toLowerCase(); await client.query(`INSERT INTO pmoc_dossier_recipients (company_id, establishment_id, label, email, active) VALUES ($1,$2,$3,$4,true) ON CONFLICT (establishment_id,email) DO UPDATE SET label=EXCLUDED.label, active=true`, [user.companyId, hu.rows[0].id, String(item.label || email).trim(), email]); } await client.query('COMMIT'); return json(200, { recipients: (await pool.query('SELECT id,label,email,active FROM pmoc_dossier_recipients WHERE company_id=$1 AND establishment_id=$2 AND active=true ORDER BY id', [user.companyId, hu.rows[0].id])).rows }); } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); } }
  if (request.method === 'POST' && url.pathname === '/pmoc/monthly-close') { const period = /^\d{4}-\d{2}$/.test(url.searchParams.get('period') || '') ? url.searchParams.get('period') : previousPeriod(); return json(200, await createMonthlyDossier(user.companyId, period, { force: url.searchParams.get('force') === 'true' })); }
  if (request.method === 'GET' && url.pathname === '/pmoc/dossiers') return json(200, { dossiers: (await pool.query('SELECT * FROM pmoc_dossiers WHERE company_id=$1 ORDER BY period DESC, revision DESC', [user.companyId])).rows });
  return false;
}

module.exports = { previousPeriod, buildConformanceSummary, dossierFilename, shouldCreateDossier, createMonthlyDossier, generatePreview, handlePmocClosing };
