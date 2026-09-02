const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ||
    'postgres://pmocsys:pmocsys_local_only@localhost:5434/pmocsys',
});

module.exports = { pool };
