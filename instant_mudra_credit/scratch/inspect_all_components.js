const fs = require('fs');

const code = fs.readFileSync('D:/friendly_salary/friendly_salary_credit/webcrack_out/deobfuscated.js', 'utf8');

const list = [
  '_Component2',  '_Component7',
  '_Component6',  '_Component10',
  '_Component4',  '_Component9',
  '_Component0',  '_Component8',
  '_Component11', '_Component1',
  '_Component',   '_Component5',
  '_Component3',  '_Component12'
];

for (const name of list) {
  const regex = new RegExp(`(?:var|function|const|let)\\s+${name}\\b[\\s\\S]{0,300}`);
  const match = code.match(regex);
  console.log(`\n=== ${name} ===`);
  if (match) {
    console.log(match[0].slice(0, 250));
  } else {
    console.log('Not found');
  }
}
