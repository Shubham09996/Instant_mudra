import fs from 'fs';
import readline from 'readline';

async function sample() {
  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  for await (const line of rl) {
    if (line.includes('INSERT INTO `users`')) {
      console.log('Line len:', line.length);
      console.log('Sample:', line.substring(0, 250));
    }
  }
}
sample();
