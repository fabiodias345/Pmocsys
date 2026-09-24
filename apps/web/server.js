const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png' };

http.createServer((request, response) => {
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
  response.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store, max-age=0' });
  if (path.extname(file) === '.html') {
    const apiBaseUrl = JSON.stringify(process.env.API_BASE_URL || 'http://localhost:3003');
    const html = fs.readFileSync(file, 'utf8').replace('</head>', `<script>window.PMOC_API_BASE_URL=${apiBaseUrl};</script></head>`);
    response.end(html);
    return;
  }
  fs.createReadStream(file).pipe(response);
}).listen(Number(process.env.WEB_PORT || 4173), () => {
  console.log(`pmocsys-web listening on ${process.env.WEB_PORT || 4173}`);
});
