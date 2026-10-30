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

function prompt(mode) {
  if (mode === 'verify-uel-filter') return 'Read this UEL service-request search screenshot. Return ONLY valid JSON with exactly these keys: situation, executionOrgCode, executionOrgNumber, serviceFilter, requestFilter, requestYear, totalResults. Copy the visible filter values exactly. requestFilter and requestYear are the N°/Ano Sol. fields; use empty string when blank. totalResults must be the visible total count as an integer, or null if unreadable. Never infer a missing value.';
  return 'Read the UEL service request detail image. Return ONLY valid JSON with exactly these keys: requestNumber, equipmentIdentifier (only the digits in Bem Patrimonial -> Plaqueta, preserving leading zeros), requestDate (YYYY-MM-DD), priority (low|normal|high|urgent), serviceCode (numeric code in the Tipo field), serviceTypeName (copy the service name shown next to Tipo), serviceType (corrective|duct|exhaust|air_curtain|movement), requestingOrg, requesterName, requesterContact (requester phone), requesterEmail, executionLocation, serviceDescription. Never invent values: use null when absent or unreadable. equipmentIdentifier must come only from the Plaqueta field in Bem Patrimonial, never from FUEL text in the description, equipment model, or service description. serviceCode and serviceTypeName must be read from Tipo, never inferred from the service text. requesterContact must contain the telephone/phone number, not a person name. serviceDescription must copy fully and exclusively the text in Descricao. Do not use, summarize, or repeat text from Tipo or Servico. Preserve the complete description, including all paragraphs. Map serviceType to an allowed value. The automatic UEL import accepts only serviceCode 223 with serviceTypeName CONSERTO DE CONDICIONADOR DE AR; report any other code exactly as shown.';
}

async function parseServiceOrder(request, response, user) {
  if (request.method !== 'POST') return false;
  const body = await readBody(request);
  if (!process.env.GEMINI_API_KEY) return json(response, 503, { error: 'ai_not_configured' }, request);
  const imageData = String(body.imageData || ''); const mediaType = String(body.mediaType || '');
  if (!ALLOWED_MEDIA.has(mediaType) || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageData)) return json(response, 400, { error: 'invalid_image' }, request);
  const bytes = Math.ceil((imageData.length - imageData.indexOf(',') - 1) * 0.75);
  if (bytes > MAX_IMAGE_BYTES) return json(response, 413, { error: 'image_too_large' }, request);
  const model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const imageBase64 = imageData.slice(imageData.indexOf(',') + 1);
  let upstream; let result;
  try {
    upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt(body.mode) }, { inline_data: { mime_type: mediaType, data: imageBase64 } }] }], generationConfig: { temperature: 0, responseMimeType: 'application/json', maxOutputTokens: 2048 } }), signal: AbortSignal.timeout(45_000) });
    result = await upstream.json().catch(() => ({}));
  } catch (error) { console.error('gemini_request_failed', error.name || 'network_error'); return json(response, 502, { error: 'ai_provider_error' }, request); }
  if (!upstream.ok) { console.error('gemini_parse_failed', upstream.status, result.error?.message || 'upstream_error'); return json(response, 502, { error: 'ai_provider_error' }, request); }
  const content = result.candidates?.[0]?.content?.parts?.map(part => part.text || '').join(''); const fields = parseJson(content);
  if (!fields) return json(response, 502, { error: 'ai_invalid_result' }, request);
  return json(response, 200, { fields, source: body.fileName || null, reviewedBy: user.userId || null }, request);
}

module.exports = { parseServiceOrder, prompt };
