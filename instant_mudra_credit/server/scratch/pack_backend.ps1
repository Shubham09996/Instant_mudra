$bZip = 'D:\friendly_salary\friendly_salary_credit\credit_backend_deploy.zip'
if (Test-Path $bZip) { Remove-Item $bZip -Force }
$bFiles = Get-ChildItem -Path 'D:\friendly_salary\friendly_salary_credit\server' -Force | Where-Object { $_.Name -ne 'node_modules' -and $_.Name -ne 'package-lock.json' -and $_.Name -ne '.git' -and $_.Name -ne 'scratch' -and $_.Name -ne 'scratch_shubham.js' -and $_.Name -ne 'test_remote_db.mjs' }
Compress-Archive -Path $bFiles.FullName -DestinationPath $bZip -Force
Copy-Item $bZip -Destination 'C:\Users\shubh\Desktop\credit_backend_deploy.zip' -Force
Copy-Item $bZip -Destination 'D:\friendly_salary\credit_backend_deploy.zip' -Force
Write-Host 'Backend deploy package updated successfully!'
