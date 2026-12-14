import fs from 'fs';
import { execSync } from 'child_process';

const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zips = Get-ChildItem -Path 'D:\\friendly_salary' -Filter '*.zip'
foreach ($zp in $zips) {
    Write-Host "ZIP: $($zp.Name) ($($zp.Length) bytes, $($zp.LastWriteTime))"
    try {
        $z = [System.IO.Compression.ZipFile]::OpenRead($zp.FullName)
        $first5 = $z.Entries | Select-Object -First 3 | ForEach-Object { $_.FullName }
        Write-Host "   Entries: $($first5 -join ', ')"
        $z.Dispose()
    } catch {
        Write-Host "   Error opening: $($_.Exception.Message)"
    }
}
`;

fs.writeFileSync('backend/scratch/list_all_zips.ps1', psScript);
const out = execSync('powershell -ExecutionPolicy Bypass -File backend/scratch/list_all_zips.ps1', { encoding: 'utf8' });
console.log(out);
