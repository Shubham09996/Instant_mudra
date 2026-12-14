import fs from 'fs';
import readline from 'readline';

async function processSql() {
  const fileStream = fs.createReadStream('C:/Users/shubh/Desktop/salary_backend_import.sql');
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });

  const tables = [];
  let insertCount = 0;
  for await (const line of rl) {
    if (line.startsWith('CREATE TABLE')) {
      const match = line.match(/`([^`]+)`/);
      if (match) tables.push(match[1]);
    }
    if (line.startsWith('INSERT INTO')) {
      insertCount++;
    }
  }
  console.log('Tables in salary_backend_import.sql (' + tables.length + '):', tables);
  console.log('Total INSERT INTO lines:', insertCount);
}
processSql().catch(console.error);
