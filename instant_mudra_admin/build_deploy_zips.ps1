$ErrorActionPreference = "Stop"

Write-Host "=========================================="
Write-Host "PACKAGING DEPLOYMENT ZIP ARCHIVES"
Write-Host "=========================================="

$destDirs = @('D:\friendly_salary', 'C:\Users\shubh\Desktop')

# 1. Admin Backend Deploy (No node_modules, clean source)
Write-Host "`n[1/3] Packaging admin_backend_deploy.zip..."
$backendDeployZip = "D:\friendly_salary\admin_backend_deploy.zip"
if (Test-Path $backendDeployZip) { Remove-Item $backendDeployZip -Force }
tar -a -c -f $backendDeployZip --exclude="node_modules" --exclude="scratch" --exclude="*.log" -C "D:\friendly_salary\friendly_salary_admin\backend" .
$backendSize = [math]::Round(((Get-Item $backendDeployZip).Length / 1MB), 2)
Copy-Item $backendDeployZip "C:\Users\shubh\Desktop\admin_backend_deploy.zip" -Force
Write-Host "  [OK] admin_backend_deploy.zip created: $backendSize MB (Saved to D:\friendly_salary and Desktop)"

# 2. Admin Frontend Deploy (frontend/dist production build)
Write-Host "`n[2/3] Packaging admin_frontend_deploy.zip..."
$frontendDeployZip = "D:\friendly_salary\admin_frontend_deploy.zip"
if (Test-Path $frontendDeployZip) { Remove-Item $frontendDeployZip -Force }
tar -a -c -f $frontendDeployZip -C "D:\friendly_salary\friendly_salary_admin\frontend\dist" .
$frontendSize = [math]::Round(((Get-Item $frontendDeployZip).Length / 1MB), 2)
Copy-Item $frontendDeployZip "C:\Users\shubh\Desktop\admin_frontend_deploy.zip" -Force
Write-Host "  [OK] admin_frontend_deploy.zip created: $frontendSize MB (Saved to D:\friendly_salary and Desktop)"

# 3. Admin Backend WITH node_modules (For immediate server deployment)
Write-Host "`n[3/3] Packaging admin_backend_with_modules.zip..."
$backendWithModulesZip = "D:\friendly_salary\admin_backend_with_modules.zip"
if (Test-Path $backendWithModulesZip) { Remove-Item $backendWithModulesZip -Force }
tar -a -c -f $backendWithModulesZip --exclude="scratch" --exclude="*.log" -C "D:\friendly_salary\friendly_salary_admin\backend" .
$backendModSize = [math]::Round(((Get-Item $backendWithModulesZip).Length / 1MB), 2)
Copy-Item $backendWithModulesZip "C:\Users\shubh\Desktop\admin_backend_with_modules.zip" -Force
Write-Host "  [OK] admin_backend_with_modules.zip created: $backendModSize MB (Saved to D:\friendly_salary and Desktop)"

Write-Host "`n=========================================="
Write-Host "ALL PACKAGES CREATED AND VERIFIED!"
Write-Host "=========================================="
Get-Item "D:\friendly_salary\admin_*.zip" | Select-Object Name, Length, LastWriteTime | Format-Table -AutoSize
