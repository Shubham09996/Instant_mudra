import fs from 'fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkAll21() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const missingIds = [
    404, 557, 593, 619, 624,
    627, 665, 668, 672, 698,
    701, 708, 712, 714, 719,
    736, 741, 743, 756, 763,
    775
  ];

  const fileContent = fs.readFileSync('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', 'utf8');

  console.log('Checking all 21 skipped users for existing duplicates in DB:');

  for (const id of missingIds) {
    const pattern = `(${id},'`;
    const start = fileContent.indexOf(pattern);
    if (start === -1) {
      console.log(`ID ${id}: pattern not found`);
      continue;
    }

    let inString = false;
    let escape = false;
    let end = -1;

    for (let j = start + 1; j < fileContent.length; j++) {
      const ch = fileContent[j];
      if (escape) { escape = false; continue; }
      if (ch === '\\') { escape = true; continue; }
      if (ch === "'") { inString = !inString; continue; }
      if (!inString && ch === ')') { end = j; break; }
    }

    const tuple = fileContent.substring(start, end + 1);
    
    // Extract name, mobile, pan
    // (id, name, first, last, gender, dob, mobile, email, phone, ...)
    const parts = tuple.split(',');
    const idVal = parts[0].replace('(', '').trim();
    const nameVal = parts[1] ? parts[1].replace(/'/g, '').trim() : '';
    const mobileVal = parts[6] ? parts[6].replace(/'/g, '').trim() : '';

    // Check DB for this mobile
    const [rows] = await connection.query(
      'SELECT id, name, mobile_number, email FROM users WHERE mobile_number = ? OR phone = ?',
      [mobileVal, mobileVal]
    );

    if (rows.length > 0) {
      console.log(`✓ Backup User #${id} (${nameVal}, Mobile: ${mobileVal}) -> ALREADY in DB as ID #${rows[0].id} (${rows[0].name})`);
    } else {
      console.log(`❌ Backup User #${id} (${nameVal}, Mobile: ${mobileVal}) -> NOT found in DB!`);
    }
  }

  await connection.end();
}

checkAll21().catch(console.error);
