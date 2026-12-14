import fs from 'fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function inspectUser404() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [cols] = await connection.query('SHOW COLUMNS FROM users');
  console.log(`Live 'users' table has ${cols.length} columns:`);
  console.log(cols.map(c => c.Field).join(', '));

  // Find the exact line in salary_backend.sql where 404 is
  const fileContent = fs.readFileSync('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', 'utf8');
  
  // Find "INSERT INTO `users`"
  const lines = fileContent.split('\n');
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (line.includes('INSERT INTO `users`') && line.includes('(404,')) {
      console.log(`Found on line ${idx + 1}`);
      // find index of (404,
      const pos = line.indexOf('(404,');
      console.log('Snippet around 404:');
      console.log(line.substring(pos, pos + 400));
    }
  }

  await connection.end();
}

inspectUser404().catch(console.error);
