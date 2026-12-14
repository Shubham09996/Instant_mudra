$ErrorActionPreference = "Stop"

$backendZip = "D:\friendly_salary\friendly_salary_credit\credit_backend_deploy.zip"
if (Test-Path $backendZip) { Remove-Item $backendZip -Force }
$backendFiles = Get-ChildItem -Path "D:\friendly_salary\friendly_salary_credit\server" -Force | Where-Object {
    $_.Name -ne "node_modules" -and
    $_.Name -ne "package-lock.json" -and
    $_.Name -ne ".git" -and
    $_.Name -ne "scratch" -and
    $_.Name -ne "scratch_shubham.js" -and
    $_.Name -ne "test_remote_db.mjs"
}
Compress-Archive -Path $backendFiles.FullName -DestinationPath $backendZip -Force
Copy-Item $backendZip -Destination "C:\Users\shubh\Desktop\credit_backend_deploy.zip" -Force
Copy-Item $backendZip -Destination "D:\friendly_salary\credit_backend_deploy.zip" -Force
Write-Host "Backend deploy package created: $(Get-Item $backendZip).Length bytes"

$frontendZip = "D:\friendly_salary\friendly_salary_credit\credit_frontend_deploy.zip"
if (Test-Path $frontendZip) { Remove-Item $frontendZip -Force }
Compress-Archive -Path "D:\friendly_salary\friendly_salary_credit\client\dist\*" -DestinationPath $frontendZip -Force
Copy-Item $frontendZip -Destination "C:\Users\shubh\Desktop\credit_frontend_deploy.zip" -Force
Copy-Item $frontendZip -Destination "D:\friendly_salary\credit_frontend_deploy.zip" -Force
Write-Host "Frontend deploy package created: $(Get-Item $frontendZip).Length bytes"
