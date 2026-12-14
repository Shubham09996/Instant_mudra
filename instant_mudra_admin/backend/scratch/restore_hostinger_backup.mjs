import fs from 'fs';
import zlib from 'zlib';
import pool from '../src/config/db.js';

async function restore() {
  console.log('=== STEP 1: Decompressing salary_backend.sql.gz ===');
  const gzPath = 'D:/friendly_salary/friendly_salary_admin/backend/salary_backend.sql.gz';
  const compressedBuf = fs.readFileSync(gzPath);
  const sql = zlib.gunzipSync(compressedBuf).toString('utf8');
  
  const uncompressedPath = 'D:/friendly_salary/friendly_salary_admin/backend/salary_backend_restored.sql';
  fs.writeFileSync(uncompressedPath, sql, 'utf8');
  console.log(`✓ Uncompressed SQL size: ${(sql.length / 1024 / 1024).toFixed(2)} MB`);
  
  // Inspect tables and inserts
  const lines = sql.replace(/\r\n/g, '\n').split('\n');
  const tables = [];
  const insertTables = [];
  
  for (const line of lines) {
    if (line.startsWith('CREATE TABLE')) {
      const match = line.match(/`([^`]+)`/);
      if (match) tables.push(match[1]);
    }
    if (line.startsWith('INSERT INTO')) {
      const match = line.match(/INSERT INTO `([^`]+)`/);
      if (match) insertTables.push(match[1]);
    }
  }
  
  console.log(`✓ Total tables defined in backup: ${tables.length}`);
  console.log(`✓ Tables with data inserts: ${insertTables.length} (${[...new Set(insertTables)].join(', ')})`);
  
  console.log('\n=== STEP 2: Executing SQL onto live MySQL database ===');
  
  // Disable foreign keys check before restore
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  
  // Split statements properly
  // Note: MySQL dumps use semicolons at line ends
  const rawStatements = sql.replace(/\r\n/g, '\n').split(';\n');
  let successCount = 0;
  let failCount = 0;
  
  for (let stmt of rawStatements) {
    stmt = stmt.trim();
    if (!stmt || stmt.startsWith('--') || stmt.startsWith('/*')) continue;
    
    try {
      await pool.query(stmt);
      successCount++;
    } catch (err) {
      console.warn(`Query failed (${stmt.slice(0, 50)}...):`, err.message);
      failCount++;
    }
  }
  
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');
  console.log(`\n✓ Restore finished! Executed: ${successCount}, Errors: ${failCount}`);
  
  console.log('\n=== STEP 3: Verification of Restored Database ===');
  const [allTables] = await pool.query('SHOW TABLES');
  const tblNames = allTables.map(t => Object.values(t)[0]);
  console.log(`Current tables in salary_backend: ${tblNames.length}`);
  
  // Check critical tables count
  const critical = ['leads', 'users', 'panel_users', 'admin_users', 'branches', 'loans', 'cam_details', 'lead_assignment_history', 'panel_logs'];
  for (const c of critical) {
    if (tblNames.includes(c)) {
      const [countRes] = await pool.query(`SELECT COUNT(*) as cnt FROM \`${c}\``).catch(() => [[{ cnt: 'Error' }]]);
      console.log(`  - Table \`${c}\`: ${countRes[0].cnt} rows`);
    } else {
      console.log(`  - Table \`${c}\`: NOT FOUND`);
    }
  }
  
  // Check Palak Kumari & Irfan Ali in panel_users
  const [palak] = await pool.query("SELECT id, name, role, email, status FROM panel_users WHERE name LIKE '%Palak%' OR id = 178").catch(() => [[]]);
  console.log('\nPalak check:', palak);
  
  process.exit(0);
}

restore().catch(err => {
  console.error('Fatal restore error:', err);
  process.exit(1);
});
