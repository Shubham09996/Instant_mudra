import pool from '../src/config/db.js';

async function main() {
  const [tables] = await pool.query('SHOW TABLES');
  const tableKey = Object.keys(tables[0])[0];
  
  console.log('=== SEARCHING FOR RITIK & SANJANA IN ALL TABLES ===');
  
  for (const row of tables) {
    const table = row[tableKey];
    const [cols] = await pool.query(`DESCRIBE \`${table}\``);
    
    // Check if table has text or int columns where ritik/sanjana or id 2 / 4 could be
    const textCols = cols.filter(c => c.Type.includes('varchar') || c.Type.includes('text') || c.Type.includes('enum')).map(c => c.Field);
    
    for (const col of textCols) {
      const [matches] = await pool.query(`SELECT * FROM \`${table}\` WHERE \`${col}\` LIKE '%ritik%' OR \`${col}\` LIKE '%sanjana%' LIMIT 20`);
      if (matches.length > 0) {
        console.log(`Found ${matches.length} matches in table "${table}", column "${col}":`);
        console.log(matches.map(m => ({ id: m.id, [col]: m[col], ...m })));
      }
    }
  }

  // Also check telecallers, fcu_users, field_users, collection_officers, dsa_users, account_panel_users, admin_users
  console.log('=== CHECKING ALL EMPLOYEE ROSTERS ===');
  const rosters = ['telecallers', 'fcu_users', 'field_users', 'credit_managers', 'collection_officers', 'dsa_users', 'account_panel_users', 'admin_users'];
  for (const r of rosters) {
    try {
      const [rows] = await pool.query(`SELECT * FROM \`${r}\``);
      console.log(`Table ${r} (${rows.length} rows):`);
      console.table(rows);
    } catch (e) {
      console.log(`Table ${r} does not exist:`, e.message);
    }
  }

  process.exit(0);
}

main();
