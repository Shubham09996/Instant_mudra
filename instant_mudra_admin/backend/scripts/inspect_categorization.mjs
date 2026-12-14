import pool from '../src/config/db.js';

async function main() {
  const [tables] = await pool.query('SHOW TABLES');
  const tableKey = Object.keys(tables[0])[0];
  const allTables = tables.map(t => t[tableKey]);

  const preserveTables = ['panel_users', 'api_rate_card', 'admin_users'];
  const leadTables = allTables.filter(t => !preserveTables.includes(t));

  console.log('Preserved tables:', preserveTables);
  console.log('Lead tables to clear (count: ' + leadTables.length + '):');
  console.log(leadTables);

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
