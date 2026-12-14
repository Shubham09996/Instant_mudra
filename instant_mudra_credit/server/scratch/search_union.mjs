import fs from 'fs';
import path from 'path';

function walk(dir, callback) {
  for (const f of fs.readdirSync(dir)) {
    const full = path.join(dir, f);
    if (['node_modules', '.git', '.gemini', 'dist', 'build'].includes(f)) continue;
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walk(full, callback);
    } else {
      callback(full);
    }
  }
}

console.log("=== SEARCHING CREDIT UN / UNION / logo ===");
walk(".", (file) => {
  if (!file.endsWith('.js') && !file.endsWith('.jsx') && !file.endsWith('.html')) return;
  const content = fs.readFileSync(file, 'utf8');
  if (content.toLowerCase().includes('credit un') || content.toLowerCase().includes('credit_union') || content.toLowerCase().includes('credit union')) {
    console.log("Found in file:", file);
  }
});
