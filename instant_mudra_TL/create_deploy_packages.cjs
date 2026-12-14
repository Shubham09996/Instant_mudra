const fs = require('fs');
const path = require('path');
const archiver = require('../friendly_salary_admin/backend/node_modules/archiver');

const PROJECT_ROOT = path.resolve(__dirname);
const SERVER_DIR = path.join(PROJECT_ROOT, 'server');
const CLIENT_DIST_DIR = path.join(PROJECT_ROOT, 'client', 'dist');

const DEST_DIRS = [
  'D:\\friendly_salary',
  'C:\\Users\\shubh\\Desktop'
];

function zipDirectory(sourceDir, outPath, filesToInclude, directoriesToInclude) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => {
      console.log(`[ZIP SUCCESS] Created ${outPath} (${archive.pointer()} total bytes)`);
      resolve();
    });

    archive.on('error', (err) => {
      reject(err);
    });

    archive.pipe(output);

    // Add individual files
    for (const f of filesToInclude) {
      const fullPath = path.join(sourceDir, f);
      if (fs.existsSync(fullPath)) {
        archive.file(fullPath, { name: f });
        console.log(`  + file: ${f}`);
      } else {
        console.warn(`  ! warning: file not found: ${fullPath}`);
      }
    }

    // Add directories recursively
    for (const d of directoriesToInclude) {
      const fullPath = path.join(sourceDir, d);
      if (fs.existsSync(fullPath)) {
        archive.directory(fullPath, d);
        console.log(`  + dir:  ${d}`);
      } else {
        console.warn(`  ! warning: dir not found: ${fullPath}`);
      }
    }

    archive.finalize();
  });
}

function zipFullDirectory(sourceDir, outPath) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(outPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => {
      console.log(`[ZIP SUCCESS] Created ${outPath} (${archive.pointer()} total bytes)`);
      resolve();
    });

    archive.on('error', (err) => {
      reject(err);
    });

    archive.pipe(output);

    // Include all files and directories inside sourceDir, including dotfiles
    archive.directory(sourceDir, false);

    archive.finalize();
  });
}

async function main() {
  console.log('====================================================');
  console.log('BUILDING PRODUCTION DEPLOYMENT PACKAGES FOR TL');
  console.log('====================================================');

  const primaryBackendZip = path.join('D:\\friendly_salary', 'tl_backend_deploy.zip');
  const primaryFrontendZip = path.join('D:\\friendly_salary', 'tl_frontend_deploy.zip');

  // 1. Package TL Backend
  console.log('\n--- Packaging TL Backend ---');
  await zipDirectory(
    SERVER_DIR,
    primaryBackendZip,
    ['.env', '.htaccess', 'app.js', 'server.js', 'package.json', 'package-lock.json'],
    ['dist']
  );

  // 2. Package TL Frontend
  console.log('\n--- Packaging TL Frontend ---');
  // Explicitly ensure .htaccess is in client/dist
  const clientHtaccess = path.join(PROJECT_ROOT, 'client', 'public', '.htaccess');
  const distHtaccess = path.join(CLIENT_DIST_DIR, '.htaccess');
  if (fs.existsSync(clientHtaccess) && !fs.existsSync(distHtaccess)) {
    fs.copyFileSync(clientHtaccess, distHtaccess);
  }
  await zipFullDirectory(CLIENT_DIST_DIR, primaryFrontendZip);

  // 3. Mirror both packages to Desktop
  const desktopDir = 'C:\\Users\\shubh\\Desktop';
  if (fs.existsSync(desktopDir)) {
    console.log('\n--- Copying to Desktop ---');
    fs.copyFileSync(primaryBackendZip, path.join(desktopDir, 'tl_backend_deploy.zip'));
    console.log(`Copied tl_backend_deploy.zip to ${desktopDir}`);
    fs.copyFileSync(primaryFrontendZip, path.join(desktopDir, 'tl_frontend_deploy.zip'));
    console.log(`Copied tl_frontend_deploy.zip to ${desktopDir}`);
  }

  console.log('\n====================================================');
  console.log('ALL DEPLOYMENT PACKAGES CREATED SUCCESSFULLY!');
  console.log('====================================================');
}

main().catch((err) => {
  console.error('Packaging failed:', err);
  process.exit(1);
});
