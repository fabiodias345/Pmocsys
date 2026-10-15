const fs = require('node:fs');
const path = require('node:path');
const { pool } = require('../apps/api/src/db');

const [sourcePath, clientName = 'Hospital Universitário', unitName = 'HU', establishmentCode = 'HU'] = process.argv.slice(2);
if (!sourcePath) throw new Error('Uso: node scripts/importar-frota.js <maquinas.csv> [cliente] [unidade] [HU|AEHU]');
const requestedEstablishmentCode = establishmentCode.toUpperCase();

function parseCsv(text) {
  const records = [];
  let record = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field === '') {
      quoted = true;
    } else if (character === ';') {
      record.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else {
      field += character;
    }
  }

  if (field || record.length) {
    record.push(field);
    records.push(record);
  }

  const headers = records.shift()?.map((header, index) => (
    index === 0 ? header.replace(/^\uFEFF/, '').trim() : header.trim()
  )) || [];
  if (!headers.includes('Fuel')) throw new Error('Arquivo CSV sem a coluna Fuel.');

  return records
    .filter((values) => values.some((value) => value.trim()))
    .map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ''])));
}

const rawRows = parseCsv(fs.readFileSync(path.resolve(sourcePath), 'utf8'));
const seenFuel = new Set();
const sectorLabels = { CC: 'Centro Cirúrgico', CME: 'CME', UTI: 'UTI', PS: 'Pronto-Socorro', RX: 'Radiologia' };
function locationFromSource(value) {
  const location = String(value || '').trim();
  if (!['AEHU', 'HE'].includes(requestedEstablishmentCode)) return location || null;
  const parts = location.split('/').map((part) => part.trim()).filter(Boolean);
  return ['AEHU', 'HE', 'AHE'].includes(parts[0]?.toUpperCase()) ? parts[1] || null : location || null;
}
function sectorFromLocation(value) {
  const parts = String(value || '').split('/').map((part) => part.trim()).filter(Boolean);
  const code = parts.find((part) => !['HU', 'HE', 'AEHU', 'AHE'].includes(part.toUpperCase())) || null;
  return code ? sectorLabels[code.toUpperCase()] || code : null;
}
const equipment = rawRows.filter((row) => Object.values(row).some((value) => String(value).trim())).map((row) => {
  const sourceFuel = String(row.Fuel ?? '').trim();
  const tag = sourceFuel && !seenFuel.has(sourceFuel) ? sourceFuel : null;
  if (sourceFuel) seenFuel.add(sourceFuel);
  const location = locationFromSource(row.Localizacao);
  return { tag, location, sector: sectorFromLocation(location), model: String(row.Modelo ?? '').trim() || null, manufacturer: String(row.Marca ?? '').trim() || null, serialNumber: String(row.Serie ?? '').trim() || null, criticality: String(row.Criticidade ?? '').trim() || null, capacityLabel: String(row.Capacidade ?? '').trim() || null };
});

(async () => {
  const code = requestedEstablishmentCode;
  if (!['HU', 'AEHU', 'HE'].includes(code)) throw new Error('Estabelecimento deve ser HU ou AEHU.');
  const internalCode = code === 'HE' ? 'AEHU' : code;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const company = await client.query('SELECT id FROM companies ORDER BY id LIMIT 1');
    if (!company.rows[0]) throw new Error('Nenhuma empresa cadastrada para receber a frota.');
    const companyId = company.rows[0].id;
    const establishment = await client.query('INSERT INTO establishments (company_id, code, name) VALUES ($1, $2, $3) ON CONFLICT (company_id, code) DO UPDATE SET name = EXCLUDED.name RETURNING id', [companyId, internalCode, internalCode]);
    const establishmentId = establishment.rows[0].id;
    let result = await client.query('SELECT id FROM clients WHERE company_id = $1 AND name = $2 LIMIT 1', [companyId, clientName]);
    const clientId = result.rows[0]?.id || (await client.query('INSERT INTO clients (company_id, name, document) VALUES ($1, $2, $3) RETURNING id', [companyId, clientName, `IMPORTACAO-FROTA-${internalCode}`])).rows[0].id;
    result = await client.query('SELECT id FROM units WHERE client_id = $1 AND name = $2 LIMIT 1', [clientId, unitName]);
    const unitId = result.rows[0]?.id || (await client.query('INSERT INTO units (client_id, establishment_id, name, address_line, city, state) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id', [clientId, establishmentId, unitName, 'Endereco nao informado', 'Londrina', 'PR'])).rows[0].id;
    await client.query('UPDATE units SET establishment_id = $1 WHERE id = $2', [establishmentId, unitId]);
    await client.query('DELETE FROM equipment WHERE unit_id = $1 AND tag IS NULL', [unitId]);
    await client.query(`INSERT INTO equipment (unit_id, establishment_id, sector, tag, manufacturer, model, serial_number, location, criticality, capacity_label)
      SELECT $1, $2, item.sector, item.tag, item.manufacturer, item.model, item."serialNumber", item.location, item.criticality, item."capacityLabel"
      FROM jsonb_to_recordset($3::jsonb) AS item(sector text, tag text, manufacturer text, model text, "serialNumber" text, location text, criticality text, "capacityLabel" text)
      ON CONFLICT (unit_id, tag) DO UPDATE SET establishment_id = EXCLUDED.establishment_id, sector = EXCLUDED.sector, manufacturer = EXCLUDED.manufacturer, model = EXCLUDED.model, serial_number = EXCLUDED.serial_number, location = EXCLUDED.location, criticality = EXCLUDED.criticality, capacity_label = EXCLUDED.capacity_label`, [unitId, establishmentId, JSON.stringify(equipment)]);
    await client.query('COMMIT');
    console.log(JSON.stringify({ imported: equipment.length, clientName, unitName, establishmentCode: internalCode }));
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); await pool.end(); }
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
