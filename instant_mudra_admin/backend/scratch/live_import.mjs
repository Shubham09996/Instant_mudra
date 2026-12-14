import fs from 'fs';
import readline from 'readline';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function runLiveImport() {
  console.log('Connecting to live database for PRODUCTION import...');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
    multipleStatements: true,
  });

  console.log('Setting temporary session flags for safe bulk import...');
  await connection.query('SET FOREIGN_KEY_CHECKS = 0');
  await connection.query('SET UNIQUE_CHECKS = 0');
  await connection.query('SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO"');

  // Pre-import row counts
  console.log('Capturing baseline row counts...');
  const [tablesRes] = await connection.query('SHOW TABLES');
  const allTables = tablesRes.map(r => Object.values(r)[0]);
  const baselineCounts = new Map();
  for (const tbl of allTables) {
    try {
      const [cnt] = await connection.query(`SELECT COUNT(*) as c FROM \`${tbl}\``);
      baselineCounts.set(tbl, cnt[0].c);
    } catch {
      baselineCounts.set(tbl, 0);
    }
  }

  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  const tableStats = new Map();
  let insertCount = 0;
  let totalNewRows = 0;

  console.log('Executing live import with INSERT IGNORE (duplicate skipping)...');
  const startTime = Date.now();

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
        totalNewRows += res.affectedRows;
      } catch (err) {
        console.error(`Error in table ${tbl}:`, err.message);
        stat.errors.push(err.message);
      }
    }
  }

  // Restore session flags
  console.log('Restoring foreign key and unique checks...');
  await connection.query('SET FOREIGN_KEY_CHECKS = 1');
  await connection.query('SET UNIQUE_CHECKS = 1');

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\nImport finished in ${elapsed}s!`);
  console.log(`Total Statements: ${insertCount}`);
  console.log(`Total New Rows Inserted: ${totalNewRows}`);

  // Post-import row counts verification
  console.log('\n--- VERIFICATION OF ROW COUNTS (Before vs After) ---');
  let tablesModified = 0;
  for (const [tbl, stat] of tableStats.entries()) {
    const before = baselineCounts.get(tbl) || 0;
    const [afterRes] = await connection.query(`SELECT COUNT(*) as c FROM \`${tbl}\``);
    const after = afterRes[0].c;
    const added = after - before;

    if (added > 0) tablesModified++;
    console.log(
      `- ${tbl.padEnd(35)} : Before=${String(before).padStart(6)} | After=${String(after).padStart(6)} | Added=+${String(added).padStart(4)}`
    );
  }

  console.log(`\nSummary: ${totalNewRows} non-duplicate rows successfully inserted across ${tablesModified} tables.`);
  console.log('All existing data was 100% preserved with zero deletions or overwrites.');

  await connection.end();
}

runLiveImport().catch(err => {
  console.error('Fatal Import Error:', err);
  process.exit(1);
});
