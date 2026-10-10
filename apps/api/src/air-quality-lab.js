const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const Busboy = require('busboy');
const { pool } = require('./db');
const { closeCampaignIfReady } = require('./room-evaluations');

const reportRoot = () => path.resolve(process.env.PMOC_LAB_REPORTS_DIR || path.join(process.cwd(), 'var', 'lab-reports'));
const json = (response, status, value, request) => {
  const origin = request?.headers?.origin || '';
  const allowed = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173', ...(process.env.WEB_BASE_URL ? [process.env.WEB_BASE_URL] : [])];
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...(allowed.includes(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : {}), 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS' });
  response.end(JSON.stringify(value));
};

async function labLink(request, response, token) {
  if (request.method === 'OPTIONS') return json(response, 204, {}, request);
  const link = (await pool.query(`SELECT l.id,l.status,l.sample_id AS "sampleId",l.report_original_name AS "reportName",
      COALESCE(c.laboratory_name,NULLIF(co.lab_trade_name,''),NULLIF(co.lab_legal_name,'')) AS "laboratoryName",r.name AS "roomName",r.code AS "roomCode",r.sector,
      e.code AS "establishmentCode"
    FROM air_quality_lab_links l
    JOIN companies co ON co.id=l.company_id
    LEFT JOIN room_evaluation_campaigns c ON c.id=l.room_campaign_id
    LEFT JOIN room_evaluation_tasks t ON t.id=l.source_id AND l.source_type='room_evaluation'
    LEFT JOIN room_evaluation_rooms r ON r.id=t.room_id
    LEFT JOIN establishments e ON e.id=c.establishment_id
    WHERE l.token=$1`, [token])).rows[0];
  if (!link) return json(response, 404, { error: 'lab_link_not_found' }, request);
  if (request.method === 'GET') return json(response, 200, { ...link, establishmentCode: link.establishmentCode === 'HE' ? 'AEHU' : link.establishmentCode }, request);
  if (request.method !== 'POST') return json(response, 405, { error: 'method_not_allowed' }, request);
  if (link.status === 'report_received') return json(response, 409, { error: 'report_already_received' }, request);
  if (!String(request.headers['content-type'] || '').startsWith('multipart/form-data')) { request.resume(); return json(response, 415, { error: 'pdf_upload_required' }, request); }

  const chunks = [];
  let bytes = 0;
  let uploadError = null;
  let fileCount = 0;
  let originalName = 'laudo.pdf';
  const parser = Busboy({ headers: request.headers, limits: { files: 1, fileSize: 8 * 1024 * 1024, fields: 2 } });
  parser.on('file', (field, stream, info) => {
    fileCount += 1;
    originalName = info.filename || originalName;
    if (field !== 'report' || info.mimeType !== 'application/pdf' || !String(info.filename || '').toLowerCase().endsWith('.pdf')) uploadError = 'pdf_file_required';
    stream.on('data', (chunk) => { bytes += chunk.length; chunks.push(chunk); });
    stream.on('limit', () => { uploadError = 'pdf_too_large'; });
  });
  parser.on('error', () => { uploadError = 'invalid_multipart'; });
  parser.on('finish', async () => {
    if (uploadError) return json(response, uploadError === 'pdf_too_large' ? 413 : 400, { error: uploadError }, request);
    if (fileCount !== 1 || !bytes) return json(response, 400, { error: 'pdf_file_required' }, request);
    const content = Buffer.concat(chunks);
    if (content.subarray(0, 5).toString() !== '%PDF-') return json(response, 400, { error: 'invalid_pdf_file' }, request);
    const directory = path.join(reportRoot(), String(link.id));
    const filename = `${crypto.randomUUID()}.pdf`;
    const target = path.join(directory, filename);
    try {
      await fs.mkdir(directory, { recursive: true });
      await fs.writeFile(target, content, { flag: 'wx' });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const owner = (await client.query("SELECT id,room_campaign_id FROM air_quality_lab_links WHERE id=$1 AND token=$2 AND status='awaiting_lab' FOR UPDATE", [link.id, token])).rows[0];
        if (!owner) { await client.query('ROLLBACK'); await fs.rm(target, { force: true }); return json(response, 409, { error: 'report_already_received' }, request); }
        await client.query(`UPDATE air_quality_lab_links SET status='report_received',report_path=$2,report_mime_type='application/pdf',report_original_name=$3,report_size_bytes=$4,report_sha256=$5,report_received_at=now(),updated_at=now() WHERE id=$1`, [link.id, target, path.basename(originalName || 'laudo.pdf').replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120), bytes, crypto.createHash('sha256').update(content).digest('hex')]);
        if (owner.room_campaign_id) await closeCampaignIfReady(client, owner.room_campaign_id);
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); await fs.rm(target, { force: true }); throw error; } finally { client.release(); }
      return json(response, 200, { status: 'report_received' }, request);
    } catch (error) {
      console.error('QAI_LAB_UPLOAD_ERROR', error);
      return json(response, 500, { error: 'pdf_storage_failed' }, request);
    }
  });
  request.pipe(parser);
}

module.exports = { labLink };
