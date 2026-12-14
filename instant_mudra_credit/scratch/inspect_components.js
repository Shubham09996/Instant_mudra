const fs = require('fs');

const code = fs.readFileSync('D:/friendly_salary/friendly_salary_credit/webcrack_out/deobfuscated.js', 'utf8');
const appStart = code.indexOf('function x() {');
const appCode = code.slice(appStart);
const lines = appCode.split('\n');

// Let's find all function or component definitions after line 31300
const defs = [];
for (let i = 31300; i < lines.length; i++) {
  const line = lines[i];
  const m = line.match(/^(?:function|var|const|let)\s+([a-zA-Z0-9_$]+)/);
  if (m) {
    defs.push({ line: i + 1, name: m[1], snippet: line.slice(0, 100) });
  }
}

console.log('Definitions after 31300:', defs.length);
defs.forEach(d => console.log(`Line ${d.line}: ${d.name} -> ${d.snippet}`));
