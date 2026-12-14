const fs = require('fs');
const path = require('path');

const srcDir = path.resolve(__dirname, '../dist/middlewares');
const targetDir = path.resolve(__dirname, '../src/middlewares');

if (fs.existsSync(srcDir)) {
  const files = fs.readdirSync(srcDir);
  for (const f of files) {
    if (f.endsWith('.js')) {
      fs.copyFileSync(path.join(srcDir, f), path.join(targetDir, f));
      console.log(`Copied ${f} to src/middlewares/`);
    }
  }
}
