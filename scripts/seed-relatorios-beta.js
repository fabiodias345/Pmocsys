const crypto = require('node:crypto');
const { pool } = require('../apps/api/src/db');

const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(9, 0, 0, 0);
const day = (offset) => { const date = new Date(monthStart); date.setDate(1 + (offset % 20)); return date.toISOString(); };
const details = (teamId, technicianId) => ({ demo_beta: true, team_id: String(teamId), technician_id: technicianId ? String(technicianId) : null, checklistAnswers: [{ demo: true }], photos: [{ demo: true }], signature: { demo: true }, gps: { latitude: -23.31, longitude: -51.16 } });

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const company = (await client.query("SELECT id FROM companies ORDER BY id LIMIT 1")).rows[0];
    if (!company) throw new Error('Nenhuma empresa encontrada.');
    const teams = (await client.query("SELECT t.id,t.name,t.role,t.establishment_id,e.code FROM teams t JOIN establishments e ON e.id=t.establishment_id WHERE t.company_id=$1 AND t.active=true AND t.name !~* '(^|[^0-9])equipe\\s*5($|[^0-9])'", [company.id])).rows;
    const teamFor = (establishmentId, role) => teams.find((team) => team.establishment_id === establishmentId && team.role === role) || teams.find((team) => team.establishment_id === establishmentId && ['AEHU', 'HE'].includes(team.code));
    const equipment = (await client.query(`SELECT e.id,e.establishment_id,e.unit_id FROM equipment e JOIN units u ON u.id=e.unit_id JOIN clients c ON c.id=u.client_id WHERE c.company_id=$1 AND e.active=true ORDER BY e.id`, [company.id])).rows;
    if (!equipment.length) throw new Error('Nenhuma máquina encontrada.');
    let inserted = 0;
    for (const [index, item] of equipment.entries()) {
      const team = teamFor(item.establishment_id, item.establishment_id === 2 ? 'general' : 'filter');
      if (!team) continue;
      const result = await client.query(`INSERT INTO pmoc_records (company_id,establishment_id,equipment_id,record_type,source_type,source_id,performed_at,performed_by,details,record_hash)
        VALUES ($1,$2,$3,'filter_cleaning','demo_beta_filter',$3,$4,'DEMO BETA - Equipe 1',$5,$6) ON CONFLICT DO NOTHING`, [company.id, item.establishment_id, item.id, day(index), JSON.stringify(details(team.id, null)), crypto.randomBytes(16).toString('hex')]);
      inserted += result.rowCount;
    }
    const preventive = equipment.slice(0, Math.min(60, equipment.length));
    for (const [index, item] of preventive.entries()) {
      const team = teamFor(item.establishment_id, item.establishment_id === 2 ? 'general' : 'hygienization');
      if (!team) continue;
      for (const [type, label] of [['hygienization', 'DEMO BETA - Higienização'], ['condenser_cleaning', 'DEMO BETA - Condensadora']]) {
        const result = await client.query(`INSERT INTO pmoc_records (company_id,establishment_id,equipment_id,record_type,source_type,source_id,performed_at,performed_by,details,record_hash)
          VALUES ($1,$2,$3,$4,$5,$3,$6,$7,$8,$9) ON CONFLICT DO NOTHING`, [company.id, item.establishment_id, item.id, type, `demo_beta_${type}`, day(index + 30), label, JSON.stringify(details(team.id, null)), crypto.randomBytes(16).toString('hex')]);
        inserted += result.rowCount;
      }
    }
    const priceRows = (await client.query('SELECT service_type,unit_price,id AS price_id FROM service_prices WHERE company_id=$1', [company.id])).rows;
    const price = Object.fromEntries(priceRows.map((row) => [row.service_type, row]));
    const extras = [['movement', 10], ['duct', 2], ['air_quality', 3]];
    let number = 1;
    for (const [type, count] of extras) for (const item of equipment.slice(0, count)) {
      const team = teamFor(item.establishment_id, item.establishment_id === 2 ? 'general' : type === 'movement' ? 'filter' : 'corrective');
      const servicePrice = price[type]; if (!team || !servicePrice) continue;
      await client.query(`INSERT INTO service_orders (unit_id,establishment_id,request_number,request_date,priority,status,requesting_org,requester_name,execution_location,service_description,quantity,estimated_value,team_name,dispatch_status,service_type,unit_price,price_id,team_id,started_at,completed_at,notes)
        VALUES ($1,$2,$3,current_date,'normal','completed','DEMO BETA','Dados fictícios',COALESCE((SELECT name FROM units WHERE id=$1),'Local demo'),$4,1,$5,$6,'sent',$7,$8,$9,$10,now(),now(),'[DEMO_RELATORIOS_BETA]')`, [item.unit_id, item.establishment_id, `DEMO-${String(number++).padStart(3, '0')}`, `Serviço fictício de ${type}`, servicePrice.unit_price, team.name, type, servicePrice.unit_price, servicePrice.price_id, team.id]);
      inserted += 1;
    }
    await client.query('COMMIT');
    console.log(JSON.stringify({ demo: true, inserted }));
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); await pool.end(); }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
