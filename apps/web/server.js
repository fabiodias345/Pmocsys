const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const webVersion = String(Date.now());
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4' };

function serveVideo(request, response, file, cacheControl) {
  const { size } = fs.statSync(file);
  const headers = { 'content-type': 'video/mp4', 'cache-control': cacheControl, 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff' };
  // shortcut: serve one byte range, add multipart support if a client needs it.
  const range = request.method === 'GET' && /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || '');
  let start = 0;
  let end = size - 1;
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else {
      start = Math.max(0, size - Number(range[2]));
    }
    if (start > end) {
      response.writeHead(416, { ...headers, 'content-range': `bytes */${size}` });
      return response.end();
    }
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
  }
  response.writeHead(headers['content-range'] ? 206 : 200, { ...headers, 'content-length': end - start + 1 });
  if (request.method === 'HEAD' || !size) return response.end();
  const stream = fs.createReadStream(file, { start, end });
  response.once('close', () => stream.destroy());
  stream.on('error', (error) => response.destroy(error));
  stream.pipe(response);
}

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
  if (contentType === 'video/mp4') return serveVideo(request, response, file, cacheControl);
  const isJourneyPage = file === path.join(root, 'caminho-do-ar', 'index.html');
  const frameAncestors = isJourneyPage ? "'self'" : "'none'";
  response.writeHead(200, { 'content-type': contentType, 'cache-control': cacheControl, 'x-content-type-options': 'nosniff', 'x-frame-options': isJourneyPage ? 'SAMEORIGIN' : 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin', 'content-security-policy': `default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; media-src 'self' blob:; frame-src 'self' blob:; connect-src 'self' http://localhost:3003 http://localhost:8765 http://127.0.0.1:8765; object-src 'none'; base-uri 'self'; frame-ancestors ${frameAncestors}; form-action 'self'` });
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
