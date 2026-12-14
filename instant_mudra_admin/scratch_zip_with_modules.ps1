$locations = @('D:\friendly_salary', 'C:\Users\shubh\Desktop')

$sourceFiles = Get-ChildItem -Path "D:\friendly_salary\friendly_salary_admin\backend" -Force | Where-Object { 
    $_.Name -ne '.git' -and $_.Name -ne 'uploads' -and $_.Name -ne 'scratch' -and $_.Name -ne 'tests'
}

foreach ($loc in $locations) {
    $zipPath = Join-Path $loc "admin_backend_with_modules.zip"
    if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
    Write-Host "Creating $zipPath with all modules included..."
    Compress-Archive -Path $sourceFiles.FullName -DestinationPath $zipPath -Force
    Write-Host "Created $zipPath successfully!"
}

Get-Item "D:\friendly_salary\admin_backend_with_modules.zip" | Select-Object Name, Length, LastWriteTime
