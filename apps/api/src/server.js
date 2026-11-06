const http = require('node:http');
const { handle } = require('./app');
const { handleServiceOrders } = require('./service-orders');
const { handleUelImportExceptions } = require('./uel-import-exceptions');
const { parseServiceOrder } = require('./service-order-ai');
const { handleAgenda } = require('./agenda');
const { handleCompanyProfile } = require('./company-profile');
const { handleTeamManagement } = require('./team-management');
const { verifyToken } = require('./security');
const { handleAdminUsers } = require('./admin-users');
const { handlePayments } = require('./payments');
const { handleAppRoutes } = require('./app-routes');
const { handleDashboardSummary } = require('./dashboard-summary');
const { handleReports } = require('./reports');
const { handleFinancialReports } = require('./financial-reports');
const { handleRoomEvaluations } = require('./room-evaluations');
const { handleGmailEmail } = require('./gmail-email');
const { fullAdmin, technicalAdmin } = require('./access');
const { uploadFiles, serveFile } = require('./robot-evidence');
const { labLink } = require('./air-quality-lab');
const { handlePmocClosing, createMonthlyDossier, previousPeriod } = require('./pmoc-closing');
const { dispatchTaskPush } = require('./task-push');
const loginAttempts = new Map();

const ALLOWED_ORIGINS = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173'];
function corsOrigin(request) { return ALLOWED_ORIGINS.includes(request.headers.origin) ? request.headers.origin : 'http://localhost:4173'; }
function serviceOrderUser(request) { const header = request.headers.authorization || ''; return verifyToken(header.startsWith('Bearer ') ? header.slice(7) : null); }
function appUser(request) { return serviceOrderUser(request); }
function forbidden(request, response) { response.writeHead(403, { 'content-type': 'application/json', 'access-control-allow-origin': corsOrigin(request) }); response.end(JSON.stringify({ error: 'forbidden' })); }
function unauthorized(request, response) { response.writeHead(401, { 'content-type': 'application/json', 'access-control-allow-origin': corsOrigin(request) }); response.end(JSON.stringify({ error: 'unauthorized' })); }

