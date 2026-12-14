
Add-Type -AssemblyName System.IO.Compression.FileSystem
$z = [System.IO.Compression.ZipFile]::OpenRead('D:\friendly_salary\admin_frontend_deploy.zip')
$z.Entries | ForEach-Object { Write-Host $_.FullName }
$z.Dispose()
