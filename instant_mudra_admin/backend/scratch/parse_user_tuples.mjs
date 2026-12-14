import fs from 'fs';
import readline from 'readline';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkMissingUsers() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  // Get all user IDs and phone numbers in DB
  const [dbUsers] = await connection.query('SELECT id, phone, email, full_name FROM users');
  const dbUserIds = new Set(dbUsers.map(u => u.id));
  const dbUserPhones = new Set(dbUsers.map(u => u.phone).filter(Boolean));

  console.log(`Live DB has ${dbUserIds.size} users, ${dbUserPhones.size} distinct phones.`);

  // Parse every user from salary_backend.sql
  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let totalBackupUsers = 0;
  const backupUserIds = [];
  const backupUserPhones = [];
  let inUserInsert = false;

  for await (const line of rl) {
    if (line.startsWith('INSERT INTO `users` VALUES')) {
      // Parse tuples
      const valuesStr = line.substring(line.indexOf('VALUES') + 6);
      
      // Let's match tuples: each tuple begins with (number,
      // In users table: (id, full_name, email, phone, ...)
      // Let's do a more robust parse of (id, ...)
      let regex = /\((\d+),\s*'([^']*)',\s*('([^']*)'|NULL),\s*'([^']*)'/g;
      // Let's check sample tuple format from salary_backend.sql
    }
  }

  await connection.end();
}
