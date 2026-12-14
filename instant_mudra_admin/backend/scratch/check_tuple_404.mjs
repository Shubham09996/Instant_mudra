import fs from 'fs';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
dotenv.config();

async function checkTuple404() {
  const fileContent = fs.readFileSync('d:/friendly_salary/friendly_salary_admin/backend/Backup/salary_backend.sql', 'utf8');
  
  // Look at line 3510
  const lines = fileContent.split('\n');
  const line = lines[3509]; // 0-indexed for 3510
  
  // Find (404,
  const start = line.indexOf('(404,');
  
  // Let's parse this single tuple properly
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
  console.log('Tuple length:', tuple.length);
  
  // Let's split values by comma respecting strings
  let values = [];
  let curVal = '';
  inString = false;
  escape = false;
  
  for (let j = 1; j < tuple.length - 1; j++) {
    const ch = tuple[j];
    if (escape) {
      curVal += ch;
      escape = false;
      continue;
    }
    if (ch === '\\') {
      curVal += ch;
      escape = true;
      continue;
    }
    if (ch === "'") {
      inString = !inString;
      curVal += ch;
      continue;
    }
    if (!inString && ch === ',') {
      values.push(curVal.trim());
      curVal = '';
      continue;
    }
    curVal += ch;
  }
  values.push(curVal.trim());
  
  console.log(`Tuple for 404 has ${values.length} values.`);
  console.log('First 5 values:', values.slice(0, 5));
  console.log('Last 5 values:', values.slice(-5));
}

checkTuple404().catch(console.error);
