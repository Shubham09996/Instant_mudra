import fs from 'fs';
import path from 'path';
import { createWriteStream } from 'fs';
import archiver from 'archiver';

const backendSrc = 'd:/friendly_salary/friendly_salary_admin/backend';
const destD = 'D:/friendly_salary/admin_backend_with_modules.zip';
const destDesktop = 'C:/Users/shubh/Desktop/admin_backend_with_modules.zip';

async function createZip(source, dest) {
  return new Promise((resolve, reject) => {
    const output = createWriteStream(dest);
    const archive = archiver('zip', { zlib: { level: 1 } });
    output.on('close', () => {
      console.log(`Done: ${dest} — ${(archive.pointer() / 1024 / 1024).toFixed(1)} MB`);
      resolve();
    });
    archive.on('error', reject);
    archive.pipe(output);
    // Add all files except scratch
    archive.glob('**/*', {
      cwd: source,
      ignore: ['scratch/**', 'scratch'],
      dot: true
    });
    archive.finalize();
  });
}

try {
  console.log('Creating admin_backend_with_modules.zip with node_modules...');
  await createZip(backendSrc, destD);
  fs.copyFileSync(destD, destDesktop);
  console.log(`✓ Copied to Desktop`);
  console.log('ALL DONE');
} catch(e) {
  console.error('Error:', e.message);
  process.exit(1);
}
