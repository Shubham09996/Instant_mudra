import pool from '../src/config/db.js';

async function main() {
  const [tables] = await pool.query('SHOW TABLES');
  const tableKey = Object.keys(tables[0])[0];
  const allTables = tables.map(t => t[tableKey]);

  const preserveTables = ['panel_users', 'api_rate_card', 'admin_users'];
  const leadTables = allTables.filter(t => !preserveTables.includes(t));

  console.log('=== STARTING DATABASE CLEANUP: DELETING ALL LEADS ===');
  console.log('Preserving staff/system tables:', preserveTables);
  console.log('Target tables to clear:', leadTables);

  const connection = await pool.getConnection();

  try {
    await connection.query('SET FOREIGN_KEY_CHECKS = 0');
    console.log('\n[✓] Disabled Foreign Key Checks');

    for (const table of leadTables) {
      try {
        await connection.query(`TRUNCATE TABLE \`${table}\``);
        console.log(`[✓] Truncated table: ${table}`);
      } catch (err) {
        console.warn(`[!] TRUNCATE failed for ${table} (${err.message}). Attempting DELETE FROM...`);
        await connection.query(`DELETE FROM \`${table}\``);
        await connection.query(`ALTER TABLE \`${table}\` AUTO_INCREMENT = 1`);
        console.log(`[✓] Cleared and reset table: ${table}`);
      }
    }

    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('[✓] Re-enabled Foreign Key Checks');

    console.log('\n=== VERIFYING FINAL DATABASE ROW COUNTS ===');
    for (const t of allTables) {
      const [countRes] = await connection.query(`SELECT COUNT(*) as cnt FROM \`${t}\``);
      const isPreserved = preserveTables.includes(t);
      const status = isPreserved ? `[PRESERVED] ${countRes[0].cnt} rows` : `[CLEARED] ${countRes[0].cnt} rows`;
      console.log(`- ${t.padEnd(35)} : ${status}`);
    }

    console.log('\n=== ALL LEADS AND LEAD-RELATED DATA SUCCESSFULLY DELETED ===');
  } catch (error) {
    console.error('Error during cleanup:', error);
    await connection.query('SET FOREIGN_KEY_CHECKS = 1');
    throw error;
  } finally {
    connection.release();
    process.exit(0);
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
