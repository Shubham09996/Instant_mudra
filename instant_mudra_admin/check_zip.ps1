Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead('D:\friendly_salary\admin_backend_deploy.zip')
foreach ($entry in $zip.Entries) {
    if ($entry.FullName -match 'htaccess|php|server\.js') {
        Write-Host $entry.FullName
    }
}
$zip.Dispose()
