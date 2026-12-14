import fs from 'fs';
import { execSync } from 'child_process';

const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead('D:\\friendly_salary\\admin_frontend_deploy.zip')
$z.Entries | ForEach-Object { Write-Host $_.FullName }
$z.Dispose()
`;

fs.writeFileSync('backend/scratch/list_zip_entries.ps1', psScript);
const out = execSync('powershell -ExecutionPolicy Bypass -File backend/scratch/list_zip_entries.ps1', { encoding: 'utf8' });
console.log(out);
