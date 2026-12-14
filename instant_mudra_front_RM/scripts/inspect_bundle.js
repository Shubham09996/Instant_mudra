const fs = require('fs');
const files = [
  'frontend/build/dist/client/telecaller/assets/index.js',
  'frontend/telecaller/assets/index.js',
  'telle-dashboard/Dashboard/dist/assets/index.js'
];
for (const file of files) {
  if (fs.existsSync(file)) {
    const text = fs.readFileSync(file, 'utf8');
    const matches = text.match(/https?:\/\/[a-zA-Z0-9.\-_:\/]+/g) || [];
    const filtered = [...new Set(matches)].filter(u => u.includes('friendlysalary') || u.includes('localhost'));
    console.log(`=== ${file} ===`);
    console.log(filtered);
  }
}
