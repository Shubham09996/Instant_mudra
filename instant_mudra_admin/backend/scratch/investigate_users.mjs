import fs from 'fs';
import readline from 'readline';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkUsers() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [dbUsersCount] = await connection.query('SELECT COUNT(*) as c FROM users');
  const [dbLeadsCount] = await connection.query('SELECT COUNT(*) as c FROM leads');
  console.log(`Current DB rows: users = ${dbUsersCount[0].c}, leads = ${dbLeadsCount[0].c}`);

  // Let's count rows in salary_backend.sql for users and leads
  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let userInsertLines = [];
  let leadInsertLines = [];

  for await (const line of rl) {
    if (line.startsWith('INSERT INTO `users` VALUES')) {
      userInsertLines.push(line);
    } else if (line.startsWith('INSERT INTO `leads` VALUES')) {
      leadInsertLines.push(line);
    }
  }

  console.log(`Found ${userInsertLines.length} INSERT statements for 'users' in backup file.`);
  console.log(`Found ${leadInsertLines.length} INSERT statements for 'leads' in backup file.`);

  // Let's parse how many rows are in the userInsertLines
  // A VALUES list is like VALUES (...),(...),(...)
  let totalUserRowsInBackup = 0;
  for (const line of userInsertLines) {
    // Count tuples: each row in mysqldump starts after '(' or ',('
    // More accurately, let's count occurrences of values
    const valuesPart = line.substring(line.indexOf('VALUES') + 6).trim();
    // Simple regex or parse
    // Each row starts with (id,...
    const matches = valuesPart.match(/\(\d+,/g);
    if (matches) {
      totalUserRowsInBackup += matches.length;
    }
  }

  let totalLeadRowsInBackup = 0;
  for (const line of leadInsertLines) {
    const valuesPart = line.substring(line.indexOf('VALUES') + 6).trim();
    const matches = valuesPart.match(/\(\d+,/g);
    if (matches) {
      totalLeadRowsInBackup += matches.length;
    }
  }

  console.log(`Total user tuples in backup: ~${totalUserRowsInBackup}`);
  console.log(`Total lead tuples in backup: ~${totalLeadRowsInBackup}`);

  // Let's also check min and max IDs in backup vs live DB
  const [userMinMax] = await connection.query('SELECT MIN(id) as min_id, MAX(id) as max_id FROM users');
  const [leadMinMax] = await connection.query('SELECT MIN(id) as min_id, MAX(id) as max_id FROM leads');
  console.log(`DB users ID range: min=${userMinMax[0].min_id}, max=${userMinMax[0].max_id}`);
  console.log(`DB leads ID range: min=${leadMinMax[0].min_id}, max=${leadMinMax[0].max_id}`);

  await connection.end();
}

checkUsers().catch(console.error);
