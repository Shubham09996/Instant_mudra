import fs from 'fs';
import zlib from 'zlib';
import pool from '../src/config/db.js';

async function insertAllData() {
  console.log('=== Step 1: Decompressing & Parsing salary_backend.sql.gz ===');
  const gzBuf = fs.readFileSync('D:/friendly_salary/friendly_salary_admin/backend/salary_backend.sql.gz');
  const sql = zlib.gunzipSync(gzBuf).toString('utf8').replace(/\r\n/g, '\n');

  // Disable FK checks
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');

  const lines = sql.split('\n');
  const insertStatements = lines.filter(l => l.startsWith('INSERT INTO'));
  console.log(`Found ${insertStatements.length} INSERT INTO statements in backup file.`);

  let successCount = 0;
  let errorCount = 0;

  for (let i = 0; i < insertStatements.length; i++) {
    const rawStmt = insertStatements[i];
    // Change INSERT INTO to REPLACE INTO so existing rows are updated and new rows are inserted
    const replaceStmt = rawStmt.replace(/^INSERT INTO/, 'REPLACE INTO');
    const tableMatch = rawStmt.match(/INSERT INTO `([^`]+)`/);
    const tbl = tableMatch ? tableMatch[1] : `statement_${i}`;

    try {
      const [res] = await pool.query(replaceStmt);
      console.log(`✓ Table \`${tbl}\`: ${res.affectedRows} affected rows`);
      successCount++;
    } catch (err) {
      console.warn(`✗ Table \`${tbl}\` error:`, err.message);
      // Try INSERT IGNORE
      try {
        const ignoreStmt = rawStmt.replace(/^INSERT INTO/, 'INSERT IGNORE INTO');
        const [resIgnore] = await pool.query(ignoreStmt);
        console.log(`  -> Inserted with IGNORE: ${resIgnore.affectedRows} rows`);
        successCount++;
      } catch (err2) {
        console.error(`  -> Failed with IGNORE:`, err2.message);
        errorCount++;
      }
    }
  }

  // Also ensure our 253 users from backup_unlinked_users.json are preserved
  const usersPath = 'D:/friendly_salary/friendly_salary_admin/backend/scratch/backup_unlinked_users.json';
  if (fs.existsSync(usersPath)) {
    const users = JSON.parse(fs.readFileSync(usersPath, 'utf8'));
    let uCount = 0;
    for (const u of users) {
      try {
        await pool.query(
          'INSERT IGNORE INTO users (id, name, first_name, last_name, mobile_number, email, pan_number, aadhaar_number, city, state, pincode, employment_type, monthly_income, employer_name, bank_name, account_number, ifsc_code, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            u.id, u.name, u.first_name, u.last_name, u.mobile_number || u.phone, u.email,
            u.pan_number, u.aadhaar_number, u.city, u.state, u.pincode,
            u.employment_type, u.monthly_income, u.employer_name,
            u.bank_name, u.account_number, u.ifsc_code, u.status || 'ACTIVE',
            u.created_at ? new Date(u.created_at) : new Date()
          ]
        );
        uCount++;
      } catch (_) {}
    }
    console.log(`✓ Preserved ${uCount} user records in users table.`);
  }

  await pool.query('SET FOREIGN_KEY_CHECKS = 1');

  console.log(`\n=== Verification of Live Data ===`);
  const tables = ['admin_users', 'panel_users', 'leads', 'users', 'branches', 'cam_details', 'panel_logs', 'telecaller_panel_logs', 'credit_panel_logs', 'collections', 'disbursements'];
  for (const t of tables) {
    const [c] = await pool.query(`SELECT COUNT(*) as cnt FROM \`${t}\``).catch(() => [[{ cnt: 0 }]]);
    console.log(`Table \`${t}\`: ${c[0].cnt} records`);
  }

  // Print sample leads and panel users
  const [sampleLeads] = await pool.query('SELECT id, lead_number, assigned_to, credit_assigned_to, status FROM leads LIMIT 5');
  console.log('\nSample Leads:', sampleLeads);

  const [sampleUsers] = await pool.query('SELECT id, name, role, email FROM panel_users LIMIT 10');
  console.log('\nSample Panel Users:', sampleUsers);

  process.exit(0);
}

insertAllData().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
