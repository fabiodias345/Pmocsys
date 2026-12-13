const { pool } = require('./db');
const { verifyToken } = require('./security');

const ADMIN_ROLES = ['admin', 'admin_financial'];
const fullAdmin = (user) => user?.role === 'admin';
const aehuAdmin = (user) => user?.role === 'admin_financial';
const webAdmin = (user) => ADMIN_ROLES.includes(user?.role);
const technicalAdmin = webAdmin;
const financialAdmin = fullAdmin;
const sameEstablishment = (user, id) => fullAdmin(user) ||
  (aehuAdmin(user) && user.establishmentId != null && id != null && String(user.establishmentId) === String(id));

const apkTechnician = (user) => user?.role === 'technician' && Boolean(user.technicianId && user.teamId);

async function authenticateRequest(request, channel = 'web') {
  const header = request.headers.authorization || '';
  const token = verifyToken(header.startsWith('Bearer ') ? header.slice(7) : null);
  if (!token) return null;

  if (channel === 'apk') {
    if (!apkTechnician(token) || (token.channel && token.channel !== 'apk')) return null;
    const membership = (await pool.query(
      `SELECT tm.role, tm.establishment_id
       FROM technicians t JOIN team_compositions tc ON tc.technician_id=t.id
       JOIN teams tm ON tm.id=tc.team_id AND tm.company_id=t.company_id
       JOIN establishments e ON e.id=tm.establishment_id AND e.company_id=t.company_id AND e.active=true
       WHERE t.id=$1 AND t.company_id=$2 AND tm.id=$3 AND t.active=true AND tm.active=true`,
      [token.technicianId, token.companyId, token.teamId],
    )).rows[0];
    return membership ? { ...token, teamRole: membership.role, establishmentId: membership.establishment_id } : null;
  }

  // Tokens administrativos antigos também podiam ser emitidos pelo APK.
  if (!webAdmin(token) || token.channel !== 'web' || !token.userId) return null;
  const account = (await pool.query(
    `SELECT u.id, u.role, u.establishment_id, e.code AS establishment_code
     FROM users u LEFT JOIN establishments e ON e.id=u.establishment_id
       AND e.company_id=u.company_id AND e.active=true
     WHERE u.id=$1 AND u.company_id=$2 AND u.active=true AND u.email_verified_at IS NOT NULL`,
    [token.userId, token.companyId],
  )).rows[0];
  if (!account || account.role !== token.role) return null;
  if (aehuAdmin(account) && !['AEHU', 'HE'].includes(account.establishment_code)) return null;
  return { ...token, id: account.id, establishmentId: fullAdmin(account) ? null : account.establishment_id };
}

module.exports = { ADMIN_ROLES, fullAdmin, aehuAdmin, technicalAdmin, financialAdmin, webAdmin, sameEstablishment, apkTechnician, authenticateRequest };
