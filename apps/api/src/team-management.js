const { pool } = require('./db');
const { TEAM_READY_SQL } = require('./team-availability');
const { hashPassword } = require('./security');
const { technicalAdmin, fullAdmin } = require('./access');

const TYPES = ['NR10', 'NR11', 'NR12', 'NR35'];
const json = (response, status, body, request) => { response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS' }); response.end(JSON.stringify(body)); };
const text = (value) => String(value ?? '').trim() || null;
const admin = (user) => user.role === 'admin';
const crypto = require('node:crypto');
function photoInput(item) {
  if (!item.photoData) return { data: null, mime: null, sha256: null, source: null, serviceId: null };
  const match = String(item.photoData).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw Object.assign(new Error('invalid_photo'), { code: 'invalid_photo' });
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > 5 * 1024 * 1024) throw Object.assign(new Error('invalid_photo'), { code: 'invalid_photo' });
  return { data: match[2], mime: match[1], sha256: crypto.createHash('sha256').update(buffer).digest('hex'), source: text(item.photoSource) || 'apk_first_service', serviceId: Number.isInteger(Number(item.photoServiceId)) ? Number(item.photoServiceId) : null };
}
async function body(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }
function expiry(type, completedOn, supplied) {
  if (supplied) return supplied;
  if (!['NR10', 'NR35'].includes(type) || !completedOn) return null;
  const date = new Date(`${completedOn}T12:00:00`);
  date.setFullYear(date.getFullYear() + 2);
  return date.toISOString().slice(0, 10);
}
function certificationStatus(row) {
  if (!row?.expires_on) return { state: row ? 'no_auto_expiry' : 'missing', label: row ? 'Sem validade automatica' : 'Nao informado' };
  const days = Math.floor((new Date(`${row.expires_on}T12:00:00`) - new Date()) / 86400000);
  if (days < 0) return { state: 'expired', label: 'Vencida' };
  if (days <= 30) return { state: 'expires_30', label: `Vence em ${days} dia(s)` };
  if (days <= 90) return { state: 'expires_90', label: `Vence em ${days} dia(s)` };
  return { state: 'valid', label: `Valida ate ${row.expires_on}` };
}
function establishmentScope(user) {
  if (!fullAdmin(user)) return ' AND t.establishment_id = $2';
  return '';
}
async function listManagement(user) {
  const companyId = user.companyId;
  const scope = establishmentScope(user);
  const result = await pool.query(`SELECT t.id, t.name, t.role, t.is_fixed, t.nr_required, t.lab_responsible_name, t.lab_responsible_rg, t.lab_responsible_phone, t.lab_responsible_email, e.code AS establishment_code,
    CASE WHEN t.role = 'qai_temporary' THEN true ELSE ${TEAM_READY_SQL} END AS ready,
    tech.id AS technician_id, tech.full_name AS technician_name, tech.login AS technician_login,
    tech.photo_data AS technician_photo_data, tech.photo_mime_type AS technician_photo_mime_type, tech.photo_sha256 AS technician_photo_sha256,
    ass.id AS assistant_id, ass.full_name AS assistant_name, ass.photo_data AS assistant_photo_data, ass.photo_mime_type AS assistant_photo_mime_type, ass.photo_sha256 AS assistant_photo_sha256
    FROM teams t JOIN establishments e ON e.id = t.establishment_id
    LEFT JOIN team_compositions tc ON tc.team_id = t.id
    LEFT JOIN technicians tech ON tech.id = tc.technician_id
    LEFT JOIN assistants ass ON ass.id = tc.assistant_id
    WHERE t.company_id = $1 AND t.active = true${scope} ORDER BY e.code, t.sort, t.id`, scope ? [companyId, user.establishmentId] : [companyId]);
  const certifications = await pool.query(`SELECT c.technician_id, c.certification_type, c.completed_on, c.expires_on, c.certificate_name
    FROM technician_certifications c JOIN technicians t ON t.id = c.technician_id
    WHERE t.company_id = $1 AND c.active = true`, [companyId]);
  const assistantCertifications = await pool.query(`SELECT c.assistant_id, c.certification_type, c.completed_on, c.expires_on, c.certificate_name
    FROM assistant_certifications c JOIN assistants a ON a.id = c.assistant_id
    WHERE a.company_id = $1 AND c.active = true`, [companyId]);
  const byTechnician = new Map(); const byAssistant = new Map();
  certifications.rows.forEach((row) => { const list = byTechnician.get(row.technician_id) || []; list.push({ ...row, ...certificationStatus(row) }); byTechnician.set(row.technician_id, list); });
  assistantCertifications.rows.forEach((row) => { const list = byAssistant.get(row.assistant_id) || []; list.push({ ...row, ...certificationStatus(row) }); byAssistant.set(row.assistant_id, list); });
  return result.rows.map((team) => {
    const technicianList = byTechnician.get(team.technician_id) || []; const assistantList = byAssistant.get(team.assistant_id) || [];
    const certifications = Object.fromEntries(TYPES.map((type) => [type, technicianList.find((item) => item.certification_type === type) || { certification_type: type, ...certificationStatus(null) }]));
    const assistantCertifications = Object.fromEntries(TYPES.map((type) => [type, assistantList.find((item) => item.certification_type === type) || { certification_type: type, ...certificationStatus(null) }]));
    return { ...team, establishment_label: ['HE', 'AEHU'].includes(team.establishment_code) ? 'AEHU' : team.establishment_code, certifications, assistant_certifications: assistantCertifications };
  });
}
async function listPeople(user, table) {
  const { companyId, establishmentId } = user;
  const columns = table === 'technicians' ? 'id, full_name, login, email, phone, active, photo_data, photo_mime_type, photo_sha256, photo_captured_at' : 'id, full_name, phone, active, photo_data, photo_mime_type, photo_sha256, photo_captured_at';
  const idColumn = table === 'technicians' ? 'technician_id' : 'assistant_id';
  const scope = fullAdmin(user) ? '' : `AND EXISTS (SELECT 1 FROM team_compositions tc JOIN teams t ON t.id=tc.team_id WHERE t.company_id=$1 AND t.establishment_id=$2 AND tc.${idColumn}=person.id)`;
  const result = await pool.query(`SELECT ${columns} FROM ${table} person WHERE company_id=$1 ${scope} ORDER BY active DESC, lower(full_name)`, scope ? [companyId, establishmentId] : [companyId]);
  const certificationTable = table === 'technicians' ? 'technician_certifications' : 'assistant_certifications';
  const certifications = await pool.query(
    `SELECT ${idColumn} AS person_id, certification_type, completed_on, expires_on, certificate_name
     FROM ${certificationTable}
     WHERE ${idColumn} = ANY($1) AND active = true`,
    [result.rows.map((person) => person.id)],
  );
  const byPerson = new Map();
  certifications.rows.forEach((row) => {
    const list = byPerson.get(row.person_id) || [];
    list.push({ ...row, ...certificationStatus(row) });
    byPerson.set(row.person_id, list);
  });
  return result.rows.map((person) => ({
    ...person,
    certifications: Object.fromEntries(
      TYPES.map((type) => [
        type,
        (byPerson.get(person.id) || []).find(
          (item) => item.certification_type === type,
        ) || { certification_type: type, ...certificationStatus(null) },
      ]),
    ),
  }));
}
async function rotationStatus(companyId) {
  const result = await pool.query('SELECT id, starts_on, ends_on, status FROM team_rotation_cycles WHERE company_id=$1 ORDER BY starts_on DESC, id DESC LIMIT 1', [companyId]);
  const cycle = result.rows[0] || null;
  return { cycle, due: !cycle || new Date(`${cycle.ends_on}T23:59:59`) < new Date() };
}

