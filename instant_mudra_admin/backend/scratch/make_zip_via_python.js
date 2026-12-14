const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const src = 'd:\\friendly_salary\\friendly_salary_admin\\backend';
const dest = 'D:\\friendly_salary\\admin_backend_with_modules.zip';
const destDesktop = 'C:\\Users\\shubh\\Desktop\\admin_backend_with_modules.zip';

// Use PowerShell Compress-Archive via node
try {
  if (fs.existsSync(dest)) fs.unlinkSync(dest);
  if (fs.existsSync(destDesktop)) fs.unlinkSync(destDesktop);
} catch(e) {}

console.log('Starting zip via Python zipfile module...');

const pyScript = `
import zipfile, os, shutil
src = r'${src.replace(/\\/g, '\\\\')}' 
dest = r'${dest.replace(/\\/g, '\\\\')}' 

skip_dirs = {'scratch'}

with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED, compresslevel=1) as zf:
    count = 0
    for root, dirs, files in os.walk(src):
        dirs[:] = [d for d in dirs if d not in skip_dirs]
        for file in files:
            filepath = os.path.join(root, file)
            arcname = os.path.relpath(filepath, src)
            try:
                zf.write(filepath, arcname)
                count += 1
                if count % 1000 == 0:
                    print(f'  Progress: {count} files...')
            except Exception as e:
                print(f'  Skipped: {arcname} - {e}')
    print(f'Total files: {count}')

size_mb = os.path.getsize(dest) / 1024 / 1024
print(f'Done: {dest} - {size_mb:.1f} MB')
shutil.copy2(dest, r'${destDesktop.replace(/\\/g, '\\\\')}')
print('Copied to Desktop')
print('ALL DONE')
`;

fs.writeFileSync('d:\\friendly_salary\\make_zip_backend.py', pyScript);
console.log('Python script written, running...');
try {
  const out = execSync('python d:\\friendly_salary\\make_zip_backend.py', { maxBuffer: 10 * 1024 * 1024, timeout: 300000 });
  console.log(out.toString());
} catch(e) {
  console.error(e.stdout?.toString());
  console.error(e.stderr?.toString());
  process.exit(1);
}
