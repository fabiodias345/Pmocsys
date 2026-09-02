const http = require('node:http');
const { handle } = require('./app');

function createServer() {
  return http.createServer((request, response) => handle(request, response));
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, () => {
    console.log(`pmocsys-api listening on ${port}`);
  });
}

module.exports = { createServer };