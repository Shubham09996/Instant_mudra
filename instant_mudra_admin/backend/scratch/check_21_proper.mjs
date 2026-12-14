import fs from 'fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function check21InUsersSection() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const missingIds = new Set([
    404, 557, 593, 619, 624,
    627, 665, 668, 672, 698,
    701, 708, 712, 714, 719,
    736, 741, 743, 756, 763,
    775
  ]);

  const fileContent = fs.readFileSync('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', 'utf8');
  const lines = fileContent.split('\n');

  console.log('Inspecting the 21 missing IDs from users section (lines 3504-3518):');

  for (let l = 3504; l < 3518; l++) {
    const line = lines[l];
    if (!line.startsWith('INSERT INTO `users` VALUES')) continue;

    for (const id of missingIds) {
      // Find (id,
      let idx = line.indexOf(`(${id},`);
      if (idx === -1) continue;

      // Extract this tuple
      let inString = false;
      let escape = false;
      let end = -1;

      for (let j = idx + 1; j < line.length; j++) {
        const ch = line[j];
        if (escape) { escape = false; continue; }
        if (ch === '\\') { escape = true; continue; }
        if (ch === "'") { inString = !inString; continue; }
        if (!inString && ch === ')') { end = j; break; }
      }

      const tuple = line.substring(idx, end + 1);
      
      // Test insert in transaction
      await connection.query('START TRANSACTION');
      try {
        await connection.query(`INSERT INTO \`users\` VALUES ${tuple}`);
        console.log(`User #${id}: Insert SUCCESS (No collision)`);
      } catch (err) {
        console.log(`User #${id}: Collision on ${err.message}`);
      } finally {
        await connection.query('ROLLBACK');
      }
    }
  }

  await connection.end();
}

check21InUsersSection().catch(console.error);
