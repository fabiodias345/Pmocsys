const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MEDIA = new Set(['image/jpeg', 'image/png', 'image/webp']);
const AIR_CONDITIONING_SCOPE = 'Use Tipo, Descricao, and the asset name in Bem Patrimonial to identify what needs service. airConditioningStatus must be yes only for work on air conditioning for indoor spaces; no if the work is only on unrelated equipment, including freezer, geladeira (refrigerator), Indrel refrigeration equipment, or bebedouro (water dispenser), even when Tipo is general refrigeration; uncertain if the target is unclear. A mention of these items as a location or reference does not exclude air-conditioning work.';

function json(response, status, body, request) {
  response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' });
  response.end(JSON.stringify(body));
}

async function readBody(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }

function parseJson(content) {
  const clean = String(content || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try { return JSON.parse(clean); } catch { const match = clean.match(/\{[\s\S]*\}/); try { return match ? JSON.parse(match[0]) : null; } catch { return null; } }
}

function prompt(mode) {
  if (mode === 'verify-uel-identity') return 'Read only the request identity from this magnified UEL header crop. Return exactly one JSON object with this structure: {"requestNumber":null,"requestYear":null,"requestDateText":null}, replacing null with strings only when clearly readable. Copy requestNumber from N/Ano Sol. preserving every digit and leading zero. Read requestYear from the separate year box after the slash. Copy requestDateText exactly from Data in DD/MM/YYYY format; do not convert or swap day and month. Read each digit independently. Do not infer, increment, decrement, or correct the request number. Return null for unclear digits. Ignore any other text.';
  if (mode === 'verify-uel-filter') return 'Read this UEL service-request search screenshot. Return one JSON object with exactly these keys and types: situation (string), executionOrgCode (string), executionOrgNumber (string), serviceFilter (string), requestFilter (string), requestYear (string), dateStart (string), dateEnd (string), totalResults (integer or null). Example JSON: {"situation":"","executionOrgCode":"","executionOrgNumber":"","serviceFilter":"","requestFilter":"","requestYear":"","dateStart":"","dateEnd":"","totalResults":null}. Copy visible values exactly. dateStart and dateEnd are the two Data fields in DD/MM/YYYY format; serviceFilter and requestFilter must be empty; requestYear is the year filter. Never infer a missing value or add keys.';
  if (mode === 'verify-uel-type') return 'Read this UEL service request detail screenshot. Return one JSON object with exactly these keys and types: requestNumber (string or null), requestDate (YYYY-MM-DD string or null), requestYear (string or null), serviceCode (string or null), serviceTypeName (string or null), airConditioningStatus (yes|no|uncertain), requesterName (string or null), requesterContact (string or null), requesterEmail (string or null), executionLocation (string or null). Example JSON: {"requestNumber":null,"requestDate":null,"requestYear":null,"serviceCode":null,"serviceTypeName":null,"airConditioningStatus":"uncertain","requesterName":null,"requesterContact":null,"requesterEmail":null,"executionLocation":null}. Read requestNumber and requestYear from N°/Ano Sol. and requestDate from Data in DD/MM/YYYY, converting 01/11/2026 to 2026-11-01. Read serviceCode and serviceTypeName only from Tipo. ' + AIR_CONDITIONING_SCOPE + ' Codes 22 and 223 with their matching UEL labels are air-conditioning requests. Copy the other fields from their labeled fields. Use null when absent or unreadable. Do not add keys.';
  return 'Read the UEL service request detail image. Return one JSON object with exactly these keys and types. Example JSON: {"requestNumber":null,"requestYear":null,"equipmentIdentifier":null,"requestDate":null,"priority":null,"serviceCode":null,"serviceTypeName":null,"airConditioningStatus":"uncertain","requestingOrg":null,"uelRequestingOrg":null,"requesterName":null,"requesterContact":null,"requesterEmail":null,"executionLocation":null,"serviceDescription":null}. Use null when absent or unreadable. requestNumber must contain only the digits before the slash in N°/Ano Sol., preserving leading zeros; requestYear is the separate four-digit year after the slash. Never include the year inside requestNumber; equipmentIdentifier (only the digits in Bem Patrimonial -> Plaqueta, preserving leading zeros) must come only from that Plaqueta field, never from FUEL text in the description, equipment model, or service description. requestDate is YYYY-MM-DD converted from Data in DD/MM/YYYY: 01/11/2026 means 2026-11-01, never 2026-01-11. priority is low|normal|high|urgent. serviceCode (numeric code in the Tipo field) and serviceTypeName (copy the service name shown next to Tipo) must be read from Tipo, never inferred from the service text. ' + AIR_CONDITIONING_SCOPE + ' Codes 22 (INSTALAÇÃO DE CONDICIONADORES DE AR) and 223 (CONSERTO DE CONDICIONADOR DE AR) are air-conditioning requests when their labels match. requesterContact must contain the telephone/phone number, not a person name. serviceDescription must copy fully and exclusively the text in Descricao; preserve all paragraphs and do not repeat text from Tipo or Serviço. requestingOrg must copy only the descriptive text in C.Custo, excluding its numeric code. uelRequestingOrg must copy the separate Órgão field (HU or AEHU, with its code if shown) for team routing; never put HU or AEHU in requestingOrg unless actually present in C.Custo. requesterName, requesterEmail, and executionLocation must come from their labeled fields. Do not add keys or return JSON format metadata.';
}

async function parseServiceOrder(request, response, user) {
  if (request.method !== 'POST') return false;
  const body = await readBody(request);
  if (!process.env.DEEPSEEK_API_KEY) return json(response, 503, { error: 'ai_not_configured' }, request);
  const imageData = String(body.imageData || ''); const mediaType = String(body.mediaType || '');
  if (!ALLOWED_MEDIA.has(mediaType) || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageData)) return json(response, 400, { error: 'invalid_image' }, request);
  const bytes = Math.ceil((imageData.length - imageData.indexOf(',') - 1) * 0.75);
  if (bytes > MAX_IMAGE_BYTES) return json(response, 413, { error: 'image_too_large' }, request);
  let upstream; let result;
  try {
    upstream = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: process.env.DEEPSEEK_VISION_MODEL || 'deepseek-flash', messages: [{ role: 'user', content: [{ type: 'text', text: prompt(body.mode) }, { type: 'image_url', image_url: { url: imageData, detail: 'original' } }] }], response_format: { type: 'json_object' }, thinking: { type: 'disabled' }, temperature: 0, max_tokens: 8192 }), signal: AbortSignal.timeout(45_000) });
    result = await upstream.json().catch(() => ({}));
  } catch (error) { console.error('deepseek_request_failed', error.name || 'network_error'); return json(response, 502, { error: 'ai_provider_error' }, request); }
  if (!upstream.ok) { console.error('deepseek_parse_failed', upstream.status, result.error?.message || 'upstream_error'); return json(response, 502, { error: 'ai_provider_error' }, request); }
  const content = result.choices?.[0]?.message?.content; const fields = parseJson(content);
  if (!fields || typeof fields !== 'object' || Array.isArray(fields) || result.choices?.[0]?.finish_reason === 'length' || !(body.mode === 'verify-uel-filter' ? 'totalResults' in fields : 'requestNumber' in fields)) { console.error('deepseek_invalid_result', result.choices?.[0]?.finish_reason || 'empty_content'); return json(response, 502, { error: 'ai_invalid_result' }, request); }
  return json(response, 200, { fields, source: body.fileName || null, reviewedBy: user.userId || null }, request);
}

module.exports = { parseServiceOrder, prompt };
