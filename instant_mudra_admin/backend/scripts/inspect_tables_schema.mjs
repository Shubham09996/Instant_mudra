import pool from '../src/config/db.js';

async function main() {
  const [tables] = await pool.query('SHOW TABLES');
  const tableKey = Object.keys(tables[0])[0];
  console.log('=== ALL TABLES IN DATABASE ===');
  console.log(tables.map(t => t[tableKey]));

  for (const row of tables) {
    const table = row[tableKey];
    const [cols] = await pool.query(`DESCRIBE \`${table}\``);
    const hasCmOrStaff = cols.some(c => 
      c.Field.includes('credit') || 
      c.Field.includes('officer') || 
      c.Field.includes('manager') || 
      c.Field.includes('reviewed') || 
      c.Field.includes('assign') ||
      c.Field.includes('staff') ||
      c.Field.includes('allocated') ||
      c.Field.includes('agent')
    );
    if (hasCmOrStaff) {
      console.log(`\n--- TABLE: ${table} ---`);
      console.log(cols.map(c => `${c.Field} (${c.Type})`).join(', '));
    }
  }

  process.exit(0);
}

main();
