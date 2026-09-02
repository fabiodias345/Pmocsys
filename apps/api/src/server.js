const http = require('node:http');

function createServer() {
  return http.createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/health') {
      const body = JSON.stringify({ service: 'pmocsys-api', status: 'ok' });
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(body);
      return;
    }

    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'not_found' }));
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, () => {
    console.log(`pmocsys-api listening on ${port}`);
  });
}

module.exports = { createServer };
