import fs from 'fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function testInsert404() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const fileContent = fs.readFileSync('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', 'utf8');
  const lines = fileContent.split('\n');
  const line = lines[3509];
  const start = line.indexOf('(404,');
  
  let inString = false;
  let escape = false;
  let end = -1;
  
  for (let j = start + 1; j < line.length; j++) {
    const ch = line[j];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === '\\') {
      escape = true;
      continue;
    }
    if (ch === "'") {
      inString = !inString;
      continue;
    }
    if (!inString && ch === ')') {
      end = j;
      break;
    }
  }
  
  const tuple = line.substring(start, end + 1);

  await connection.query('START TRANSACTION');
  try {
    const [res] = await connection.query(`INSERT INTO \`users\` VALUES ${tuple}`);
    console.log('SUCCESS! Affected rows:', res.affectedRows);
  } catch (e) {
    console.log('FAILED:', e.message);
  } finally {
    await connection.query('ROLLBACK');
    await connection.end();
  }
}

testInsert404().catch(console.error);
