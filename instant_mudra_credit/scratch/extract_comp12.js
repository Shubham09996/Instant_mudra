const fs = require('fs');

const code = fs.readFileSync('D:/friendly_salary/friendly_salary_credit/webcrack_out/deobfuscated.js', 'utf8');
const appStart = code.indexOf('function x() {');
const appCode = code.slice(appStart);
const lines = appCode.split('\n');

// Find where _Component12 begins and ends
const comp12Start = 37277; // 0-indexed: line 37278
const comp12Lines = lines.slice(comp12Start);
console.log('Comp12 line count:', comp12Lines.length);

fs.writeFileSync('D:/friendly_salary/friendly_salary_credit/scratch/comp12.js', comp12Lines.join('\n'), 'utf8');
console.log('Wrote comp12.js');
