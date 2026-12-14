$ErrorActionPreference = "Stop"
$timestamp = Get-Date -Format "HHmmss"

Write-Host "Packaging all 3 deploy zips..."

# 1. Frontend
$frontendDist = "d:\friendly_salary\friendly_salary_admin\frontend\dist"
$frontendZipD = "D:\friendly_salary\admin_frontend_deploy.zip"
$frontendZipDesktop = "C:\Users\shubh\Desktop\admin_frontend_deploy.zip"
Remove-Item $frontendZipD -ErrorAction SilentlyContinue
Remove-Item $frontendZipDesktop -ErrorAction SilentlyContinue
Compress-Archive -Path "$frontendDist\*" -DestinationPath $frontendZipD -Force
Copy-Item $frontendZipD $frontendZipDesktop -Force
Write-Host "✓ Frontend zip done: $(Get-Item $frontendZipD | Select-Object -ExpandProperty Length) bytes"

# 2. Backend without node_modules
$backendSrc = "d:\friendly_salary\friendly_salary_admin\backend"
$backendZipD = "D:\friendly_salary\admin_backend_deploy.zip"
$backendZipDesktop = "C:\Users\shubh\Desktop\admin_backend_deploy.zip"
Remove-Item $backendZipD -ErrorAction SilentlyContinue
Remove-Item $backendZipDesktop -ErrorAction SilentlyContinue

$backendFiles = Get-ChildItem -Path $backendSrc -Recurse -File | 
    Where-Object { $_.FullName -notlike "*\node_modules\*" -and $_.FullName -notlike "*\scratch\*" }
$tempDir = "d:\friendly_salary\_backend_temp_$timestamp"
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null
foreach ($f in $backendFiles) {
    $rel = $f.FullName.Substring($backendSrc.Length + 1)
    $dest = Join-Path $tempDir $rel
    $destDir = Split-Path $dest -Parent
    if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
    Copy-Item $f.FullName $dest -Force
}
Compress-Archive -Path "$tempDir\*" -DestinationPath $backendZipD -Force
Copy-Item $backendZipD $backendZipDesktop -Force
Remove-Item $tempDir -Recurse -Force
Write-Host "✓ Backend (no modules) zip done: $(Get-Item $backendZipD | Select-Object -ExpandProperty Length) bytes"

# 3. Backend WITH node_modules
$backendModulesZipD = "D:\friendly_salary\admin_backend_with_modules.zip"
$backendModulesZipDesktop = "C:\Users\shubh\Desktop\admin_backend_with_modules.zip"
Remove-Item $backendModulesZipD -ErrorAction SilentlyContinue
Remove-Item $backendModulesZipDesktop -ErrorAction SilentlyContinue

$allBackendFiles = Get-ChildItem -Path $backendSrc -Recurse -File |
    Where-Object { $_.FullName -notlike "*\scratch\*" }
$tempDir2 = "d:\friendly_salary\_backendmod_temp_$timestamp"
New-Item -ItemType Directory -Path $tempDir2 -Force | Out-Null
foreach ($f in $allBackendFiles) {
    $rel = $f.FullName.Substring($backendSrc.Length + 1)
    $dest = Join-Path $tempDir2 $rel
    $destDir = Split-Path $dest -Parent
    if (-not (Test-Path $destDir)) { New-Item -ItemType Directory -Path $destDir -Force | Out-Null }
    Copy-Item $f.FullName $dest -Force
}
Compress-Archive -Path "$tempDir2\*" -DestinationPath $backendModulesZipD -Force
Copy-Item $backendModulesZipD $backendModulesZipDesktop -Force
Remove-Item $tempDir2 -Recurse -Force
Write-Host "✓ Backend (with modules) zip done: $(Get-Item $backendModulesZipD | Select-Object -ExpandProperty Length) bytes"

Write-Host ""
Write-Host "All 3 deploy zips ready on D:\friendly_salary\ and Desktop!"
