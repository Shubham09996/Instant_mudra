import fs from 'fs';
import path from 'path';

function walk(dir, callback) {
  for (const f of fs.readdirSync(dir)) {
    const full = path.join(dir, f);
    if (['node_modules', '.git', 'dist', 'build', '.gemini'].includes(f)) continue;
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      walk(full, callback);
    } else {
      callback(full);
    }
  }
}

console.log("=== SEARCHING isLocal ===");
walk(".", (file) => {
  if (!file.endsWith('.js') && !file.endsWith('.jsx') && !file.endsWith('.html') && !file.endsWith('.json')) return;
  const content = fs.readFileSync(file, 'utf8');
  if (content.includes('isLocal')) {
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      if (line.includes('isLocal')) {
        console.log(`${file}:${idx+1}: ${line.trim()}`);
      }
    });
  }
});

console.log("\n=== SEARCHING wallet balance / recharge ===");
walk(".", (file) => {
  if (!file.endsWith('.js') && !file.endsWith('.jsx')) return;
  const content = fs.readFileSync(file, 'utf8');
  if (content.toLowerCase().includes('recharge your wallet') || content.toLowerCase().includes('insufficient wallet balance') || content.toLowerCase().includes('insufficient wallet')) {
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      if (line.toLowerCase().includes('recharge') || line.toLowerCase().includes('insufficient') || line.toLowerCase().includes('wallet')) {
        console.log(`${file}:${idx+1}: ${line.trim()}`);
      }
    });
  }
});

console.log("\n=== SEARCHING logo ===");
walk("client/src", (file) => {
  if (!file.endsWith('.jsx') && !file.endsWith('.js') && !file.endsWith('.html')) return;
  const content = fs.readFileSync(file, 'utf8');
  if (content.toLowerCase().includes('logo') || content.includes('Friendly CREDIT')) {
    const lines = content.split('\n');
    lines.forEach((line, idx) => {
      if (line.toLowerCase().includes('logo') || line.includes('Friendly CREDIT')) {
        console.log(`${file}:${idx+1}: ${line.trim()}`);
      }
    });
  }
});
