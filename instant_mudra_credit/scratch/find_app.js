const fs = require('fs');

const code = fs.readFileSync('D:/friendly_salary/friendly_salary_credit/webcrack_out/deobfuscated.js', 'utf8');

// Find all functions and variable declarations in the last 500,000 characters
const appPart = code.slice(-500000);

console.log('App part length:', appPart.length);

// Let's find top-level function names or patterns
const fnMatches = [...appPart.matchAll(/(?:function\s+([a-zA-Z0-9_$]+)|(?:var|let|const)\s+([a-zA-Z0-9_$]+)\s*=\s*(?:function|\([^)]*\)\s*=>))\s*\(/g)];
console.log('Found declarations in appPart:', fnMatches.length);

// Let's find where application code actually starts
// We can search for known strings from the app:
// e.g., 'fcu_auth_token', 'Credit Underwriting', 'friendlysalary', 'CRITICAL', 'PAN Registry'
const firstAppIndex = code.indexOf('fcu_auth_token');
console.log('first occurrence of fcu_auth_token:', firstAppIndex, 'out of total', code.length);

// Look around firstAppIndex
console.log('Code around firstAppIndex:');
console.log(code.slice(Math.max(0, firstAppIndex - 500), firstAppIndex + 500));
