const mysql = require('mysql2/promise');
require('dotenv').config({ path: 'server/.env' });

async function syncUsers() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT || 3306
  });

  const [missing] = await conn.query('SELECT l.* FROM leads l LEFT JOIN users u ON u.id = l.user_id WHERE u.id IS NULL');
  console.log('Inserting users for', missing.length, 'leads...');

  for (const l of missing) {
    const userId = l.user_id || l.id;
    try {
      await conn.query(
        'INSERT INTO users (id, name, mobile_number, phone, email, pan_number, monthly_income, work_address, work_city, work_state, work_pincode, onboarding_completed, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, "ACTIVE", NOW(), NOW()) ON DUPLICATE KEY UPDATE onboarding_completed = 1',
        [
          userId,
          l.name || 'Applicant',
          l.mobile || '',
          l.mobile || '',
          l.email || '',
          l.pan_number || '',
          l.monthly_income || 0,
          l.work_address || '',
          l.work_city || '',
          l.work_state || '',
          l.work_pincode || ''
        ]
      );
      console.log('Synced user for lead', l.id, '-> user_id', userId);
    } catch (e) {
      console.error('Error inserting user for lead', l.id, e.message);
    }
  }

  // Also assign 792 to Anumati (69) as well so she has 3 fresh active leads
  await conn.query('UPDATE leads SET assigned_to = 69 WHERE id IN (703, 778, 792)');
  console.log('Assigned leads 703, 778, 792 to Anumati (69)');

  await conn.end();
}

syncUsers().catch(console.error);
