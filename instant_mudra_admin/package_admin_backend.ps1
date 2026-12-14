Add-Type -AssemblyName System.IO.Compression.FileSystem

$locations = @('D:\friendly_salary', 'C:\Users\shubh\Desktop')

foreach ($loc in $locations) {
    $abZip = Join-Path $loc "admin_backend_deploy.zip"
    if (Test-Path $abZip) { Remove-Item $abZip -Force }
    $abFiles = Get-ChildItem -Path "D:\friendly_salary\friendly_salary_admin\backend" -Force | Where-Object { $_.Name -ne 'node_modules' -and $_.Name -ne '.git' -and $_.Name -ne 'uploads' }
    Compress-Archive -Path $abFiles.FullName -DestinationPath $abZip -Force
    Write-Host "Packaged $abZip successfully"
}
