import pool from '../src/config/db.js';

async function main() {
  const [tables] = await pool.query('SHOW TABLES');
  const tableKey = Object.keys(tables[0])[0];
  
  console.log('=== ALL DATABASE TABLES & ROW COUNTS ===');
  for (const t of tables) {
    const tableName = t[tableKey];
    try {
      const [countRes] = await pool.query(`SELECT COUNT(*) as cnt FROM \`${tableName}\``);
      console.log(`${tableName.padEnd(35)}: ${countRes[0].cnt} rows`);
    } catch (e) {
      console.log(`${tableName.padEnd(35)}: ERROR (${e.message})`);
    }
  }

  process.exit(0);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
