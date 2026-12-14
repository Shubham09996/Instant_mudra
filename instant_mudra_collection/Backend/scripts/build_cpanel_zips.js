const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const rootDir = path.resolve(__dirname, '../../');
const stagingDir = path.join(rootDir, '.cpanel_staging');

function copyDirRecursive(src, dest, excludes = ['node_modules', '.git']) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    if (excludes.includes(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, excludes);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function makeZip(sourceDir, zipFilePath) {
  if (fs.existsSync(zipFilePath)) {
    fs.unlinkSync(zipFilePath);
  }
  const src = sourceDir.replace(/\\/g, '/');
  const out = zipFilePath.replace(/\\/g, '/');

  const psScript = `
    Add-Type -AssemblyName System.IO.Compression.FileSystem;
    [System.IO.Compression.ZipFile]::CreateFromDirectory('${src}', '${out}', [System.IO.Compression.CompressionLevel]::Optimal, $false);
  `;

  cp.execSync(`powershell -NoProfile -Command "${psScript.replace(/\n/g, ' ')}"`, { stdio: 'inherit' });
  const stat = fs.statSync(zipFilePath);
  const sizeMB = (stat.size / (1024 * 1024)).toFixed(2);
  console.log(`✅ [${path.basename(zipFilePath)}] Created successfully: ${sizeMB} MB`);
}

function verifyZip(zipFilePath) {
  const zipP = zipFilePath.replace(/\\/g, '/');
  const res = cp.execSync(
    `powershell -NoProfile -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip = [System.IO.Compression.ZipFile]::OpenRead('${zipP}'); $zip.Entries | Select-Object -ExpandProperty FullName; $zip.Dispose()"`,
    { encoding: 'utf8' }
  );
  const files = res.split(/\r?\n/).filter(Boolean).map(f => f.replace(/\\/g, '/'));
  const hasHtaccess = files.some(f => f === '.htaccess' || f.endsWith('/.htaccess'));
  const hasEnv = files.some(f => f === '.env' || f.endsWith('/.env'));
  console.log(`🔍 [${path.basename(zipFilePath)}] Total Files: ${files.length} | Contains .htaccess: ${hasHtaccess} | Contains .env: ${hasEnv}`);

  if (!hasHtaccess) {
    throw new Error(`.htaccess MISSING in ${zipFilePath}!`);
  }
  return files;
}

function cleanStaging() {
  if (fs.existsSync(stagingDir)) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

async function run() {
  console.log('🚀 Starting cPanel zip packaging with .htaccess...\n');
  cleanStaging();

  const backendStage = path.join(stagingDir, 'backend');
  const mngrStage = path.join(stagingDir, 'cln_mngr');
  const tlStage = path.join(stagingDir, 'cln_tl');
  const tmStage = path.join(stagingDir, 'cln_tm');
  const fullStage = path.join(stagingDir, 'full_package');

  // 1. Stage Backend
  console.log('📁 Staging Backend files...');
  copyDirRecursive(path.join(rootDir, 'Backend'), backendStage, ['node_modules', '.git', 'uploads', 'test_scraper_attack.py']);
  
  // 2. Stage CLN_MNGR
  console.log('📁 Staging CLN_MNGR files...');
  copyDirRecursive(path.join(rootDir, 'CLN_MNGR'), mngrStage, ['node_modules', '.git']);

  // 3. Stage CLN_TL
  console.log('📁 Staging CLN_TL files...');
  copyDirRecursive(path.join(rootDir, 'CLN_TL'), tlStage, ['node_modules', '.git']);

  // 4. Stage CLN_TM
  console.log('📁 Staging CLN_TM files...');
  copyDirRecursive(path.join(rootDir, 'CLN_TM'), tmStage, ['node_modules', '.git']);

  // 5. Stage Full Package
  console.log('📁 Staging Full Package files...');
  copyDirRecursive(path.join(rootDir, 'Backend'), path.join(fullStage, 'Backend'), ['node_modules', '.git', 'uploads', 'test_scraper_attack.py']);
  copyDirRecursive(path.join(rootDir, 'CLN_MNGR'), path.join(fullStage, 'CLN_MNGR'), ['node_modules', '.git']);
  copyDirRecursive(path.join(rootDir, 'CLN_TL'), path.join(fullStage, 'CLN_TL'), ['node_modules', '.git']);
  copyDirRecursive(path.join(rootDir, 'CLN_TM'), path.join(fullStage, 'CLN_TM'), ['node_modules', '.git']);

  // Output paths
  const backendZip = path.join(rootDir, 'friendlysalary_backend_cpanel.zip');
  const mngrZip = path.join(rootDir, 'friendlysalary_cln_mngr_cpanel.zip');
  const tlZip = path.join(rootDir, 'friendlysalary_cln_tl_cpanel.zip');
  const tmZip = path.join(rootDir, 'friendlysalary_cln_tm_cpanel.zip');
  const fullZip = path.join(rootDir, 'friendlysalary_full_cpanel_package.zip');

  // Build Zips
  console.log('\n📦 Compressing Backend zip...');
  makeZip(backendStage, backendZip);
  verifyZip(backendZip);

  console.log('\n📦 Compressing Collection Manager zip...');
  makeZip(mngrStage, mngrZip);
  verifyZip(mngrZip);

  console.log('\n📦 Compressing Collection Team Leader zip...');
  makeZip(tlStage, tlZip);
  verifyZip(tlZip);

  console.log('\n📦 Compressing Collection Team zip...');
  makeZip(tmStage, tmZip);
  verifyZip(tmZip);

  console.log('\n📦 Compressing Full Package zip...');
  makeZip(fullStage, fullZip);
  verifyZip(fullZip);

  // Also create short-name aliases for easy upload
  fs.copyFileSync(backendZip, path.join(rootDir, 'Backend.zip'));
  fs.copyFileSync(mngrZip, path.join(rootDir, 'CLN_MNGR.zip'));
  fs.copyFileSync(tlZip, path.join(rootDir, 'CLN_TL.zip'));
  fs.copyFileSync(tmZip, path.join(rootDir, 'CLN_TM.zip'));
  fs.copyFileSync(fullZip, path.join(rootDir, 'Full_Deployment.zip'));
  console.log('✅ Short-name alias zips created: Backend.zip, CLN_MNGR.zip, CLN_TL.zip, CLN_TM.zip, Full_Deployment.zip');

  cleanStaging();
  console.log('\n🎉 ALL CPANEL ZIP PACKAGES COMPLETED & VERIFIED WITH .HTACCESS!');
}

run().catch(err => {
  console.error('Fatal build error:', err);
  cleanStaging();
  process.exit(1);
});
