$fZipSource = 'D:\friendly_salary\friendly_salary_credit\credit_frontend_deploy.zip'
$bZipSource = 'D:\friendly_salary\friendly_salary_credit\credit_backend_deploy.zip'
$bModZipSource = 'D:\friendly_salary\friendly_salary_credit\credit_backend_with_modules.zip'

if (Test-Path $fZipSource) { Remove-Item $fZipSource -Force }
$fFiles = Get-ChildItem -Path 'D:\friendly_salary\friendly_salary_credit\client\dist\*' -Force
Compress-Archive -Path $fFiles.FullName -DestinationPath $fZipSource -Force
Write-Host "Created $fZipSource"

if (Test-Path $bZipSource) { Remove-Item $bZipSource -Force }
$bFiles = Get-ChildItem -Path 'D:\friendly_salary\friendly_salary_credit\server' -Force | Where-Object { $_.Name -ne 'node_modules' -and $_.Name -ne 'package-lock.json' -and $_.Name -ne '.git' -and $_.Name -ne 'scratch' -and $_.Name -ne 'scratch_shubham.js' -and $_.Name -ne 'test_remote_db.mjs' }
Compress-Archive -Path $bFiles.FullName -DestinationPath $bZipSource -Force
Write-Host "Created $bZipSource"

if (Test-Path $bModZipSource) { Remove-Item $bModZipSource -Force }
$bModFiles = Get-ChildItem -Path 'D:\friendly_salary\friendly_salary_credit\server' -Force | Where-Object { $_.Name -ne 'package-lock.json' -and $_.Name -ne '.git' -and $_.Name -ne 'scratch' -and $_.Name -ne 'scratch_shubham.js' -and $_.Name -ne 'test_remote_db.mjs' }
Compress-Archive -Path $bModFiles.FullName -DestinationPath $bModZipSource -Force
Write-Host "Created $bModZipSource"

$otherLocs = @('D:\friendly_salary', 'C:\Users\shubh\Desktop')
foreach ($l in $otherLocs) {
  if (Test-Path $l) {
    Copy-Item $fZipSource -Destination (Join-Path $l 'credit_frontend_deploy.zip') -Force
    Copy-Item $bZipSource -Destination (Join-Path $l 'credit_backend_deploy.zip') -Force
    Copy-Item $bModZipSource -Destination (Join-Path $l 'credit_backend_with_modules.zip') -Force
    Write-Host "Copied packages to $l"
  }
}
Write-Host "All deployment packages created and copied successfully!"
