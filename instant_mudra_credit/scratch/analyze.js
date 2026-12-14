const fs = require('fs');
const path = require('path');

const filePath = 'D:/friendly_salary/friendly_salary_credit/webcrack_out/deobfuscated.js';
const code = fs.readFileSync(filePath, 'utf8');

console.log('Total characters:', code.length);

// API Endpoints
const apiEndpoints = new Set();
const apiMatches = code.matchAll(/\/api\/[a-zA-Z0-9_\-\/]+/g);
for (const m of apiMatches) apiEndpoints.add(m[0]);
console.log('API Endpoints found (' + apiEndpoints.size + '):', Array.from(apiEndpoints));

// Look for component names / display names
const displayNames = new Set();
const dnMatches = code.matchAll(/displayName\s*=\s*['"]([^'"]+)['"]/g);
for (const m of dnMatches) displayNames.add(m[1]);
console.log('Display names:', Array.from(displayNames));

// Search for common credit / underwriting terms
const keywords = ['underwriting', 'sanction', 'credit_score', 'cibil', 'cam', 'disbursal', 'document', 'aadhaar', 'pan', 'risk', 'rejection', 'approval', 'fcu', 'appraisal'];
keywords.forEach(kw => {
  const count = (code.match(new RegExp(kw, 'gi')) || []).length;
  console.log(`Keyword "${kw}": ${count} occurrences`);
});

// Look at the last 5000 characters
fs.writeFileSync('D:/friendly_salary/friendly_salary_credit/scratch/tail.txt', code.slice(-8000), 'utf8');
console.log('Wrote tail 8000 chars to tail.txt');
