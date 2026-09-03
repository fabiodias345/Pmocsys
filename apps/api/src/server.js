const http = require('node:http');
const { handle } = require('./app');
const { handleServiceOrders } = require('./service-orders');
const { parseServiceOrder } = require('./service-order-ai');
const { handleAgenda } = require('./agenda');
const { handleCompanyProfile } = require('./company-profile');
const { verifyToken } = require('./security');

function serviceOrderUser(request) { const header = request.headers.authorization || ''; return verifyToken(header.startsWith('Bearer ') ? header.slice(7) : null); }
function unauthorized(response) { response.writeHead(401, { 'content-type': 'application/json', 'access-control-allow-origin': 'http://localhost:4173' }); response.end(JSON.stringify({ error: 'unauthorized' })); }

function createServer() {
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname === '/service-orders/parse' && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(response); return parseServiceOrder(request, response, user); }
    if (url.pathname === '/company-profile' && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(response); return handleCompanyProfile(request, response, user, url); }
    if (url.pathname === '/service-orders' && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(response); const handled = await handleServiceOrders(request, response, user, url); if (handled !== false) return handled; }
    if ((url.pathname === '/teams' || url.pathname.startsWith('/teams/') || url.pathname.startsWith('/agenda') || url.pathname.match(/^\/users\/\d+\/team$/)) && request.method !== 'OPTIONS') { const user = serviceOrderUser(request); if (!user) return unauthorized(response); const handled = await handleAgenda(request, response, user, url); if (handled !== false) return handled; }
    return handle(request, response);
  });
}

if (require.main === module) { const port = Number(process.env.PORT || 3000); createServer().listen(port, () => console.log(`pmocsys-api listening on ${port}`)); }
module.exports = { createServer };
