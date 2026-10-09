const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const PDFDocument = require('pdfkit');
const { pool } = require('./db');
const { hasCompleteEvidence, completedPmocRecords } = require('./pmoc-eligibility');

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

function completePdf(establishmentCode, period, expected, records, summary, fieldMap = new Map(), { demo = false } = {}) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 34, size: 'A4', bufferPages: true }); const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk)); doc.on('end', () => resolve(Buffer.concat(chunks)));
    const groups = equipmentSections(expected, records);
    doc.rect(0, 0, 595, 12).fill('#0b4c52');
    doc.fillColor('#0b4c52').font('Helvetica-Bold').fontSize(20).text('PMOCSYS', 40, 34);
    doc.fillColor('#183a42').fontSize(17).text('Relatório mensal de manutenção', 40, 63);
    doc.fillColor('#49666b').font('Helvetica').fontSize(10).text(`Estabelecimento ${establishmentCode}  |  Competência ${period}`, 40, 91);
    if (demo) doc.fillColor('#a45c00').font('Helvetica-Bold').fontSize(9).text('DEMONSTRAÇÃO - NÃO OFICIAL', 360, 40, { width: 195, align: 'right' });
    doc.moveTo(40, 116).lineTo(555, 116).lineWidth(1).strokeColor('#c9ddda').stroke();
    doc.roundedRect(40, 134, 515, 82, 8).fill('#eff7f4');
    doc.fillColor('#49666b').font('Helvetica-Bold').fontSize(9).text('RESUMO DA COMPETÊNCIA', 54, 146);
    [['PREVISTAS', summary.totals.expected], ['EXECUTADAS', summary.totals.executed], ['PENDENTES', summary.totals.pending], ['INCOMPLETAS', summary.totals.incomplete]].forEach(([label, value], index) => {
      const x = 54 + index * 122;
      doc.fillColor('#49666b').font('Helvetica-Bold').fontSize(8).text(label, x, 166, { width: 112 });
      doc.fillColor('#0b4c52').fontSize(15).text(String(value), x, 181, { width: 112 });
    });
    doc.fillColor('#0b4c52').font('Helvetica-Bold').fontSize(11).text('UNIDADES INCLUÍDAS', 40, 239);
    groups.forEach((group, index) => {
      const y = 260 + index * 30;
      doc.roundedRect(40, y, 515, 25, 4).fill(index % 2 ? '#f6faf9' : '#eaf3f1');
      doc.fillColor('#243c43').font('Helvetica').fontSize(9).text(`${group.location} / ${group.sector}`, 50, y + 8, { width: 390 });
      doc.fillColor('#0b4c52').font('Helvetica-Bold').fontSize(9).text(`${group.machines.length} máquina(s)`, 440, y + 8, { width: 105, align: 'right' });
    });
    for (const group of groups) {
      for (const machine of group.machines) {
        doc.addPage({ margin: 0 });
        const left = 40; const width = 515; let y = 30;
        const bottom = 790;
        let continuation = 0;
        const drawHeader = (continued = false) => {
          doc.rect(0, 0, 595, 12).fill('#0b4c52');
          doc.roundedRect(left, 30, width, 86, 9).fill('#0b4c52');
          doc.fillColor('#b8dfd7').font('Helvetica-Bold').fontSize(9).text(continued ? 'FICHA DE MANUTENCAO - CONTINUACAO' : 'FICHA INDIVIDUAL DE MANUTENCAO', left + 16, 44);
          doc.fillColor('#fff').fontSize(18).text(machine.tag || `Equipamento ${machine.equipment_id}`, left + 16, 62, { width: 330 });
          doc.fillColor('#e0efed').font('Helvetica').fontSize(9).text(`${group.location} / ${group.sector}  |  ${establishmentCode}  |  ${period}`, left + 16, 91, { width: width - 32 });
          if (continued) doc.fillColor('#e0efed').fontSize(9).text(`Continuação ${continuation}`, left + width - 125, 48, { width: 108, align: 'right' });
          y = 132;
        };
        drawHeader();
        const addContinuationPage = () => {
          continuation += 1;
          doc.addPage({ margin: 0 });
          drawHeader(true);
        };
        const ensureSpace = (height) => {
          if (y + height > bottom) { addContinuationPage(); return true; }
          return false;
        };
        const section = (title) => {
          ensureSpace(30);
          doc.roundedRect(left, y, width, 23, 4).fill('#eaf3f1');
          doc.fillColor('#0b4c52').font('Helvetica-Bold').fontSize(10).text(title.toUpperCase(), left + 10, y + 6, { width: width - 20 });
          y += 30;
        };
        const line = (value, size = 8, color = '#222', gap = 4) => {
          const text = String(value ?? '-').replace(/\s+/g, ' ');
          doc.font('Helvetica').fontSize(size);
          const height = doc.heightOfString(text, { width });
          ensureSpace(height + gap);
          doc.fillColor(color).text(text, left, y, { width });
          y += height + gap;
        };
        if (demo) line('DEMONSTRACAO - NAO OFICIAL', 8, '#9a4d00');
        section('Identificação do equipamento');
        line(`Modelo: ${machine.model || machine.equipment_name || '-'}   |   Marca: ${machine.manufacturer || '-'}   |   Série: ${machine.serial_number || '-'}`, 9);
        line(`Código / QR: ${machine.tag || machine.equipment_id} / ${machine.qr_code || '-'}   |   Capacidade: ${machine.capacity_label || '-'}   |   Criticidade: ${machine.criticality || '-'}`, 9);
        y += 5;
        machine.records.forEach((record) => {
          const details = record.details || {};
          section('Execução do serviço');
          line(`Serviço: ${serviceLabels[record.record_type] || record.record_type}   |   Data: ${new Date(record.performed_at).toLocaleString('pt-BR')}`, 10, '#145f4b');
          line(`Técnico: ${record.performed_by || '-'}   |   Equipe: ${details.team_name || '-'}`, 9);
          const responsible = details.responsible?.name || details.responsible?.fullName || details.responsible || '-';
          line(`Responsável local: ${responsible}  |  Início: ${details.startedAt || '-'}  |  Fim: ${details.completedAt || '-'}`, 9);
          if (details.gps) line(`GPS: ${JSON.stringify(details.gps)}`, 8);
          if (details.notes) line(`Observações: ${details.notes}`, 9);
          const answers = Array.isArray(details.checklistAnswers) ? details.checklistAnswers : Array.isArray(details.checklist) ? details.checklist : [];
          if (answers.length) {
            section(`Checklist do serviço - ${answers.length} itens`);
            const columns = [width * 0.58, width * 0.24, width * 0.18];
            const tableHeader = () => {
              doc.rect(left, y, width, 24).fill('#0b4c52');
              ['ITEM DO CHECKLIST', 'RESPOSTA', 'STATUS'].forEach((label, index) => {
                const x = left + columns.slice(0, index).reduce((sum, value) => sum + value, 0);
                doc.fillColor('#fff').font('Helvetica-Bold').fontSize(8).text(label, x + 7, y + 8, { width: columns[index] - 14 });
              });
              y += 24;
            };
            ensureSpace(30); tableHeader();
            answers.forEach((answer, answerIndex) => {
              const label = answer.label || fieldMap.get(Number(answer.fieldId)) || `Campo ${answer.fieldId || '-'}`;
              const answerValue = answer.value === true ? 'Sim' : answer.value === false ? 'N\u00e3o' : displayAnswer(answer.value);
              const observation = answer.nonConformity?.description || answer.description;
              const itemHeight = doc.heightOfString(String(label), { width: columns[0] - 14, fontSize: 9 });
              const responseHeight = doc.heightOfString(String(answerValue), { width: columns[1] - 14, fontSize: 9 });
              const observationHeight = observation ? doc.heightOfString(`Observação: ${observation}`, { width: width - 14, fontSize: 8 }) : 0;
              const rowHeight = Math.max(itemHeight, responseHeight, 18) + (observation ? observationHeight + 12 : 10);
              if (ensureSpace(rowHeight + 1)) tableHeader();
              doc.rect(left, y, width, rowHeight).fill(answerIndex % 2 ? '#f4f8f7' : '#fff').strokeColor('#d5e4e1').stroke();
              const values = [label, answerValue, answer.nonConformity ? 'ATENÇÃO' : 'REGISTRADO'];
              values.forEach((value, index) => {
                const x = left + columns.slice(0, index).reduce((sum, column) => sum + column, 0);
                doc.fillColor(index === 2 && answer.nonConformity ? '#9a4d00' : '#243c43').font(index === 2 ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).text(String(value), x + 7, y + 6, { width: columns[index] - 14 });
              });
              if (observation) doc.fillColor('#60777b').font('Helvetica').fontSize(8).text(`Observação: ${observation}`, left + 7, y + Math.max(itemHeight, responseHeight, 18) + 10, { width: width - 14 });
              y += rowHeight;
            });
          }
          const photos = Array.isArray(details.photos) ? details.photos : [];
          if (photos.length) {
            section(`Fotos e evidências - ${photos.length}`);
            const columns = Math.min(2, photos.length);
            const cellWidth = (width - 12) / columns;
            const photoHeight = 180;
            for (let offset = 0; offset < photos.length; offset += columns) {
              ensureSpace(photoHeight + 40);
              const rowPhotos = photos.slice(offset, offset + columns);
              rowPhotos.forEach((photo, columnIndex) => {
                const photoIndex = offset + columnIndex;
                const image = imageBuffer(photo);
                const cellX = left + columnIndex * (cellWidth + 12);
                doc.roundedRect(cellX, y, cellWidth, photoHeight + 30, 5).lineWidth(0.7).strokeColor('#c9ddda').stroke();
                if (image) {
                  try {
                    const metadata = doc.openImage(image);
                    const scale = Math.min((cellWidth - 12) / metadata.width, photoHeight / metadata.height, 1);
                    const imageWidth = metadata.width * scale;
                    doc.image(metadata, cellX + (cellWidth - imageWidth) / 2, y + 5, {
                      width: imageWidth,
                      height: metadata.height * scale,
                    });
                  } catch (error) {
                    doc.fontSize(7).fillColor('#8a5a00').text(`Evidência ${photoIndex + 1} indisponível`, cellX + 4, y, { width: cellWidth - 8 });
                  }
                } else {
                  doc.fontSize(7).fillColor('#555').text(`Evidência ${photoIndex + 1} registrada`, cellX + 4, y, { width: cellWidth - 8 });
                }
                doc.font('Helvetica-Bold').fontSize(8).fillColor('#49666b').text(`EVIDÊNCIA ${photoIndex + 1}`, cellX + 8, y + photoHeight + 10, { width: cellWidth - 16 });
              });
              y += photoHeight + 38;
            }
          }
          const signature = imageBuffer(details.signature);
          section('Confirmação do serviço');
          line('Assinatura da execução', 9, '#145f4b');
          if (signature) {
            ensureSpace(70);
            doc.roundedRect(left, y, 190, 58, 5).lineWidth(0.7).strokeColor('#c9ddda').stroke();
            try {
              const metadata = doc.openImage(signature);
              const scale = Math.min(168 / metadata.width, 48 / metadata.height, 1);
              doc.image(metadata, left + 10, y + 5, { width: metadata.width * scale, height: metadata.height * scale });
            } catch (error) { line('Assinatura registrada no sistema.', 7); }
          }
          else line(details.signature ? 'Assinatura registrada no sistema.' : 'Assinatura n\u00e3o localizada.', 7);
          y += 62;
        });
      }
    }
    doc.addPage().fillColor('#145f4b').fontSize(16).text('Conformidades e pendências');
    doc.fillColor('#222').fontSize(9).moveDown();
    doc.text(`Máquinas previstas: ${summary.totals.expected}`);
    doc.text(`Máquinas com execução registrada: ${summary.totals.executed}`);
    doc.text(`Máquinas pendentes: ${summary.totals.pending}`);
    doc.text(`Execuções com evidência incompleta: ${summary.totals.incomplete}`);
    doc.moveDown();
    doc.text(summary.pendingEquipmentIds.length ? `Equipamentos pendentes: ${summary.pendingEquipmentIds.join(', ')}` : 'Não há máquinas pendentes na competência.');
    doc.moveDown();
    doc.text('Este relatório reúne os registros disponíveis no sistema na data da geração e deve ser revisado pelo responsável técnico antes da assinatura.');
    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc.fontSize(8).fillColor('#666').text(`PMOCSYS | P\u00e1gina ${index + 1} de ${range.count}`, 36, 806, { align: 'center', width: 523, lineBreak: false });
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

