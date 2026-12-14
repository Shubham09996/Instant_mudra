import pool from '../src/config/db.js';

async function main() {
  const [tables] = await pool.query('SHOW TABLES');
  const tableKey = Object.keys(tables[0])[0];
  
  console.log('=== NON-EMPTY USER/LEAD/COLLECTION TABLES ===');
  for (const t of tables) {
    const tbl = t[tableKey];
    if (['panel_users', 'api_rate_card', 'admin_users'].includes(tbl)) continue;
    const [rows] = await pool.query(`SELECT * FROM \`${tbl}\``);
    if (rows.length > 0) {
      console.log(`\nTable ${tbl} (${rows.length} rows):`);
      console.log(rows);
    }
  }
  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