async function applyRotation(request, response, user) {
  const item = await body(request);
  const start = text(item.startsOn) || new Date().toISOString().slice(0, 10);
  const end = text(item.endsOn) || (() => { const date = new Date(`${start}T12:00:00`); date.setDate(date.getDate() + 14); return date.toISOString().slice(0, 10); })();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // O AEHU/HE fica fora da rotação: é uma operação fixa e distante da sede HU.
    const teamResult = await client.query("SELECT t.id, t.sort FROM teams t JOIN establishments e ON e.id=t.establishment_id WHERE t.company_id=$1 AND t.active=true AND t.role <> 'qai_temporary' AND e.code NOT IN ('AEHU','HE') ORDER BY t.sort, t.id", [user.companyId]);
    if (teamResult.rows.length < 2) { await client.query('ROLLBACK'); return json(response, 400, { error: 'at_least_two_active_teams_required' }, request); }
    const composition = await client.query("SELECT tc.team_id, tc.technician_id, tc.assistant_id FROM team_compositions tc JOIN teams t ON t.id=tc.team_id JOIN establishments e ON e.id=t.establishment_id WHERE t.company_id=$1 AND t.active=true AND t.role <> 'qai_temporary' AND e.code NOT IN ('AEHU','HE')", [user.companyId]);
    const byTeam = new Map(composition.rows.map((row) => [Number(row.team_id), row]));
    if (teamResult.rows.some((team) => !byTeam.get(Number(team.id))?.technician_id || !byTeam.get(Number(team.id))?.assistant_id)) { await client.query('ROLLBACK'); return json(response, 400, { error: 'all_active_teams_need_technician_and_assistant_before_rotation' }, request); }
    const cycle = await client.query('INSERT INTO team_rotation_cycles (company_id, starts_on, ends_on, created_by) VALUES ($1,$2,$3,$4) RETURNING id, starts_on, ends_on, status', [user.companyId, start, end, user.userId]);
    const teams = teamResult.rows;
    await client.query('DELETE FROM team_compositions WHERE team_id = ANY($1::bigint[])', [teams.map((team) => team.id)]);
    for (let index = 0; index < teams.length; index += 1) {
      const target = teams[index];
      const source = byTeam.get(Number(teams[(index + 1) % teams.length].id));
      await client.query('INSERT INTO team_rotation_assignments (cycle_id, team_id, technician_id, assistant_id) VALUES ($1,$2,$3,$4)', [cycle.rows[0].id, target.id, source.technician_id, source.assistant_id]);
      await client.query('INSERT INTO team_compositions (team_id, technician_id, assistant_id) VALUES ($1,$2,$3)', [target.id, source.technician_id, source.assistant_id]);
    }
    await client.query('COMMIT');
    return json(response, 200, { cycle: cycle.rows[0], rotatedTeams: teams.length }, request);
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

async function seedDemoPeople(request, response, user) {
  const client = await pool.connect();
  const created = { technicians: [], assistants: [] };
  try {
    await client.query('BEGIN');
    const demoTechs = await client.query("SELECT id FROM technicians WHERE company_id=$1 AND login LIKE 'demo_tecnico_%'", [user.companyId]);
    for (const tech of demoTechs.rows) await client.query('UPDATE technicians SET password_hash=$1 WHERE id=$2', [hashPassword(crypto.randomBytes(32).toString('base64url')), tech.id]);
    const teams = await client.query("SELECT t.id, t.name FROM teams t LEFT JOIN team_compositions tc ON tc.team_id=t.id WHERE t.company_id=$1 AND t.active=true AND t.role <> 'qai_temporary' ORDER BY t.sort, t.id", [user.companyId]);
    for (const team of teams.rows) {
      const current = await client.query('SELECT technician_id, assistant_id FROM team_compositions WHERE team_id=$1', [team.id]);
      let technicianId = current.rows[0]?.technician_id || null;
      let assistantId = current.rows[0]?.assistant_id || null;
      if (!technicianId) {
        const login = `demo_tecnico_${user.companyId}_${team.id}`;
        const existing = await client.query('SELECT id FROM technicians WHERE company_id=$1 AND login=$2 LIMIT 1', [user.companyId, login]);
        const inserted = existing.rows[0] ? existing : await client.query('INSERT INTO technicians (company_id, full_name, login, password_hash, email, phone) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [user.companyId, `Técnico fictício - ${team.name}`, login, hashPassword(crypto.randomBytes(32).toString('base64url')), `${login}@demo.local`, '(00) 00000-0000']);
        technicianId = inserted.rows[0].id; if (!existing.rows[0]) created.technicians.push(technicianId);
        for (const type of ['NR10', 'NR11', 'NR12', 'NR35']) await client.query("INSERT INTO technician_certifications (technician_id, certification_type, completed_on, expires_on, certificate_name) VALUES ($1,$2,CURRENT_DATE,CURRENT_DATE + INTERVAL '2 years',$3) ON CONFLICT (technician_id, certification_type) DO NOTHING", [technicianId, type, 'DEMO - remover depois']);
      }
      if (!assistantId) {
        const name = `Auxiliar fictício - ${team.name}`;
        const inserted = await client.query('INSERT INTO assistants (company_id, full_name, phone) SELECT $1,$2,$3 WHERE NOT EXISTS (SELECT 1 FROM assistants WHERE company_id=$1 AND full_name=$2) RETURNING id', [user.companyId, name, '(00) 00000-0000']);
        assistantId = inserted.rows[0]?.id || (await client.query('SELECT id FROM assistants WHERE company_id=$1 AND full_name=$2 LIMIT 1', [user.companyId, name])).rows[0].id;
        created.assistants.push(assistantId);
        for (const type of ['NR10', 'NR11', 'NR12', 'NR35']) await client.query("INSERT INTO assistant_certifications (assistant_id, certification_type, completed_on, expires_on, certificate_name) VALUES ($1,$2,CURRENT_DATE,CURRENT_DATE + INTERVAL '2 years',$3) ON CONFLICT (assistant_id, certification_type) DO NOTHING", [assistantId, type, 'DEMO - remover depois']);
      }
      await client.query('INSERT INTO team_compositions (team_id, technician_id, assistant_id) VALUES ($1,$2,$3) ON CONFLICT (team_id) DO UPDATE SET technician_id=COALESCE(team_compositions.technician_id, EXCLUDED.technician_id), assistant_id=COALESCE(team_compositions.assistant_id, EXCLUDED.assistant_id), updated_at=now()', [team.id, technicianId, assistantId]);
    }
    await client.query('COMMIT');
    return json(response, 200, { created, note: 'Dados DEMO criados com NRs válidas por 2 anos.' }, request);
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

async function handleTeamManagement(request, response, user, url) {
  try {
    if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
    const localRead = request.method === 'GET' && ['/team-management', '/technicians', '/assistants'].includes(url.pathname);
    const localTeamRemoval = request.method === 'DELETE' && /^\/teams\/\d+$/.test(url.pathname);
    if (!fullAdmin(user) && !localRead && !localTeamRemoval) {
      if (request.method === 'PATCH' && /^\/teams\/\d+$/.test(url.pathname)) return false;
      return json(response, 403, { error: 'forbidden' }, request);
    }
    if (request.method === 'GET' && url.pathname === '/team-rotation') return json(response, 200, await rotationStatus(user.companyId), request);
    if (request.method === 'POST' && url.pathname === '/team-rotation/apply') return applyRotation(request, response, user);
    if (request.method === 'POST' && url.pathname === '/team-rotation/seed-demo') return seedDemoPeople(request, response, user);
    if (request.method === 'POST' && url.pathname === '/team-management/restore-fixed') {
      if (!admin(user)) return json(response, 403, { error: 'forbidden' }, request);
      const restored = await pool.query(`UPDATE teams t SET active=true FROM establishments e
        WHERE t.establishment_id=e.id AND t.company_id=$1 AND t.is_fixed=true AND t.active=false
        AND ((e.code='HU' AND t.name ~* '^Equipe HU [123] [—-]')
          OR (e.code IN ('AEHU','HE') AND t.name ~* '^Equipe AEHU [—-] Fixa$'))
        RETURNING t.id, t.name`, [user.companyId]);
      return json(response, 200, { restored: restored.rows }, request);
    }
    if (request.method === 'GET' && url.pathname === '/team-management') return json(response, 200, { teams: await listManagement(user) });
    if (request.method === 'GET' && url.pathname === '/technicians') return json(response, 200, { technicians: await listPeople(user, 'technicians') });
    if (request.method === 'GET' && url.pathname === '/assistants') return json(response, 200, { assistants: await listPeople(user, 'assistants') });
    if (request.method === 'POST' && url.pathname === '/technicians') {
      const item = await body(request); const fullName = text(item.fullName); const login = text(item.login)?.toLowerCase(); const password = String(item.password || ''); const photo = photoInput(item);
      if (!fullName || !login || password.length < 8) return json(response, 400, { error: 'technician_name_login_and_password_required' }, request);
      const result = await pool.query(`INSERT INTO technicians (company_id, full_name, login, password_hash, email, phone, photo_data, photo_mime_type, photo_sha256, photo_captured_at, photo_source, photo_service_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,CASE WHEN $7::text IS NULL THEN NULL ELSE now() END,$10,$11) RETURNING id, full_name, login, email, phone, active, photo_data, photo_mime_type, photo_sha256, photo_captured_at`, [user.companyId, fullName, login, hashPassword(password), text(item.email), text(item.phone), photo.data, photo.mime, photo.sha256, photo.source, photo.serviceId]);
      return json(response, 201, { technician: result.rows[0] }, request);
    }
    const technician = url.pathname.match(/^\/technicians\/(\d+)$/);
    if (request.method === 'PATCH' && technician) {
      const item = await body(request); const fullName = text(item.fullName); const login = text(item.login)?.toLowerCase(); const password = String(item.password || ''); const photo = photoInput(item);
      if (!fullName || !login || (password && password.length < 8)) return json(response, 400, { error: 'valid_technician_data_required' }, request);
      const result = await pool.query(`UPDATE technicians SET full_name=$2, login=$3, email=$4, phone=$5, password_hash=COALESCE($6,password_hash), photo_data=COALESCE($8,photo_data), photo_mime_type=COALESCE($9,photo_mime_type), photo_sha256=COALESCE($10,photo_sha256), photo_captured_at=CASE WHEN $8::text IS NULL THEN photo_captured_at ELSE now() END, photo_source=COALESCE($11,photo_source), photo_service_id=COALESCE($12,photo_service_id), updated_at=now()
        WHERE id=$1 AND company_id=$7 RETURNING id, full_name, login, email, phone, active, photo_data, photo_mime_type, photo_sha256, photo_captured_at`, [Number(technician[1]), fullName, login, text(item.email), text(item.phone), password ? hashPassword(password) : null, user.companyId, photo.data, photo.mime, photo.sha256, photo.source, photo.serviceId]);
      if (!result.rows[0]) return json(response, 404, { error: 'technician_not_found' }, request);
      return json(response, 200, { technician: result.rows[0] }, request);
    }
    if (request.method === 'DELETE' && technician) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const owner = await client.query('SELECT id FROM technicians WHERE id=$1 AND company_id=$2 FOR UPDATE', [Number(technician[1]), user.companyId]);
        if (!owner.rows[0]) { await client.query('ROLLBACK'); return json(response, 404, { error: 'technician_not_found' }, request); }
        await client.query('DELETE FROM team_compositions WHERE technician_id=$1', [Number(technician[1])]);
        const result = await client.query('DELETE FROM technicians WHERE id=$1 AND company_id=$2 RETURNING id', [Number(technician[1]), user.companyId]);
        await client.query('COMMIT');
        return json(response, 200, { deleted: true, id: result.rows[0].id }, request);
      } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    }    if (request.method === 'POST' && url.pathname === '/assistants') {
      const item = await body(request); const fullName = text(item.fullName); const photo = photoInput(item);
      if (!fullName) return json(response, 400, { error: 'assistant_name_required' }, request);
      const result = await pool.query('INSERT INTO assistants (company_id, full_name, phone, photo_data, photo_mime_type, photo_sha256, photo_captured_at, photo_source, photo_service_id) VALUES ($1,$2,$3,$4,$5,$6,CASE WHEN $4::text IS NULL THEN NULL ELSE now() END,$7,$8) RETURNING id, full_name, phone, active, photo_data, photo_mime_type, photo_sha256, photo_captured_at', [user.companyId, fullName, text(item.phone), photo.data, photo.mime, photo.sha256, photo.source, photo.serviceId]);
      return json(response, 201, { assistant: result.rows[0] }, request);
    }
    const assistant = url.pathname.match(/^\/assistants\/(\d+)$/);
    if (request.method === 'PATCH' && assistant) {
      const item = await body(request); const fullName = text(item.fullName); const photo = photoInput(item);
      if (!fullName) return json(response, 400, { error: 'assistant_name_required' }, request);
      const result = await pool.query(`UPDATE assistants SET full_name=$2,phone=$3,
          photo_data=COALESCE($4,photo_data),photo_mime_type=COALESCE($5,photo_mime_type),
          photo_sha256=COALESCE($6,photo_sha256),photo_captured_at=CASE WHEN $4::text IS NULL THEN photo_captured_at ELSE now() END,
          photo_source=COALESCE($7,photo_source),photo_service_id=COALESCE($8,photo_service_id)
        WHERE id=$1 AND company_id=$9
        RETURNING id,full_name,phone,active,photo_data,photo_mime_type,photo_sha256,photo_captured_at`,
      [Number(assistant[1]), fullName, text(item.phone), photo.data, photo.mime, photo.sha256, photo.source, photo.serviceId, user.companyId]);
      if (!result.rows[0]) return json(response, 404, { error: 'assistant_not_found' }, request);
      return json(response, 200, { assistant: result.rows[0] }, request);
    }
    if (request.method === 'DELETE' && assistant) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const owner = await client.query('SELECT id FROM assistants WHERE id=$1 AND company_id=$2 FOR UPDATE', [Number(assistant[1]), user.companyId]);
        if (!owner.rows[0]) { await client.query('ROLLBACK'); return json(response, 404, { error: 'assistant_not_found' }, request); }
        await client.query('DELETE FROM team_compositions WHERE assistant_id=$1', [Number(assistant[1])]);
        const result = await client.query('DELETE FROM assistants WHERE id=$1 AND company_id=$2 RETURNING id', [Number(assistant[1]), user.companyId]);
        await client.query('COMMIT');
        return json(response, 200, { deleted: true, id: result.rows[0].id }, request);
      } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    }
    const assistantCert = url.pathname.match(/^\/assistants\/(\d+)\/certifications$/);
    if (request.method === 'POST' && assistantCert) {
      const item = await body(request); const assistantId = Number(assistantCert[1]); const type = text(item.type)?.toUpperCase(); const completedOn = text(item.completedOn);
      if (!TYPES.includes(type) || !/^\d{4}-\d{2}-\d{2}$/.test(completedOn || '')) return json(response, 400, { error: 'certification_type_and_completion_date_required' }, request);
      const owner = await pool.query('SELECT id FROM assistants WHERE id=$1 AND company_id=$2', [assistantId, user.companyId]);
      if (!owner.rows[0]) return json(response, 404, { error: 'assistant_not_found' }, request);
      const expiresOn = expiry(type, completedOn, text(item.expiresOn));
      const result = await pool.query(`INSERT INTO assistant_certifications (assistant_id, certification_type, completed_on, expires_on, certificate_name)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (assistant_id, certification_type) DO UPDATE SET completed_on=EXCLUDED.completed_on, expires_on=EXCLUDED.expires_on, certificate_name=EXCLUDED.certificate_name, active=true, updated_at=now()
        RETURNING id, assistant_id, certification_type, completed_on, expires_on, certificate_name`, [assistantId, type, completedOn, expiresOn, text(item.certificateName)]);
      return json(response, 200, { certification: { ...result.rows[0], ...certificationStatus(result.rows[0], request) } });
    }    const composition = url.pathname.match(/^\/teams\/(\d+)\/composition$/);
    if (request.method === 'POST' && composition) {
      const item = await body(request); const teamId = Number(composition[1]); const technicianId = Number(item.technicianId); const assistantId = Number(item.assistantId);
      const role = (await pool.query('SELECT role FROM teams WHERE id=$1 AND company_id=$2', [teamId, user.companyId])).rows[0]?.role;
      if (role === 'qai_temporary') return json(response, 409, { error: 'qai_team_managed_by_campaign' }, request);
      const [team, technician, assistant] = await Promise.all([
        pool.query('SELECT id FROM teams WHERE id=$1 AND company_id=$2 AND active=true', [teamId, user.companyId]),
        pool.query('SELECT id FROM technicians WHERE id=$1 AND company_id=$2 AND active=true', [technicianId, user.companyId]),
        pool.query('SELECT id FROM assistants WHERE id=$1 AND company_id=$2 AND active=true', [assistantId, user.companyId]),
      ]);
      if (!team.rows[0] || !technician.rows[0] || !assistant.rows[0]) return json(response, 400, { error: 'valid_team_technician_and_assistant_required' }, request);
      const result = await pool.query(`INSERT INTO team_compositions (team_id, technician_id, assistant_id) VALUES ($1,$2,$3)
        ON CONFLICT (team_id) DO UPDATE SET technician_id=EXCLUDED.technician_id, assistant_id=EXCLUDED.assistant_id, updated_at=now()
        RETURNING team_id, technician_id, assistant_id`, [teamId, technicianId, assistantId]);
      return json(response, 200, { composition: result.rows[0] }, request);
    }
    const team = url.pathname.match(/^\/teams\/(\d+)$/);
    if (request.method === 'DELETE' && team) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const owner = await client.query(`SELECT t.id, t.role, t.is_fixed FROM teams t JOIN establishments e ON e.id=t.establishment_id WHERE t.id=$1 AND t.company_id=$2 AND t.active=true AND ($3::bigint IS NULL OR t.establishment_id=$3) FOR UPDATE OF t`, [Number(team[1]), user.companyId, user.establishmentId || null]);
        if (!owner.rows[0]) { await client.query('ROLLBACK'); return json(response, 404, { error: 'team_not_found' }, request); }
        if (owner.rows[0].role === 'qai_temporary') { await client.query('ROLLBACK'); return json(response, 409, { error: 'qai_team_managed_by_campaign', message: 'Esta equipe deve ser encerrada pela campanha de qualidade do ar.' }, request); }
        if (owner.rows[0].is_fixed) {
          await client.query('UPDATE users SET team_id=NULL WHERE team_id=$1', [Number(team[1])]);
          await client.query('DELETE FROM team_compositions WHERE team_id=$1', [Number(team[1])]);
          await client.query('UPDATE app_push_installations SET active=false, updated_at=now() WHERE team_id=$1', [Number(team[1])]);
          await client.query('COMMIT');
          return json(response, 200, { cleared: true, id: owner.rows[0].id, teamPreserved: true }, request);
        }
        const pending = await client.query(`SELECT 1 FROM agenda_services WHERE team_id=$1 AND status NOT IN ('completed','cancelled')
          UNION ALL SELECT 1 FROM service_orders WHERE team_id=$1 AND status NOT IN ('completed','cancelled')
          UNION ALL SELECT 1 FROM room_evaluation_tasks WHERE team_id=$1 AND status NOT IN ('completed','cancelled') LIMIT 1`, [Number(team[1])]);
        if (pending.rowCount) { await client.query('ROLLBACK'); return json(response, 409, { error: 'team_has_pending_services', message: 'Transfira ou conclua os serviços pendentes desta equipe antes de apagá-la.' }, request); }
        await client.query('UPDATE users SET team_id=NULL WHERE team_id=$1', [Number(team[1])]);
        await client.query('DELETE FROM team_compositions WHERE team_id=$1', [Number(team[1])]);
        await client.query('UPDATE app_push_installations SET active=false, updated_at=now() WHERE team_id=$1', [Number(team[1])]);
        const result = await client.query('UPDATE teams SET active=false WHERE id=$1 AND company_id=$2 RETURNING id', [Number(team[1]), user.companyId]);
        await client.query('COMMIT');
        return json(response, 200, { deleted: true, id: result.rows[0].id }, request);
      } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    }    const cert = url.pathname.match(/^\/technicians\/(\d+)\/certifications$/);
    if (request.method === 'POST' && cert) {
      const item = await body(request); const technicianId = Number(cert[1]); const type = text(item.type)?.toUpperCase(); const completedOn = text(item.completedOn);
      if (!TYPES.includes(type) || !/^\d{4}-\d{2}-\d{2}$/.test(completedOn || '')) return json(response, 400, { error: 'certification_type_and_completion_date_required' }, request);
      const owner = await pool.query('SELECT id FROM technicians WHERE id=$1 AND company_id=$2', [technicianId, user.companyId]);
      if (!owner.rows[0]) return json(response, 404, { error: 'technician_not_found' }, request);
      const expiresOn = expiry(type, completedOn, text(item.expiresOn));
      const result = await pool.query(`INSERT INTO technician_certifications (technician_id, certification_type, completed_on, expires_on, certificate_name)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (technician_id, certification_type) DO UPDATE SET completed_on=EXCLUDED.completed_on, expires_on=EXCLUDED.expires_on, certificate_name=EXCLUDED.certificate_name, active=true, updated_at=now()
        RETURNING id, technician_id, certification_type, completed_on, expires_on, certificate_name`, [technicianId, type, completedOn, expiresOn, text(item.certificateName)]);
      return json(response, 200, { certification: { ...result.rows[0], ...certificationStatus(result.rows[0], request) } });
    }
    return false;
  } catch (error) {
    console.error(error.message);
    if (error.code === 'invalid_photo') return json(response, 400, { error: 'invalid_photo' }, request);
    return json(response, error.code === '23505' ? 409 : 500, { error: error.code === '23505' ? 'duplicate_or_person_already_assigned' : 'internal_error' }, request);
  }
}

module.exports = { handleTeamManagement, certificationStatus, expiry };