async function sendToAssinafy({ pdf, filename, signer, recipients, period, establishment }) {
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
  const assignment = await assinafyRequest('POST', `/accounts/${process.env.ASSINAFY_ACCOUNT_ID}/documents/${document.id}/assignments`, JSON.stringify({ method: 'virtual', signers: [{ id: signerData.id }], copy_receivers: copies, message: `PMOC ${establishment} - competência ${period}` }), { 'content-type': 'application/json' });
  return { documentId: document.id, assignmentId: (assignment.data || assignment).id };
}

async function createMonthlyDossier(companyId, period, { force = false } = {}) {
  const context = await huContext(companyId); const existing = (await pool.query('SELECT * FROM pmoc_dossiers WHERE establishment_id=$1 AND period=$2 ORDER BY revision DESC LIMIT 1', [context.id, period])).rows[0];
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
  if (url.pathname === '/webhooks/assinafy' && request.method === 'POST') { const secret = process.env.ASSINAFY_WEBHOOK_SECRET || ''; const header = String(process.env.ASSINAFY_SIGNATURE_HEADER || 'x-assinafy-signature').toLowerCase(); const signature = String(request.headers[header] || '').replace(/^sha256=/i, ''); if (Buffer.byteLength(secret) < 32 || !/^[a-f0-9]{64}$/i.test(signature)) { request.resume(); return json(401, { error: 'invalid_webhook_signature' }); } let raw = ''; for await (const chunk of request) { raw += chunk; if (Buffer.byteLength(raw) > 1024 * 1024) return json(413, { error: 'payload_too_large' }); } const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex'); const actualBuffer = Buffer.from(signature, 'hex'); if (!crypto.timingSafeEqual(Buffer.from(expected, 'hex'), actualBuffer)) return json(401, { error: 'invalid_webhook_signature' }); let body; try { body = JSON.parse(raw || '{}'); } catch { return json(400, { error: 'invalid_json' }); } const data = body.data || body.object || body.payload || body; const documentId = data.document_id || data.id || body.document_id || body.id; const dossier = (await pool.query('SELECT id, assinafy_id, signed_pdf_path FROM pmoc_dossiers WHERE assinafy_id=$1', [documentId])).rows[0]; if (dossier) { const event = String(body.event || body.type || data.status || 'webhook_received'); const signed = ['signed','document_signed','signer_signed_document'].includes(event); const rejected = ['rejected','document_rejected','signer_rejected_document'].includes(event); await pool.query('UPDATE pmoc_dossiers SET status=$1, assinafy_status=$2, signed_at=CASE WHEN $1=\'signed\' THEN now() ELSE signed_at END WHERE id=$3', [signed ? 'signed' : (rejected ? 'rejected' : 'sent'), event, dossier.id]); if (signed && process.env.ASSINAFY_API_KEY && process.env.ASSINAFY_ACCOUNT_ID) { try { const target = dossier.signed_pdf_path || path.join(storageRoot(), `signed-${dossier.id}.pdf`); await downloadSignedDocument(dossier.assinafy_id, target); await pool.query('UPDATE pmoc_dossiers SET signed_pdf_path=$1 WHERE id=$2', [target, dossier.id]); } catch (error) { console.error('PMOC_SIGNED_DOWNLOAD_ERROR', error.message); } } await pool.query('INSERT INTO pmoc_signing_events (dossier_id,event_type,payload) VALUES ($1,\'webhook_received\',$2)', [dossier.id, JSON.stringify(body)]); } return json(204, {}); }
  if (!user || !['admin', 'admin_technical'].includes(user.role)) return json(403, { error: 'forbidden' });
  if (request.method === 'GET' && url.pathname === '/pmoc/preview') {
    const code = url.searchParams.get('establishment') || 'HU';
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

module.exports = { previousPeriod, buildConformanceSummary, dossierFilename, shouldCreateDossier, equipmentSections, createMonthlyDossier, generatePreview, generateEstablishmentPreview, handlePmocClosing };
