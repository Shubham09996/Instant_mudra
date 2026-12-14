import fs from 'fs';
import { execSync } from 'child_process';

const script = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead('D:\\friendly_salary\\admin_backend_deploy.zip')
$e = $z.Entries | Where-Object { $_.FullName -like '*userModel.js*' }
Write-Host "Found entry: $($e.FullName), Length: $($e.Length)"
$s = $e.Open()
$r = New-Object System.IO.StreamReader($s)
$text = $r.ReadToEnd()
$r.Close()
$s.Close()
$z.Dispose()
$hasDef = $text.Contains('function isUserRejected')
$hasCall = $text.Contains('isUserRejected(')
Write-Host "Has isUserRejected def: $hasDef"
Write-Host "Has isUserRejected call: $hasCall"
`;

fs.writeFileSync('backend/scratch/tmp_ps.ps1', script);
try {
  const res = execSync('powershell -ExecutionPolicy Bypass -File backend/scratch/tmp_ps.ps1', { encoding: 'utf8' });
  console.log(res);
} catch (e) {
  console.error(e);
}
