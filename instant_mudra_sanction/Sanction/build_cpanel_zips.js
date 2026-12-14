const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const rootDir = path.resolve(__dirname);
const frontendDist = path.join(rootDir, 'Frontend', 'dist');
const serverDir = path.join(rootDir, 'server');
const outputDir = rootDir;

console.log('=== CREATING CPANEL ZIP PACKAGES ===');

// 1. Frontend Dist Zip (sanction_frontend_dist.zip)
const frontendZip = path.join(outputDir, 'sanction_frontend_dist.zip');
if (fs.existsSync(frontendZip)) fs.unlinkSync(frontendZip);

const stagingFrontendDir = path.join(rootDir, 'staging_frontend_dist');
if (fs.existsSync(stagingFrontendDir)) {
  fs.rmSync(stagingFrontendDir, { recursive: true, force: true });
}
fs.mkdirSync(stagingFrontendDir, { recursive: true });

function copyFrontendFiltered(src, dest) {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'index.bundle.js' || entry.name === 'index.bundle.css') continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true });
      copyFrontendFiltered(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}
copyFrontendFiltered(frontendDist, stagingFrontendDir);

console.log('Creating sanction_frontend_dist.zip...');
execSync(`powershell -NoProfile -Command "Get-ChildItem -Path '${stagingFrontendDir}' -Force | Compress-Archive -DestinationPath '${frontendZip}' -Force"`, { stdio: 'inherit' });
console.log('Frontend Dist Zip Created:', (fs.statSync(frontendZip).size / 1024).toFixed(1), 'KB');

// 2. Prepare clean backend directory for cPanel
const stagingBackendDir = path.join(rootDir, 'staging_backend_cpanel');
if (fs.existsSync(stagingBackendDir)) {
  fs.rmSync(stagingBackendDir, { recursive: true, force: true });
}
fs.mkdirSync(stagingBackendDir, { recursive: true });

// Copy server files excluding node_modules, .git, client builds, customer_documents, scripts, and test/temp files
const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  'client',
  'scripts',
  'tmp',
  'customer_documents',
  'customer_document',
  'documents',
  'public_html',
  'uploads',
  'logs',
  'staging_backend_cpanel',
  'staging_full_deployment'
]);

function shouldExcludeFile(fileName, parentDirName) {
  if (fileName === '.htaccess' || fileName === '.env' || fileName === '.env.example' || fileName === 'package.json' || fileName === 'package-lock.json') {
    return false;
  }
  if (
    fileName.endsWith('.log') ||
    fileName.endsWith('.zip') ||
    fileName.endsWith('.pdf') ||
    fileName.endsWith('.tmp') ||
    fileName.endsWith('.bak') ||
    /^test_.*\.js$/i.test(fileName) ||
    /^check_.*\.js$/i.test(fileName) ||
    /\.(test|spec)\.(js|ts|jsx|tsx)$/i.test(fileName) ||
    fileName === 'temp_old_controller.js'
  ) {
    return true;
  }
  if (parentDirName === 'assets' && /^index[-.].*\.(js|css|html)$/i.test(fileName)) {
    return true;
  }
  return false;
}

function copyDirFiltered(src, dest) {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  const parentDirName = path.basename(src);
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue;
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      fs.mkdirSync(destPath, { recursive: true });
      copyDirFiltered(srcPath, destPath);
    } else {
      if (shouldExcludeFile(entry.name, parentDirName)) continue;
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      fs.copyFileSync(srcPath, destPath);
    }
  }
}
copyDirFiltered(serverDir, stagingBackendDir);

// 3. Backend cPanel Zip (sanction_backend_cpanel.zip)
const backendZip = path.join(outputDir, 'sanction_backend_cpanel.zip');
if (fs.existsSync(backendZip)) fs.unlinkSync(backendZip);

console.log('Creating sanction_backend_cpanel.zip...');
execSync(`powershell -NoProfile -Command "Get-ChildItem -Path '${stagingBackendDir}' -Force | Compress-Archive -DestinationPath '${backendZip}' -Force"`, { stdio: 'inherit' });
console.log('Backend cPanel Zip Created:', (fs.statSync(backendZip).size / 1024).toFixed(1), 'KB');

// 4. Combined cPanel Deployment Package (cpanel_full_deployment.zip)
const stagingFullDir = path.join(rootDir, 'staging_full_deployment');
if (fs.existsSync(stagingFullDir)) {
  fs.rmSync(stagingFullDir, { recursive: true, force: true });
}
fs.mkdirSync(stagingFullDir, { recursive: true });

// Subfolder 1: frontend_dist
const fullFrontend = path.join(stagingFullDir, 'frontend_dist_for_friendlysalary.com_sanction');
fs.mkdirSync(fullFrontend, { recursive: true });
function copyAll(src, dest) {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true });
      copyAll(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}
copyFrontendFiltered(frontendDist, fullFrontend);

// Subfolder 2: backend_server
const fullBackend = path.join(stagingFullDir, 'backend_server_for_sanction.friendlysalary.site');
fs.mkdirSync(fullBackend, { recursive: true });
copyAll(stagingBackendDir, fullBackend);

