import fs from 'fs';
import readline from 'readline';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkSchemas() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  // Get live columns for all tables
  const [liveCols] = await connection.query(`
    SELECT TABLE_NAME, COLUMN_NAME, ORDINAL_POSITION
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = ?
    ORDER BY TABLE_NAME, ORDINAL_POSITION
  `, [process.env.DB_NAME || 'salary_backend']);

  const liveSchema = new Map();
  for (const row of liveCols) {
    if (!liveSchema.has(row.TABLE_NAME)) liveSchema.set(row.TABLE_NAME, []);
    liveSchema.get(row.TABLE_NAME).push(row.COLUMN_NAME);
  }

  // Parse CREATE TABLE from sql dump
  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  const dumpSchema = new Map();
  let currentTable = null;
  let inCreate = false;

  for await (const line of rl) {
    const trimmed = line.trim();
    if (trimmed.startsWith('CREATE TABLE `')) {
      const match = trimmed.match(/^CREATE TABLE `([^`]+)`/);
      if (match) {
        currentTable = match[1];
        dumpSchema.set(currentTable, []);
        inCreate = true;
      }
    } else if (inCreate) {
      if (trimmed.startsWith(') ENGINE=')) {
        inCreate = false;
        currentTable = null;
      } else if (trimmed.startsWith('`')) {
        const colMatch = trimmed.match(/^`([^`]+)`/);
        if (colMatch && currentTable) {
          dumpSchema.get(currentTable).push(colMatch[1]);
        }
      }
    }
  }

  console.log('Comparing dump tables with live DB schema...');
  const differences = [];
  const matches = [];

  for (const [tbl, dumpCols] of dumpSchema.entries()) {
    const liveColumns = liveSchema.get(tbl);
    if (!liveColumns) {
      differences.push({ tbl, issue: 'Table does NOT exist in live DB!' });
    } else if (liveColumns.length !== dumpCols.length) {
      differences.push({
        tbl,
        issue: `Column count mismatch! Dump: ${dumpCols.length} cols, Live: ${liveColumns.length} cols`,
        dumpCols,
        liveCols: liveColumns
      });
    } else {
      // Check if names match in order
      const mismatch = dumpCols.some((c, i) => c !== liveColumns[i]);
      if (mismatch) {
        differences.push({
          tbl,
          issue: 'Column names/order mismatch',
          dumpCols,
          liveCols: liveColumns
        });
      } else {
        matches.push(tbl);
      }
    }
  }

  console.log(`\nPerfect matches: ${matches.length} tables.`);
  if (differences.length > 0) {
    console.log(`\nDIFFERENCES FOUND IN ${differences.length} TABLES:`);
    for (const d of differences) {
      console.log(`- [${d.tbl}]: ${d.issue}`);
      if (d.dumpCols && d.liveCols) {
        console.log(`   Dump cols: ${d.dumpCols.join(', ')}`);
        console.log(`   Live cols: ${d.liveCols.join(', ')}`);
      }
    }
  } else {
    console.log('ALL TABLES MATCH 100%!');
  }

  await connection.end();
}

checkSchemas().catch(err => {
  console.error(err);
  process.exit(1);
});
