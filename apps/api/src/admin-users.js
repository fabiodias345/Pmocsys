const { pool } = require('./db');
const { hashPassword } = require('./security');
const { ADMIN_ROLES, fullAdmin } = require('./access');
const crypto = require('node:crypto');
const { sendVerificationEmail } = require('./verification-email');

const ROLES = ADMIN_ROLES;
const json = (response, status, body, request) => { response.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': (['http://localhost:4173','http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request?.headers?.origin : 'http://localhost:4173'), 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS' }); response.end(JSON.stringify(body)); };
async function body(request) { let raw = ''; for await (const chunk of request) raw += chunk; return raw ? JSON.parse(raw) : {}; }

async function handleAdminUsers(request, response, user, url) {
  if (!url.pathname.match(/^\/admin-users(?:\/\d+|\/\d+\/resend-verification)?$/)) return false;
  if (!fullAdmin(user)) return json(response, 403, { error: 'admin_required' }, request);
  if (request.method === 'GET') {
    const result = await pool.query("SELECT id, full_name, email, phone, role, active, created_at FROM users WHERE company_id=$1 AND role IN ('admin','admin_financial','admin_technical') ORDER BY lower(full_name)", [user.companyId]);
    return json(response, 200, { users: result.rows }, request);
  }
  const userMatch = url.pathname.match(/^\/admin-users\/(\d+)$/);
  const resendMatch = url.pathname.match(/^\/admin-users\/(\d+)\/resend-verification$/);
  if (request.method === 'POST' && resendMatch) {
    try {
      const targetId = Number(resendMatch[1]);
      const target = (await pool.query("SELECT id, full_name, email, active, role FROM users WHERE id=$1 AND company_id=$2 AND role IN ('admin','admin_financial','admin_technical')", [targetId, user.companyId])).rows[0];
      if (!target) return json(response, 404, { error: 'administrative_user_not_found' }, request);
      if (!ROLES.includes(target.role)) return json(response, 409, { error: 'administrative_role_review_required' }, request);
      if (target.active) return json(response, 409, { error: 'email_already_verified' }, request);
      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
      await pool.query("UPDATE users SET email_verification_token_hash=$1, email_verification_expires_at=now() + interval '24 hours' WHERE id=$2", [tokenHash, target.id]);
      await sendVerificationEmail(user.companyId, target.email, target.full_name, token);
      return json(response, 200, { sent: true }, request);
    } catch (error) {
      console.error('admin verification resend failed', { code: error.code, message: error.message });
      const gmailError = String(error.message || '').startsWith('gmail_');
      return json(response, 502, { error: gmailError ? error.message : error.message === 'verification_email_failed:403' ? 'verification_email_failed' : 'verification_email_unavailable' }, request);
    }
  }
  if (request.method === 'PATCH' && userMatch) {
    try {
      const targetId = Number(userMatch[1]);
      const target = (await pool.query("SELECT id, full_name, email, phone, role, active FROM users WHERE id=$1 AND company_id=$2 AND role IN ('admin','admin_financial','admin_technical')", [targetId, user.companyId])).rows[0];
      if (!target) return json(response, 404, { error: 'administrative_user_not_found' }, request);
      const item = await body(request);
      const fullName = String(item.fullName || '').trim();
      const email = String(item.email || '').trim().toLowerCase();
      const phone = String(item.phone || '').trim();
      const password = String(item.password || '');
      const role = targetId === Number(user.id) ? target.role : String(item.role || '');
      if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@uel\.br$/.test(email)) return json(response, 400, { error: 'institutional_email_required' }, request);
      if (!fullName || !phone || (password && password.length < 8) || !ROLES.includes(role)) return json(response, 400, { error: 'valid_administrative_user_required' }, request);
      const emailChanged = email !== target.email.toLowerCase();
      const establishmentCode = role === 'admin_financial' ? 'AEHU' : null;
      const establishment = establishmentCode
        ? (await pool.query('SELECT id FROM establishments WHERE company_id=$1 AND code = ANY($2::text[]) AND active=true ORDER BY CASE WHEN code=$3 THEN 0 ELSE 1 END LIMIT 1', [user.companyId, ['AEHU', 'HE'], establishmentCode])).rows[0]
        : null;
      if (establishmentCode && !establishment) return json(response, 409, { error: 'aehu_establishment_not_found' }, request);
      const verificationToken = emailChanged ? crypto.randomBytes(32).toString('hex') : null;
      const tokenHash = verificationToken ? crypto.createHash('sha256').update(verificationToken).digest('hex') : null;
      const updated = await pool.query(
        `UPDATE users SET full_name=$1,email=$2,phone=$3,role=$4,establishment_id=$5,
         password_hash=COALESCE($6,password_hash),
         active=CASE WHEN $7 THEN false ELSE active END,
         email_verification_token_hash=CASE WHEN $7 THEN $8 ELSE email_verification_token_hash END,
         email_verification_expires_at=CASE WHEN $7 THEN now() + interval '24 hours' ELSE email_verification_expires_at END
         WHERE id=$9 AND company_id=$10 RETURNING id,full_name,email,phone,role,active,establishment_id`,
        [fullName, email, phone, role, establishment?.id || null, password ? hashPassword(password) : null, emailChanged, tokenHash, targetId, user.companyId],
      );
      if (emailChanged) {
        try {
          await sendVerificationEmail(user.companyId, email, fullName, verificationToken);
        } catch (deliveryError) {
          console.error('admin verification email failed', deliveryError.message);
          return json(response, 200, { user: updated.rows[0], email_delivery_error: deliveryError.message }, request);
        }
      }
      return json(response, 200, { user: updated.rows[0], verification_required: emailChanged }, request);
    } catch (error) {
      console.error('admin user update failed', { code: error.code, message: error.message, detail: error.detail });
      return json(response, error.code === '23505' ? 409 : 500, { error: error.code === '23505' ? 'email_already_exists' : 'internal_error' }, request);
    }
  }
  if (request.method === 'DELETE' && userMatch) {
    const targetId = Number(userMatch[1]);
    if (targetId === Number(user.id)) return json(response, 400, { error: 'cannot_delete_current_user' }, request);
    const result = await pool.query("DELETE FROM users WHERE id=$1 AND company_id=$2 AND role IN ('admin','admin_financial','admin_technical') RETURNING id", [targetId, user.companyId]);
    if (!result.rows[0]) return json(response, 404, { error: 'administrative_user_not_found' }, request);
    return json(response, 200, { deleted: true, id: result.rows[0].id }, request);
  }
  if (request.method !== 'POST') return false;
  try {
    const item = await body(request); const fullName = String(item.fullName || '').trim(); const email = String(item.email || '').trim().toLowerCase(); const phone = String(item.phone || '').trim(); const password = String(item.password || ''); const role = String(item.role || '');
    if (!/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@uel\.br$/.test(email)) return json(response, 400, { error: 'institutional_email_required' }, request);
    if (!fullName || !phone || password.length < 8 || !ROLES.includes(role)) return json(response, 400, { error: 'valid_administrative_user_required' }, request);
    const establishmentCode = role === 'admin_financial' ? 'AEHU' : null;
    const establishment = establishmentCode
      ? (await pool.query('SELECT id FROM establishments WHERE company_id=$1 AND code = ANY($2::text[]) AND active=true ORDER BY CASE WHEN code=$3 THEN 0 ELSE 1 END LIMIT 1', [user.companyId, ['AEHU', 'HE'], establishmentCode])).rows[0]
      : null;
    if (establishmentCode && !establishment) return json(response, 409, { error: 'aehu_establishment_not_found' }, request);
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const result = await pool.query("INSERT INTO users (company_id, full_name, email, phone, role, password_hash, active, establishment_id, email_verification_token_hash, email_verification_expires_at) VALUES ($1,$2,$3,$4,$5,$6,false,$7,$8,now() + interval '24 hours') RETURNING id, full_name, email, phone, role, active, establishment_id", [user.companyId, fullName, email, phone, role, hashPassword(password), establishment?.id || null, tokenHash]);
    try {
      await sendVerificationEmail(user.companyId, email, fullName, token);
    } catch (deliveryError) {
      console.error('admin verification email failed', deliveryError.message);
      return json(response, 201, { user: result.rows[0], verification_required: true, email_delivery_error: deliveryError.message }, request);
    }
    const responseBody = { user: result.rows[0], verification_required: true };
    return json(response, 201, responseBody, request);
  } catch (error) {
    console.error('admin user creation failed', { code: error.code, message: error.message, detail: error.detail });
    const duplicate = error.code === '23505';
    const gmailFailure = String(error.message || '').startsWith('gmail_');
    return json(response, duplicate ? 409 : gmailFailure ? 503 : 500, {
      error: duplicate ? 'email_already_exists' : gmailFailure ? error.message : 'internal_error'
    }, request);
  }
}
module.exports = { handleAdminUsers };
