const fs = require('fs');

const code = fs.readFileSync('D:/friendly_salary/friendly_salary_credit/webcrack_out/deobfuscated.js', 'utf8');
const appStart = code.indexOf('function x() {');
const appCode = code.slice(appStart);

// Let's find top-level function names or var/let/const names in appCode
// We can parse or scan for top-level statements
const lines = appCode.split('\n');
console.log('Total lines in appCode:', lines.length);

const topLevelStatements = [];
let braceDepth = 0;
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (braceDepth === 0) {
    if (line.startsWith('function ') || line.startsWith('var ') || line.startsWith('let ') || line.startsWith('const ') || line.startsWith('async function ')) {
      topLevelStatements.push({ lineNum: i + 1, text: line.slice(0, 100) });
    }
  }
  // update braceDepth
  for (let c of line) {
    if (c === '{') braceDepth++;
    else if (c === '}') braceDepth = Math.max(0, braceDepth - 1);
  }
}

console.log('Found top level statements:', topLevelStatements.length);
fs.writeFileSync('D:/friendly_salary/friendly_salary_credit/scratch/top_statements.json', JSON.stringify(topLevelStatements, null, 2), 'utf8');
console.log('Saved to top_statements.json');
