const fs = require('node:fs/promises');
const path = require('node:path');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const migrations = [
  '067_dutos_evidencias_email',
  '069_pressao_como_checklist_corretivo',
  '070_pmoc_assinatura_destinatarios',
  '071_qai_campaign_team5_and_lab_reports',
  '072_room_evaluation_room_qr_code',
  '073_pmoc_partial_signing',
  '074_task_push_notifications',
  '075_unit_location_codes',
  '076_unit_optional_address',
  '077_app_sync_idempotency',
  '078_restore_filter_checklist',
  '079_restore_missing_checklists',
  '080_filter_without_sector_signature',
  '081_uel_import_exceptions',
  '082_frota_aehu',
  '083_criticidade_hu',
];

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(71071)');
    await client.query(`CREATE TABLE IF NOT EXISTS pmocsys_schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    for (const version of migrations) {
      const applied = await client.query('SELECT 1 FROM pmocsys_schema_migrations WHERE version=$1', [version]);
      if (applied.rowCount) continue;
      const sql = await fs.readFile(path.join(__dirname, '..', 'database', 'migrations', `${version}.sql`), 'utf8');
      await client.query(sql);
      await client.query('INSERT INTO pmocsys_schema_migrations (version) VALUES ($1)', [version]);
      console.log(`Applied database migration ${version}`);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

main().catch((error) => {
  console.error('Database migration failed', error);
  process.exitCode = 1;
}).finally(() => pool.end());
