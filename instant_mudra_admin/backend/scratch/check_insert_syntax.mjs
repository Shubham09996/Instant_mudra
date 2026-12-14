import fs from 'fs';
import readline from 'readline';

async function checkInserts() {
  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let found = 0;
  for await (const line of rl) {
    if (line.startsWith('INSERT INTO `')) {
      const match = line.match(/^INSERT INTO `([^`]+)`(.*)$/);
      if (match) {
        const tbl = match[1];
        const rest = match[2].trim();
        console.log(`Table [${tbl}]: starts with: ${rest.substring(0, 80)}...`);
        found++;
        if (found >= 15) break;
      }
    }
  }
}

checkInserts();
