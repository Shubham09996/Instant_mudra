import fs from 'fs';
import readline from 'readline';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function inspectAllDumpUsers() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'friendlysalary.site',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'salary_salary',
    password: process.env.DB_PASSWORD || '.qUPfZV_2M0J9Yx}',
    database: process.env.DB_NAME || 'salary_backend',
  });

  const [dbUsers] = await connection.query('SELECT id, phone, email FROM users');
  const dbUserMap = new Map();
  for (const u of dbUsers) {
    dbUserMap.set(u.id, u);
  }
  console.log(`Live DB currently has ${dbUsers.length} users.`);

  // Parse sql file
  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let dumpUsers = [];

  for await (const line of rl) {
    if (line.includes('INSERT INTO `users` VALUES')) {
      // Find all (id,...
      // We can use a regex to match: (\d+,'[^']*'
      // Or extract all IDs: ,\((\d+), or ^VALUES \((\d+),
      const valuesPart = line.substring(line.indexOf('VALUES') + 6);
      
      // Let's accurately parse MySQL dump values tuples
      // Each tuple starts with ( or ,(
      // We can scan character by character to extract each tuple
      let i = 0;
      while (i < valuesPart.length) {
        // find start of tuple '('
        const start = valuesPart.indexOf('(', i);
        if (start === -1) break;
        
        // Find matching closing ')' accounting for escaped quotes
        let inString = false;
        let escape = false;
        let end = -1;
        
        for (let j = start + 1; j < valuesPart.length; j++) {
          const ch = valuesPart[j];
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
        
        if (end === -1) break;
        
        const tupleStr = valuesPart.substring(start + 1, end);
        // Extract id: first number before comma
        const commaIdx = tupleStr.indexOf(',');
        const id = parseInt(tupleStr.substring(0, commaIdx).trim(), 10);
        
        dumpUsers.push({ id, raw: tupleStr });
        i = end + 1;
      }
    }
  }

  console.log(`Total user records parsed from backup dump: ${dumpUsers.length}`);

  const missingFromDb = [];
  const presentInDb = [];

  for (const u of dumpUsers) {
    if (dbUserMap.has(u.id)) {
      presentInDb.push(u.id);
    } else {
      missingFromDb.push(u.id);
    }
  }

  console.log(`Users from backup present in DB: ${presentInDb.length}`);
  console.log(`Users from backup MISSING from DB: ${missingFromDb.length}`);

  if (missingFromDb.length > 0) {
    console.log('Missing IDs:', missingFromDb.slice(0, 30));
  }

  // Also check: Are there users in DB that were NOT in the backup?
  const dumpUserSet = new Set(dumpUsers.map(u => u.id));
  const newInDb = dbUsers.filter(u => !dumpUserSet.has(u.id));
  console.log(`Users in DB that were NOT in backup (created recently): ${newInDb.length}`);

  await connection.end();
}

inspectAllDumpUsers().catch(console.error);
