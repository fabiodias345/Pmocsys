const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const webVersion = String(Date.now());
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

http.createServer((request, response) => {
  if (request.url?.split('?')[0] === '/version') {
    response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    response.end(webVersion);
    return;
  }
  const requested = request.url === '/' ? '/index.html' : request.url.split('?')[0];
  let file = path.resolve(root, `.${requested}`);
  if (!file.startsWith(root) || !fs.existsSync(file)) {
    response.writeHead(404);
    response.end('Not found');
    return;
  }
  if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) {
    response.writeHead(404);
    response.end('Not found');
    return;
  }
  const contentType = types[path.extname(file)] || 'application/octet-stream';
  const cacheControl = ['.html', '.js', '.css'].includes(path.extname(file)) ? 'no-store' : 'public, max-age=300';
  response.writeHead(200, { 'content-type': contentType, 'cache-control': cacheControl, 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin', 'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; media-src 'self' blob:; frame-src 'self' blob:; connect-src 'self' http://localhost:3003 http://localhost:8765 http://127.0.0.1:8765; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" });
  if (path.extname(file) === '.html') {
    const apiBaseUrl = JSON.stringify(process.env.API_BASE_URL || (process.env.NODE_ENV === 'production' ? '/api' : 'http://localhost:3003'));
    const html = fs.readFileSync(file, 'utf8').replace('</head>', `<script>window.PMOC_API_BASE_URL=${apiBaseUrl};window.PMOC_WEB_VERSION=${JSON.stringify(webVersion)};</script></head>`);
    response.end(html);
    return;
  }
  fs.createReadStream(file).pipe(response);
}).listen(Number(process.env.WEB_PORT || 4173), () => {
  console.log(`pmocsys-web listening on ${process.env.WEB_PORT || 4173}`);
});
