import fs from 'fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function parseOnlyUsersSection() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [dbUsers] = await connection.query('SELECT id, mobile_number, email FROM users');
  const dbUserIds = new Set(dbUsers.map(u => u.id));
  const dbMobiles = new Set(dbUsers.map(u => u.mobile_number).filter(Boolean));

  console.log(`Live DB: ${dbUserIds.size} users.`);

  const fileContent = fs.readFileSync('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', 'utf8');
  const lines = fileContent.split('\n');

  // Lines 3505 to 3518
  let dumpUserIds = [];
  for (let l = 3504; l < 3518; l++) {
    const line = lines[l];
    if (line.startsWith('INSERT INTO `users` VALUES')) {
      // Find all (id,...
      // Match tuple starts: either after 'VALUES (' or after '),('
      // Regex: /\((\d+),/g
      let match;
      const regex = /\((\d+),/g;
      while ((match = regex.exec(line)) !== null) {
        dumpUserIds.push(parseInt(match[1], 10));
      }
    }
  }

  console.log(`Actual total users in backup dump 'users' table: ${dumpUserIds.length}`);
  console.log(`Min ID: ${Math.min(...dumpUserIds)}, Max ID: ${Math.max(...dumpUserIds)}`);

  let presentById = 0;
  let missingById = [];
  for (const id of dumpUserIds) {
    if (dbUserIds.has(id)) {
      presentById++;
    } else {
      missingById.push(id);
    }
  }

  console.log(`In DB by ID: ${presentById}`);
  console.log(`Missing by ID: ${missingById.length}`, missingById);

  await connection.end();
}

parseOnlyUsersSection().catch(console.error);
