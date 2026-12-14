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

console.log("=== SEARCHING UAN / EPFO IN SERVER ===");
walk("server/src", (file) => {
  const content = fs.readFileSync(file, 'utf8');
  if (content.toLowerCase().includes('uan') || content.toLowerCase().includes('epfo')) {
    console.log("Server file:", file);
    content.split('\n').forEach((l, i) => {
      if (l.toLowerCase().includes('uan') || l.toLowerCase().includes('epfo') || l.toLowerCase().includes('wallet')) {
        if (l.trim().length < 150) console.log(`  ${i+1}: ${l.trim()}`);
      }
    });
  }
});

console.log("\n=== SEARCHING UAN / EPFO IN CLIENT ===");
walk("client/src", (file) => {
  const content = fs.readFileSync(file, 'utf8');
  if (content.toLowerCase().includes('uan') || content.toLowerCase().includes('epfo')) {
    console.log("Client file:", file);
    content.split('\n').forEach((l, i) => {
      if (l.toLowerCase().includes('uan') || l.toLowerCase().includes('epfo')) {
        if (l.trim().length < 150) console.log(`  ${i+1}: ${l.trim()}`);
      }
    });
  }
});
