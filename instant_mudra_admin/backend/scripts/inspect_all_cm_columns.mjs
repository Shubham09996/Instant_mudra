import pool from '../src/config/db.js';

async function main() {
  const [tables] = await pool.query('SHOW TABLES');
  const tableKey = Object.keys(tables[0])[0];

  console.log('=== CHECKING ALL TABLES FOR credit_assigned_to OR credit_manager_id ===');
  for (const row of tables) {
    const table = row[tableKey];
    const [cols] = await pool.query(`DESCRIBE \`${table}\``);
    const cmCols = cols.filter(c => 
      c.Field === 'credit_manager_id' || 
      c.Field === 'credit_assigned_to' || 
      c.Field === 'credit_officer' ||
      c.Field === 'assigned_cm_id' ||
      c.Field === 'cm_id'
    ).map(c => c.Field);

    if (cmCols.length > 0) {
      console.log(`Table ${table} has columns:`, cmCols);
      for (const col of cmCols) {
        const [counts] = await pool.query(`SELECT \`${col}\`, COUNT(*) as cnt FROM \`${table}\` GROUP BY \`${col}\``);
        console.log(`  Values in ${table}.${col}:`, counts);
      }
    }
  }

  process.exit(0);
}

main();
