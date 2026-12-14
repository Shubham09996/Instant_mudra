import fs from 'fs';
import path from 'path';

function searchInDir(dir, needle) {
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const full = path.join(dir, f);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      searchInDir(full, needle);
    } else if (f.endsWith('.js') || f.endsWith('.html')) {
      const content = fs.readFileSync(full, 'utf8');
      if (content.includes(needle)) {
        console.log(`Found "${needle}" in ${full}`);
      }
    }
  }
}

searchInDir("client/dist", "isLocal");
searchInDir("client/src", "isLocal");
