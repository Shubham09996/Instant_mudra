import fs from 'fs';
import readline from 'readline';

async function findUsersBounds() {
  const fileStream = fs.createReadStream('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let lineNum = 0;
  let inUsers = false;
  let userLines = 0;

  for await (const line of rl) {
    lineNum++;
    if (line.includes('Table structure for table `users`')) {
      console.log(`Table structure for table 'users' starts at line ${lineNum}`);
    } else if (line.includes('Dumping data for table `users`')) {
      console.log(`Dumping data for table 'users' starts at line ${lineNum}`);
      inUsers = true;
    } else if (inUsers) {
      if (line.includes('Table structure for table') || line.includes('Dumping data for table')) {
        console.log(`Users dumping ended at line ${lineNum} (Next section: ${line.trim()})`);
        break;
      }
      if (line.startsWith('INSERT INTO `users`')) {
        userLines++;
      }
    }
  }

  console.log(`Total INSERT INTO users lines inside the users section: ${userLines}`);
}

findUsersBounds().catch(console.error);
