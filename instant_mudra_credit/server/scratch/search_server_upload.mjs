import fs from 'fs';
import path from 'path';

function walk(dir, callback) {
  for (const f of fs.readdirSync(dir)) {
    const full = path.join(dir, f);
    if (['node_modules', '.git', '.gemini'].includes(f)) continue;
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walk(full, callback);
    } else {
      callback(full);
    }
  }
}

console.log("=== SEARCHING public-upload IN SERVER ===");
walk("server/src", (file) => {
  const content = fs.readFileSync(file, 'utf8');
  if (content.includes('public-upload') || content.includes('public_upload')) {
    console.log("Found in server file:", file);
    content.split('\n').forEach((l, i) => {
      if (l.includes('public-upload') || l.includes('public_upload') || l.includes('isLocal')) {
        console.log(`  ${i+1}: ${l.trim()}`);
      }
    });
  }
});
