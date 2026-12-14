import fs from 'fs';
import readline from 'readline';

async function checkDumpLines() {
  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let insertCount = 0;
  let maxLineLen = 0;
  let maxTable = '';
  let dropCount = 0;
  let createCount = 0;

  for await (const line of rl) {
    if (line.startsWith('INSERT INTO `')) {
      insertCount++;
      if (line.length > maxLineLen) {
        maxLineLen = line.length;
        const match = line.match(/^INSERT INTO `([^`]+)`/);
        maxTable = match ? match[1] : '';
      }
    } else if (line.startsWith('DROP TABLE ')) {
      dropCount++;
    } else if (line.startsWith('CREATE TABLE ')) {
      createCount++;
    }
  }

  console.log(`Total INSERT statements: ${insertCount}`);
  console.log(`Max line length: ${(maxLineLen / 1024 / 1024).toFixed(2)} MB in table [${maxTable}]`);
  console.log(`DROP statements: ${dropCount}`);
  console.log(`CREATE TABLE statements: ${createCount}`);
}

checkDumpLines().catch(console.error);
