import fs from 'fs';
import readline from 'readline';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function dryRun() {
  console.log('Connecting to live database...');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
    multipleStatements: true,
  });

  const [packetRes] = await connection.query(`SHOW VARIABLES LIKE 'max_allowed_packet'`);
  console.log('Server max_allowed_packet:', (packetRes[0].Value / 1024 / 1024).toFixed(2), 'MB');

  console.log('\n--- DRY RUN START (with transaction & ROLLBACK) ---');
  await connection.query('START TRANSACTION');
  await connection.query('SET FOREIGN_KEY_CHECKS = 0');
  await connection.query('SET UNIQUE_CHECKS = 0');

  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  const tableStats = new Map();
  let insertCount = 0;
  let totalAffectedRows = 0;

  for await (const line of rl) {
    if (line.startsWith('INSERT INTO `')) {
      insertCount++;
      const match = line.match(/^INSERT INTO `([^`]+)`(.*)$/);
      if (!match) continue;
      const tbl = match[1];
      const rest = match[2];

      const ignoreSql = `INSERT IGNORE INTO \`${tbl}\`${rest}`;
      if (!tableStats.has(tbl)) {
        tableStats.set(tbl, { inserts: 0, newRows: 0, errors: [] });
      }

      const stat = tableStats.get(tbl);
      stat.inserts++;

      try {
        const [res] = await connection.query(ignoreSql);
        stat.newRows += res.affectedRows;
        totalAffectedRows += res.affectedRows;
      } catch (err) {
        console.error(`Error in table ${tbl} at insert #${stat.inserts}:`, err.message);
        stat.errors.push(err.message);
      }
    }
  }

  console.log(`\nProcessed ${insertCount} INSERT statements.`);
  console.log(`Total new rows that would be inserted across all tables: ${totalAffectedRows}`);

  console.log('\nDetailed Breakdown per Table:');
  for (const [tbl, stat] of tableStats.entries()) {
    console.log(`- ${tbl.padEnd(35)}: ${stat.newRows} new rows to insert (from ${stat.inserts} statements)${stat.errors.length > 0 ? ` [ERRORS: ${stat.errors.length}]` : ''}`);
  }

  console.log('\nRolling back dry run transaction...');
  await connection.query('ROLLBACK');
  await connection.query('SET FOREIGN_KEY_CHECKS = 1');
  await connection.query('SET UNIQUE_CHECKS = 1');
  console.log('Rollback complete! No data was modified.');

  await connection.end();
}

dryRun().catch(err => {
  console.error('Fatal Dry Run Error:', err);
  process.exit(1);
});
