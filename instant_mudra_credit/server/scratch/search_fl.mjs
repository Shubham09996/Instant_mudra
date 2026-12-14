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

console.log("=== SEARCHING FL-LEAD IN CLIENT ===");
walk("client/src", (file) => {
  const content = fs.readFileSync(file, 'utf8');
  if (content.includes('FL-LEAD') || content.includes('FL-')) {
    content.split('\n').forEach((l, i) => {
      if (l.includes('FL-LEAD') || l.includes('FL-')) {
        console.log(`${file}:${i+1}: ${l.trim()}`);
      }
    });
  }
});

console.log("\n=== SEARCHING FL-LEAD IN SERVER ===");
walk("server/src", (file) => {
  const content = fs.readFileSync(file, 'utf8');
  if (content.includes('FL-LEAD') || content.includes('FL-')) {
    content.split('\n').forEach((l, i) => {
      if (l.includes('FL-LEAD') || l.includes('FL-')) {
        console.log(`${file}:${i+1}: ${l.trim()}`);
      }
    });
  }
});
