$fZip = "D:\friendly_salary\friendly_salary_credit\credit_frontend_deploy.zip"
if (Test-Path $fZip) { Remove-Item $fZip -Force }
$fFiles = Get-ChildItem -Path "D:\friendly_salary\friendly_salary_credit\client\dist\*" -Force
Compress-Archive -Path $fFiles.FullName -DestinationPath $fZip -Force
Copy-Item $fZip -Destination "C:\Users\shubh\Desktop\credit_frontend_deploy.zip" -Force
Copy-Item $fZip -Destination "D:\friendly_salary\credit_frontend_deploy.zip" -Force
Write-Host "Frontend package updated successfully!"