function createServer() {
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    response.setHeader('x-content-type-options', 'nosniff');
    response.setHeader('x-frame-options', 'DENY');
    response.setHeader('referrer-policy', 'strict-origin-when-cross-origin');
    if (Number(request.headers['content-length'] || 0) > 32 * 1024 * 1024) { request.resume(); response.writeHead(413, { 'content-type': 'application/json' }); return response.end('{"error":"payload_too_large"}'); }
    if (request.method === 'POST' && (['/auth/login', '/auth/web-login', '/app/login'].includes(url.pathname) || url.pathname.startsWith('/evidence-upload/'))) {
      const key = request.socket.remoteAddress || 'unknown'; const now = Date.now(); const state = loginAttempts.get(key);
      if (!state || now - state.startedAt >= 60_000) loginAttempts.set(key, { startedAt: now, count: 1 });
      else if (state.count >= 10) { request.resume(); response.writeHead(429, { 'content-type': 'application/json', 'retry-after': '60' }); return response.end('{"error":"rate_limited"}'); }
      else state.count += 1;
    }
    if (url.pathname === '/auth/google/callback') return handleGmailEmail(request, response, null, url);
    const qaiLabMatch = url.pathname.match(/^\/qai-lab\/([A-Za-z0-9_-]{32,})$/);
    if (qaiLabMatch) return labLink(request, response, qaiLabMatch[1]);
    if (url.pathname.startsWith('/email/gmail') && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); const handled = await handleGmailEmail(request, response, user, url); if (handled !== false) return handled; }
    if (url.pathname.startsWith('/service-prices') && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); const handled = await handlePayments(request, response, user, url); if (handled !== false) return handled; }
    if ((url.pathname === '/admin-users' || url.pathname.match(/^\/admin-users\/\d+(?:\/resend-verification)?$/)) && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); const handled = await handleAdminUsers(request, response, user, url); if (handled !== false) return handled; }
    if (url.pathname === '/service-orders/parse' && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); if (!technicalAdmin(user)) return forbidden(request, response); return parseServiceOrder(request, response, user); }
    if (url.pathname === '/company-profile' && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); return handleCompanyProfile(request, response, user, url); }
    if ((url.pathname === '/service-orders' || url.pathname === '/service-orders/uel-import' || url.pathname.match(/^\/service-orders\/\d+$/)) && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); const handled = await handleServiceOrders(request, response, user, url); if (handled !== false) return handled; }
    if (url.pathname.startsWith('/uel-import/exceptions') && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); const handled = await handleUelImportExceptions(request, response, user, url); if (handled !== false) return handled; }
    if ((url.pathname === '/team-management' || url.pathname === '/team-management/restore-fixed' || url.pathname === '/team-rotation' || url.pathname === '/team-rotation/apply' || url.pathname === '/team-rotation/seed-demo' || url.pathname === '/technicians' || url.pathname.match(/^\/technicians\/\d+(?:\/certifications)?$/) || url.pathname.startsWith('/assistants') || url.pathname.match(/^\/teams\/\d+(?:\/composition)?$/)) && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); const handled = await handleTeamManagement(request, response, user, url); if (handled !== false) return handled; }
    if ((url.pathname === '/teams' || url.pathname.startsWith('/teams/') || url.pathname.startsWith('/agenda') || url.pathname.match(/^\/users\/\d+\/team$/)) && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); const handled = await handleAgenda(request, response, user, url); if (handled !== false) return handled; }
    if (url.pathname === '/dashboard/summary' && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); return handleDashboardSummary(request, response, user, url); }
    if ((url.pathname === '/financial/monthly-summary' || url.pathname === '/financial/monthly-summary/pdf') && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); return handleFinancialReports(request, response, user, url); }
    if ((url.pathname === '/reports' || url.pathname.match(/^\/reports\/[^/]+\/pdf$/)) && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(request, response); response.setHeader('access-control-allow-origin', corsOrigin(request)); return handleReports(request, response, user, url); }
    if (url.pathname.startsWith('/room-evaluations')) { const user = serviceOrderUser(request); const handled = await handleRoomEvaluations(request, response, user, url); if (handled !== false) return handled; }
    if (url.pathname.startsWith('/app')) { const user = appUser(request); return handleAppRoutes(request, response, user, url); }
    if (url.pathname.startsWith('/pmoc/') || url.pathname === '/webhooks/assinafy') { const user = serviceOrderUser(request); return handlePmocClosing(request, response, user, url); }
    if (url.pathname.match(/^\/evidence-upload\/[A-Z2-9]{8}$/)) return uploadFiles(request, response, url.pathname.split('/').pop());
    if (url.pathname.match(/^\/evidence-files\/[A-Z2-9]{8}\/\d+$/)) return serveFile(request, response, url.pathname.split('/')[2], url.pathname.split('/')[3]);
    return handle(request, response);
  });
}

async function automaticMonthlyClosing() {
  const now = new Date();
  if (now.getDate() !== 1) return;
  const companyIds = (await require('./db').pool.query('SELECT id FROM companies WHERE active=true')).rows;
  for (const company of companyIds) {
    try { await createMonthlyDossier(company.id, previousPeriod()); }
    catch (error) { console.error('PMOC_MONTHLY_CLOSE_ERROR', { companyId: company.id, error: error.message }); }
  }
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3003);
  createServer().listen(port, () => { console.log(`pmocsys-api listening on ${port}`); automaticMonthlyClosing().catch((error) => console.error('PMOC_MONTHLY_CLOSE_BOOT_ERROR', error.message)); });
  setInterval(() => automaticMonthlyClosing().catch((error) => console.error('PMOC_MONTHLY_CLOSE_TIMER_ERROR', error.message)), 60 * 60 * 1000).unref();
  dispatchTaskPush().catch((error) => console.error('TASK_PUSH_BOOT_ERROR', error.message));
  setInterval(() => dispatchTaskPush().catch((error) => console.error('TASK_PUSH_TIMER_ERROR', error.message)), 15 * 1000).unref();
}
module.exports = { createServer };