// Add Deployment Instructions
const instructions = `================================================================================
FRIENDLY SALARY CPANEL DEPLOYMENT INSTRUCTIONS
================================================================================

1. FRONTEND DEPLOYMENT (https://friendlysalary.com/sanction/):
   - Location on cPanel: public_html/sanction/
   - Root .htaccess note: Ensure public_html/.htaccess redirects /sanction to /sanction/ BEFORE Passenger/root router handles it:
       RewriteRule ^sanction$ /sanction/ [R=301,L]
     (Always access the panel at https://friendlysalary.com/sanction/ with the trailing slash.)
   - Upload & Extract:
     Option A: Upload "sanction_frontend_dist.zip" into public_html/sanction/ and click "Extract".
     Option B: From "cpanel_full_deployment.zip", upload the contents of "frontend_dist_for_friendlysalary.com_sanction/".
   - Key Files Included:
     * index.html (Configured with <base href="/sanction/"> and API pointing to https://sanction.friendlysalary.site)
     * assets/ (Production JS & CSS chunks)
     * .htaccess (Apache mod_rewrite SPA fallback rules so deep-links reload without 404)
     * .env (VITE_BACKEND_URL=https://sanction.friendlysalary.site)
     * Branding assets (logos, favicons)

2. BACKEND DEPLOYMENT (https://sanction.friendlysalary.site):
   - Location on cPanel: Subdomain root for "sanction.friendlysalary.site" (e.g. /home/salary/sanction_backend or public_html/sanction_backend)
   - Setup Node.js App in cPanel:
     * Node.js Version: 18.x or 20.x
     * Application mode: Production
     * Application root: sanction_backend (or your path)
     * Application URL: sanction.friendlysalary.site
     * Application startup file: app.js
   - Upload & Extract:
     Option A: Upload "sanction_backend_cpanel.zip" and click "Extract".
     Option B: From "cpanel_full_deployment.zip", upload the contents of "backend_server_for_sanction.friendlysalary.site/".
   - Key Files Included:
     * .env (Production variables: FRONTEND_URL=https://friendlysalary.com/sanction, DB credentials, Hostinger Mail tokens)
     * .htaccess (Phusion Passenger Node.js entry point & CORS origin headers)
     * app.js & index.js
     * controllers/, services/, routes/, middleware/, creditManagement/
     * package.json
   - In cPanel "Setup Node.js App", click "Run NPM Install" and then click "Restart".

================================================================================
Generated on: ${new Date().toISOString()}
================================================================================
`;
fs.writeFileSync(path.join(stagingFullDir, 'DEPLOYMENT_INSTRUCTIONS.txt'), instructions);

// Zip the full deployment package
const fullZip = path.join(outputDir, 'cpanel_full_deployment.zip');
if (fs.existsSync(fullZip)) fs.unlinkSync(fullZip);

console.log('Creating cpanel_full_deployment.zip...');
execSync(`powershell -NoProfile -Command "Get-ChildItem -Path '${stagingFullDir}' -Force | Compress-Archive -DestinationPath '${fullZip}' -Force"`, { stdio: 'inherit' });
console.log('Full Deployment Zip Created:', (fs.statSync(fullZip).size / 1024).toFixed(1), 'KB');

// Cleanup temporary staging folders
fs.rmSync(stagingFrontendDir, { recursive: true, force: true });
fs.rmSync(stagingBackendDir, { recursive: true, force: true });
fs.rmSync(stagingFullDir, { recursive: true, force: true });

// Also generate client.zip and server.zip aliases
const clientZip = path.join(outputDir, 'client.zip');
const serverZip = path.join(outputDir, 'server.zip');
fs.copyFileSync(frontendZip, clientZip);
fs.copyFileSync(backendZip, serverZip);

// Copy zips to parent workspace root as well
const parentDir = path.resolve(rootDir, '..');
if (fs.existsSync(parentDir) && parentDir !== rootDir) {
  try {
    fs.copyFileSync(frontendZip, path.join(parentDir, 'sanction_frontend_dist.zip'));
    fs.copyFileSync(backendZip, path.join(parentDir, 'sanction_backend_cpanel.zip'));
    fs.copyFileSync(fullZip, path.join(parentDir, 'cpanel_full_deployment.zip'));
    fs.copyFileSync(clientZip, path.join(parentDir, 'client.zip'));
    fs.copyFileSync(serverZip, path.join(parentDir, 'server.zip'));
    console.log('Synchronized packages to parent workspace directory as well.');
  } catch (copyErr) {
    console.warn('Parent directory copy note:', copyErr.message);
  }
}

console.log('\n=== SUMMARY OF GENERATED PACKAGES ===');
console.log('1. ' + frontendZip + ' (' + (fs.statSync(frontendZip).size / 1024).toFixed(1) + ' KB)');
console.log('2. ' + backendZip + ' (' + (fs.statSync(backendZip).size / 1024).toFixed(1) + ' KB)');
console.log('3. ' + fullZip + ' (' + (fs.statSync(fullZip).size / 1024).toFixed(1) + ' KB)');
console.log('Done!');
