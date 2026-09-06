const { pool } = require('./db');
const { hashPassword } = require('./security');
const { technicalAdmin } = require('./access');

const TYPES = ['NR10', 'NR11', 'NR12', 'NR35'];
const json = (response, status, body) => { response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': 'http://localhost:4173', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS' }); response.end(JSON.stringify(body)); };
const text = (value) => String(value ?? '').trim() || null;
const admin = (user) => user.role === 'admin';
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
async function listManagement(companyId) {
  const result = await pool.query(`SELECT t.id, t.name, t.role, e.code AS establishment_code,
    tech.id AS technician_id, tech.full_name AS technician_name, tech.login AS technician_login,
    ass.id AS assistant_id, ass.full_name AS assistant_name
    FROM teams t JOIN establishments e ON e.id = t.establishment_id
    LEFT JOIN team_compositions tc ON tc.team_id = t.id
    LEFT JOIN technicians tech ON tech.id = tc.technician_id
    LEFT JOIN assistants ass ON ass.id = tc.assistant_id
    WHERE t.company_id = $1 ORDER BY e.code, t.sort, t.id`, [companyId]);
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
    const invalidRequired = (list) => ['NR10', 'NR35'].some((type) => ['missing', 'expired'].includes(list[type].state));
    const blocked = !team.technician_id || !team.assistant_id || invalidRequired(certifications) || invalidRequired(assistantCertifications);
    return { ...team, establishment_label: team.establishment_code === 'HE' ? 'AEHU' : team.establishment_code, certifications, assistant_certifications: assistantCertifications, ready: !blocked };
  });
}
async function listPeople(companyId, table) {
  const columns = table === 'technicians' ? 'id, full_name, login, email, phone, active' : 'id, full_name, phone, active';
  const result = await pool.query(`SELECT ${columns} FROM ${table} WHERE company_id = $1 ORDER BY active DESC, lower(full_name)`, [companyId]);
  return result.rows;
}
async function handleTeamManagement(request, response, user, url) {
  try {
    if (!technicalAdmin(user)) return json(response, 403, { error: 'forbidden' });
    if (request.method === 'GET' && url.pathname === '/team-management') return json(response, 200, { teams: await listManagement(user.companyId) });
    if (request.method === 'GET' && url.pathname === '/technicians') return json(response, 200, { technicians: await listPeople(user.companyId, 'technicians') });
    if (request.method === 'GET' && url.pathname === '/assistants') return json(response, 200, { assistants: await listPeople(user.companyId, 'assistants') });
    if (request.method === 'POST' && url.pathname === '/technicians') {
      const item = await body(request); const fullName = text(item.fullName); const login = text(item.login)?.toLowerCase(); const password = String(item.password || '');
      if (!fullName || !login || password.length < 8) return json(response, 400, { error: 'technician_name_login_and_password_required' });
      const result = await pool.query(`INSERT INTO technicians (company_id, full_name, login, password_hash, email, phone) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, full_name, login, email, phone, active`, [user.companyId, fullName, login, hashPassword(password), text(item.email), text(item.phone)]);
      return json(response, 201, { technician: result.rows[0] });
    }
    const technician = url.pathname.match(/^\/technicians\/(\d+)$/);
    if (request.method === 'PATCH' && technician) {
      const item = await body(request); const fullName = text(item.fullName); const login = text(item.login)?.toLowerCase(); const password = String(item.password || '');
      if (!fullName || !login || (password && password.length < 8)) return json(response, 400, { error: 'valid_technician_data_required' });
      const result = await pool.query(`UPDATE technicians SET full_name=$2, login=$3, email=$4, phone=$5, password_hash=COALESCE($6,password_hash), updated_at=now()
        WHERE id=$1 AND company_id=$7 RETURNING id, full_name, login, email, phone, active`, [Number(technician[1]), fullName, login, text(item.email), text(item.phone), password ? hashPassword(password) : null, user.companyId]);
      if (!result.rows[0]) return json(response, 404, { error: 'technician_not_found' });
      return json(response, 200, { technician: result.rows[0] });
    }
    if (request.method === 'DELETE' && technician) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const owner = await client.query('SELECT id FROM technicians WHERE id=$1 AND company_id=$2 FOR UPDATE', [Number(technician[1]), user.companyId]);
        if (!owner.rows[0]) { await client.query('ROLLBACK'); return json(response, 404, { error: 'technician_not_found' }); }
        await client.query('DELETE FROM team_compositions WHERE technician_id=$1', [Number(technician[1])]);
        const result = await client.query('DELETE FROM technicians WHERE id=$1 AND company_id=$2 RETURNING id', [Number(technician[1]), user.companyId]);
        await client.query('COMMIT');
        return json(response, 200, { deleted: true, id: result.rows[0].id });
      } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    }    if (request.method === 'POST' && url.pathname === '/assistants') {
      const item = await body(request); const fullName = text(item.fullName);
      if (!fullName) return json(response, 400, { error: 'assistant_name_required' });
      const result = await pool.query('INSERT INTO assistants (company_id, full_name, phone) VALUES ($1,$2,$3) RETURNING id, full_name, phone, active', [user.companyId, fullName, text(item.phone)]);
      return json(response, 201, { assistant: result.rows[0] });
    }
    const assistantCert = url.pathname.match(/^\/assistants\/(\d+)\/certifications$/);
    if (request.method === 'POST' && assistantCert) {
      const item = await body(request); const assistantId = Number(assistantCert[1]); const type = text(item.type)?.toUpperCase(); const completedOn = text(item.completedOn);
      if (!TYPES.includes(type) || !/^\d{4}-\d{2}-\d{2}$/.test(completedOn || '')) return json(response, 400, { error: 'certification_type_and_completion_date_required' });
      const owner = await pool.query('SELECT id FROM assistants WHERE id=$1 AND company_id=$2', [assistantId, user.companyId]);
      if (!owner.rows[0]) return json(response, 404, { error: 'assistant_not_found' });
      const expiresOn = expiry(type, completedOn, text(item.expiresOn));
      const result = await pool.query(`INSERT INTO assistant_certifications (assistant_id, certification_type, completed_on, expires_on, certificate_name)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (assistant_id, certification_type) DO UPDATE SET completed_on=EXCLUDED.completed_on, expires_on=EXCLUDED.expires_on, certificate_name=EXCLUDED.certificate_name, active=true, updated_at=now()
        RETURNING id, assistant_id, certification_type, completed_on, expires_on, certificate_name`, [assistantId, type, completedOn, expiresOn, text(item.certificateName)]);
      return json(response, 200, { certification: { ...result.rows[0], ...certificationStatus(result.rows[0]) } });
    }    const composition = url.pathname.match(/^\/teams\/(\d+)\/composition$/);
    if (request.method === 'POST' && composition) {
      const item = await body(request); const teamId = Number(composition[1]); const technicianId = Number(item.technicianId); const assistantId = Number(item.assistantId);
      const [team, technician, assistant] = await Promise.all([
        pool.query('SELECT id FROM teams WHERE id=$1 AND company_id=$2 AND active=true', [teamId, user.companyId]),
        pool.query('SELECT id FROM technicians WHERE id=$1 AND company_id=$2 AND active=true', [technicianId, user.companyId]),
        pool.query('SELECT id FROM assistants WHERE id=$1 AND company_id=$2 AND active=true', [assistantId, user.companyId]),
      ]);
      if (!team.rows[0] || !technician.rows[0] || !assistant.rows[0]) return json(response, 400, { error: 'valid_team_technician_and_assistant_required' });
      const result = await pool.query(`INSERT INTO team_compositions (team_id, technician_id, assistant_id) VALUES ($1,$2,$3)
        ON CONFLICT (team_id) DO UPDATE SET technician_id=EXCLUDED.technician_id, assistant_id=EXCLUDED.assistant_id, updated_at=now()
        RETURNING team_id, technician_id, assistant_id`, [teamId, technicianId, assistantId]);
      return json(response, 200, { composition: result.rows[0] });
    }
    const team = url.pathname.match(/^\/teams\/(\d+)$/);
    if (request.method === 'DELETE' && team) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const owner = await client.query('SELECT id FROM teams WHERE id=$1 AND company_id=$2 FOR UPDATE', [Number(team[1]), user.companyId]);
        if (!owner.rows[0]) { await client.query('ROLLBACK'); return json(response, 404, { error: 'team_not_found' }); }
        await client.query('UPDATE users SET team_id=NULL WHERE team_id=$1', [Number(team[1])]);
        await client.query('UPDATE agenda_services SET team_id=NULL WHERE team_id=$1', [Number(team[1])]);
        await client.query('DELETE FROM team_compositions WHERE team_id=$1', [Number(team[1])]);
        const result = await client.query('DELETE FROM teams WHERE id=$1 AND company_id=$2 RETURNING id', [Number(team[1]), user.companyId]);
        await client.query('COMMIT');
        return json(response, 200, { deleted: true, id: result.rows[0].id });
      } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
    }    const cert = url.pathname.match(/^\/technicians\/(\d+)\/certifications$/);
    if (request.method === 'POST' && cert) {
      const item = await body(request); const technicianId = Number(cert[1]); const type = text(item.type)?.toUpperCase(); const completedOn = text(item.completedOn);
      if (!TYPES.includes(type) || !/^\d{4}-\d{2}-\d{2}$/.test(completedOn || '')) return json(response, 400, { error: 'certification_type_and_completion_date_required' });
      const owner = await pool.query('SELECT id FROM technicians WHERE id=$1 AND company_id=$2', [technicianId, user.companyId]);
      if (!owner.rows[0]) return json(response, 404, { error: 'technician_not_found' });
      const expiresOn = expiry(type, completedOn, text(item.expiresOn));
      const result = await pool.query(`INSERT INTO technician_certifications (technician_id, certification_type, completed_on, expires_on, certificate_name)
        VALUES ($1,$2,$3,$4,$5) ON CONFLICT (technician_id, certification_type) DO UPDATE SET completed_on=EXCLUDED.completed_on, expires_on=EXCLUDED.expires_on, certificate_name=EXCLUDED.certificate_name, active=true, updated_at=now()
        RETURNING id, technician_id, certification_type, completed_on, expires_on, certificate_name`, [technicianId, type, completedOn, expiresOn, text(item.certificateName)]);
      return json(response, 200, { certification: { ...result.rows[0], ...certificationStatus(result.rows[0]) } });
    }
    return false;
  } catch (error) {
    console.error(error.message);
    return json(response, error.code === '23505' ? 409 : 500, { error: error.code === '23505' ? 'duplicate_or_person_already_assigned' : 'internal_error' });
  }
}

module.exports = { handleTeamManagement, certificationStatus, expiry };
