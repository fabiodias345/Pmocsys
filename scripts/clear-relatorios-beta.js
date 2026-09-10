const { pool } = require('../apps/api/src/db');
async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orders = await client.query("DELETE FROM service_orders WHERE notes='[DEMO_RELATORIOS_BETA]' RETURNING id");
    const records = await client.query("DELETE FROM pmoc_records WHERE details->>'demo_beta'='true' RETURNING id");
    await client.query('COMMIT');
    console.log(JSON.stringify({ removedServiceOrders: orders.rowCount, removedRecords: records.rowCount }));
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); await pool.end(); }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
