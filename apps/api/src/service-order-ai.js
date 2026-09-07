const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MEDIA = new Set(['image/jpeg', 'image/png', 'image/webp']);

function json(response, status, body, request) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function readBody(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }

function parseJson(content) {
  const clean = String(content || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(clean); } catch { const match = clean.match(/\{[\s\S]*\}/); return match ? JSON.parse(match[0]) : null; }
}

function prompt() {
  return 'Read the UEL service request image. Return ONLY valid JSON, with exactly these keys: requestNumber, requestDate (YYYY-MM-DD), priority (low|normal|high|urgent), requestingOrg, requesterName, requesterContact, requesterEmail, executionLocation, serviceCode, serviceDescription, situation, paymentMode, budgetClassification, standardUnit, quantity, estimatedValue, teamName, technicianName, technicianPhone. Never invent values: use null when absent or unreadable. IMPORTANT: serviceDescription must copy fully and exclusively the text after the label Descricao:. Do not use, summarize, or repeat the text from the line Servico: in serviceDescription. Preserve the complete description, including all paragraphs. serviceCode is only the numeric code from Servico:. situation must come only from the field Serv.Local and be Sim or Nao. Map NORMAL to normal, ALTA to high, URGENTE to urgent, and BAIXA to low.';
}

async function parseServiceOrder(request, response, user) {
  if (request.method !== 'POST') return false;
  const body = await readBody(request);
  if (!process.env.DEEPSEEK_API_KEY) return json(response, 503, { error: 'ai_not_configured' }, request);
  const imageData = String(body.imageData || ''); const mediaType = String(body.mediaType || '');
  if (!ALLOWED_MEDIA.has(mediaType) || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageData)) return json(response, 400, { error: 'invalid_image' }, request);
  const bytes = Math.ceil((imageData.length - imageData.indexOf(',') - 1) * 0.75);
  if (bytes > MAX_IMAGE_BYTES) return json(response, 413, { error: 'image_too_large' }, request);
  const upstream = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: process.env.DEEPSEEK_VISION_MODEL || 'deepseek-v4-flash-vision-exp', temperature: 0, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: [{ type: 'text', text: prompt() }, { type: 'image_url', image_url: { url: imageData, detail: 'high' } }] }] }) });
  const result = await upstream.json().catch(() => ({}));
  if (!upstream.ok) { console.error('deepseek_parse_failed', upstream.status, result.error?.message || 'upstream_error'); return json(response, 502, { error: 'ai_provider_error' }, request); }
  const content = result.choices?.[0]?.message?.content; const fields = parseJson(content);
  if (!fields) return json(response, 502, { error: 'ai_invalid_result' }, request);
  return json(response, 200, { fields, source: body.fileName || null, reviewedBy: user.userId || null }, request);
}

module.exports = { parseServiceOrder };