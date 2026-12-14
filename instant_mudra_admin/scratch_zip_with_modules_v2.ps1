$ErrorActionPreference = "Stop"

Write-Host "Creating backend WITH node_modules zip..."

$backendSrc = "d:\friendly_salary\friendly_salary_admin\backend"
$destD = "D:\friendly_salary\admin_backend_with_modules.zip"
$destDesktop = "C:\Users\shubh\Desktop\admin_backend_with_modules.zip"

Remove-Item $destD -ErrorAction SilentlyContinue
Remove-Item $destDesktop -ErrorAction SilentlyContinue

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($destD, [System.IO.Compression.ZipArchiveMode]::Create)

$allFiles = Get-ChildItem -Path $backendSrc -Recurse -File | Where-Object { $_.FullName -notmatch '\\scratch\\' }

$total = $allFiles.Count
$i = 0
foreach ($file in $allFiles) {
    $i++
    if ($i % 500 -eq 0) { Write-Host "  Progress: $i / $total files..." }
    $relPath = $file.FullName.Substring($backendSrc.Length + 1) -replace '\\', '/'
    try {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $file.FullName, $relPath, [System.IO.Compression.CompressionLevel]::Fastest) | Out-Null
    } catch {
        Write-Warning "Skipped: $relPath — $_"
    }
}

$zip.Dispose()

$sizeD = (Get-Item $destD).Length
Write-Host "✓ Created $destD — $([math]::Round($sizeD/1MB, 1)) MB"

Copy-Item $destD $destDesktop -Force
Write-Host "✓ Copied to Desktop"
Write-Host "DONE"
