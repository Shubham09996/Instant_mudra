import fs from 'fs';
import readline from 'readline';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function main() {
  console.log('Connecting to live database...');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [dbTables] = await connection.query('SHOW TABLES');
  const dbTableNames = new Set(dbTables.map(r => Object.values(r)[0]));
  console.log(`Live DB has ${dbTableNames.size} tables.`);

  console.log('Scanning salary_backend.sql (146MB)...');
  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  const tables = new Map();
  let lineNum = 0;

  for await (const line of rl) {
    lineNum++;
    if (line.startsWith('DROP TABLE IF EXISTS `')) {
      const match = line.match(/DROP TABLE IF EXISTS `([^`]+)`/);
      if (match) {
        const tbl = match[1];
        if (!tables.has(tbl)) {
          tables.set(tbl, { create: false, insertCount: 0, lineStart: lineNum });
        }
      }
    } else if (line.startsWith('CREATE TABLE `')) {
      const match = line.match(/CREATE TABLE `([^`]+)`/);
      if (match) {
        const tbl = match[1];
        if (!tables.has(tbl)) tables.set(tbl, { create: false, insertCount: 0, lineStart: lineNum });
        tables.get(tbl).create = true;
      }
    } else if (line.startsWith('INSERT INTO `')) {
      const match = line.match(/INSERT INTO `([^`]+)`/);
      if (match) {
        const tbl = match[1];
        if (!tables.has(tbl)) tables.set(tbl, { create: false, insertCount: 0, lineStart: lineNum });
        tables.get(tbl).insertCount++;
      }
    }
  }

  console.log(`\nFound ${tables.size} tables defined in salary_backend.sql.`);
  
  const tablesWithData = [];
  const tablesEmpty = [];

  for (const [tbl, info] of tables.entries()) {
    if (info.insertCount > 0) {
      tablesWithData.push({ tbl, insertCount: info.insertCount });
    } else {
      tablesEmpty.push(tbl);
    }
  }

  console.log(`\n--- TABLES WITH DATA IN BACKUP (${tablesWithData.length}) ---`);
  for (const t of tablesWithData) {
    const inDb = dbTableNames.has(t.tbl);
    let rowCount = 0;
    if (inDb) {
      try {
        const [cnt] = await connection.query(`SELECT COUNT(*) as c FROM \`${t.tbl}\``);
        rowCount = cnt[0].c;
      } catch (e) {
        rowCount = `ERR: ${e.message}`;
      }
    }
    console.log(`- ${t.tbl.padEnd(35)} : ${String(t.insertCount).padStart(3)} dump inserts | In DB? ${inDb ? 'YES' : 'NO '} (Current rows: ${rowCount})`);
  }

  console.log(`\n--- TABLES WITHOUT DATA IN BACKUP (${tablesEmpty.length}) ---`);
  console.log(tablesEmpty.join(', '));

  await connection.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
