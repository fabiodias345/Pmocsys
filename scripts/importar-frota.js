const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { pool } = require('../apps/api/src/db');

const [sourcePath, clientName = 'Hospital Universit\u00e1rio', unitName = 'HU'] = process.argv.slice(2);
if (!sourcePath) throw new Error('Uso: node scripts/importar-frota.js <maquinas.xlsx> [cliente] [unidade]');

const python = [
  'import json, sys, pandas as pd',
  'df = pd.read_excel(sys.argv[1]).fillna("")',
  'print(json.dumps(df.to_dict(orient="records"), ensure_ascii=True))',
].join('; ');
const rawRows = JSON.parse(execFileSync('python', ['-c', python, path.resolve(sourcePath)], { encoding: 'utf8' }));
const seenFuel = new Set();
const equipment = rawRows.map((row) => {
  const sourceFuel = String(row.Fuel ?? '').trim();
  const tag = sourceFuel && !seenFuel.has(sourceFuel) ? sourceFuel : null;
  if (sourceFuel) seenFuel.add(sourceFuel);
  return {
    tag,
    location: String(row.Localizacao ?? '').trim() || null,
    model: String(row.Modelo ?? '').trim() || null,
    manufacturer: String(row.Marca ?? '').trim() || null,
    serialNumber: String(row.Serie ?? '').trim() || null,
    criticality: String(row.Criticidade ?? '').trim() || null,
    capacityLabel: String(row.Capacidade ?? '').trim() || null,
  };
});

(async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const company = await client.query('SELECT id FROM companies ORDER BY id LIMIT 1');
    if (!company.rows[0]) throw new Error('Nenhuma empresa cadastrada para receber a frota.');
    const companyId = company.rows[0].id;
    let result = await client.query('SELECT id FROM clients WHERE company_id = $1 AND name = $2 LIMIT 1', [companyId, clientName]);
    const clientId = result.rows[0]?.id || (await client.query(
      'INSERT INTO clients (company_id, name, document) VALUES ($1, $2, $3) RETURNING id',
      [companyId, clientName, 'IMPORTACAO-FROTA-HU'],
    )).rows[0].id;
    result = await client.query('SELECT id FROM units WHERE client_id = $1 AND name = $2 LIMIT 1', [clientId, unitName]);
    const unitId = result.rows[0]?.id || (await client.query(
      'INSERT INTO units (client_id, name, address_line, city, state) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [clientId, unitName, 'Endereco nao informado', 'Londrina', 'PR'],
    )).rows[0].id;
    await client.query('DELETE FROM equipment WHERE unit_id = $1 AND tag IS NULL', [unitId]);
    await client.query(
      `INSERT INTO equipment (unit_id, tag, manufacturer, model, serial_number, location, criticality, capacity_label)
       SELECT $1, item.tag, item.manufacturer, item.model, item."serialNumber", item.location, item.criticality, item."capacityLabel"
       FROM jsonb_to_recordset($2::jsonb) AS item(tag text, manufacturer text, model text, "serialNumber" text, location text, criticality text, "capacityLabel" text)
       ON CONFLICT (unit_id, tag) DO UPDATE SET
         manufacturer = EXCLUDED.manufacturer, model = EXCLUDED.model, serial_number = EXCLUDED.serial_number,
         location = EXCLUDED.location, criticality = EXCLUDED.criticality, capacity_label = EXCLUDED.capacity_label`,
      [unitId, JSON.stringify(equipment)],
    );
    await client.query('COMMIT');
    console.log(JSON.stringify({ imported: equipment.length, clientName, unitName }));
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });