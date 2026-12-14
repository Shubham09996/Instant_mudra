Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = "d:\FriendlySalary_admin2"
$backendDir = Join-Path $root "backend"

# 1. Quick patch zip: backend_mobile_auth_update.zip
$mobileAuthZip = Join-Path $root "backend_mobile_auth_update.zip"
if (Test-Path $mobileAuthZip) { Remove-Item -Force $mobileAuthZip }
$tempPatch = Join-Path $env:TEMP ("patch_" + (Get-Random))
New-Item -ItemType Directory -Path (Join-Path $tempPatch "src\controllers") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $tempPatch "src\routes") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $tempPatch "src\services") -Force | Out-Null

# Direct files
Copy-Item (Join-Path $backendDir "src\controllers\authController.js") (Join-Path $tempPatch "authController.js")
Copy-Item (Join-Path $backendDir "src\routes\authRoutes.js") (Join-Path $tempPatch "authRoutes.js")
Copy-Item (Join-Path $backendDir "src\services\otpNotificationService.js") (Join-Path $tempPatch "otpNotificationService.js")
Copy-Item (Join-Path $backendDir ".env") (Join-Path $tempPatch ".env")

# Preserved folder hierarchy
Copy-Item (Join-Path $backendDir "src\controllers\authController.js") (Join-Path $tempPatch "src\controllers\authController.js")
Copy-Item (Join-Path $backendDir "src\routes\authRoutes.js") (Join-Path $tempPatch "src\routes\authRoutes.js")
Copy-Item (Join-Path $backendDir "src\services\otpNotificationService.js") (Join-Path $tempPatch "src\services\otpNotificationService.js")

[System.IO.Compression.ZipFile]::CreateFromDirectory($tempPatch, $mobileAuthZip)
Remove-Item -Recurse -Force $tempPatch
Write-Host "[OK] backend_mobile_auth_update.zip created."

# 2. backend_update_for_cpanel.zip
$cpanelUpdateZip = Join-Path $root "backend_update_for_cpanel.zip"
Copy-Item $mobileAuthZip $cpanelUpdateZip -Force
Write-Host "[OK] backend_update_for_cpanel.zip created."

# 3. Full Backend Zip: backend.zip & backend_cpanel.zip
$tempBack = Join-Path $env:TEMP ("friendlysalary_back_" + (Get-Random))
New-Item -ItemType Directory -Path $tempBack -Force | Out-Null
robocopy $backendDir $tempBack /E /XD node_modules .git logs /XF *.log /NJH /NJS /NDL /NC /NS | Out-Null

$backendZip = Join-Path $root "backend.zip"
if (Test-Path $backendZip) { Remove-Item -Force $backendZip }
[System.IO.Compression.ZipFile]::CreateFromDirectory($tempBack, $backendZip)
Write-Host "[OK] backend.zip created."

$backendCpanelZip = Join-Path $root "backend_cpanel.zip"
Copy-Item $backendZip $backendCpanelZip -Force
Write-Host "[OK] backend_cpanel.zip created."

Remove-Item -Recurse -Force $tempBack

# 4. friendlysalary_cpanel_complete.zip
$completeZip = Join-Path $root "friendlysalary_cpanel_complete.zip"
$tempComplete = Join-Path $env:TEMP ("friendlysalary_complete_" + (Get-Random))
New-Item -ItemType Directory -Path $tempComplete -Force | Out-Null
$tempCompleteBackend = Join-Path $tempComplete "backend"
New-Item -ItemType Directory -Path $tempCompleteBackend -Force | Out-Null
robocopy $backendDir $tempCompleteBackend /E /XD node_modules .git logs /XF *.log /NJH /NJS /NDL /NC /NS | Out-Null

$tempCompleteFrontend = Join-Path $tempComplete "frontend_dist"
Copy-Item (Join-Path $root "frontend\dist") -Destination $tempCompleteFrontend -Recurse -Force
Copy-Item (Join-Path $root "CPANEL_DEPLOY_GUIDE.md") -Destination $tempComplete -Force

if (Test-Path $completeZip) { Remove-Item -Force $completeZip }
[System.IO.Compression.ZipFile]::CreateFromDirectory($tempComplete, $completeZip)
Remove-Item -Recurse -Force $tempComplete
Write-Host "[OK] friendlysalary_cpanel_complete.zip created."
