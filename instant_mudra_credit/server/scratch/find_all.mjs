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

console.log("=== ALL OCCURRENCES OF isLocal ===");
walk(".", (file) => {
  try {
    const content = fs.readFileSync(file, 'utf8');
    if (content.includes('isLocal')) {
      console.log("File:", file);
      content.split('\n').forEach((l, i) => {
        if (l.includes('isLocal')) console.log(`  ${i+1}: ${l.trim()}`);
      });
    }
  } catch (e) {}
});

console.log("\n=== CHECK dist / build directory ===");
if (fs.existsSync('client/dist')) {
  console.log("client/dist exists!");
} else {
  console.log("client/dist DOES NOT exist");
}
