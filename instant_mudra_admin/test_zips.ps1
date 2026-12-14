Add-Type -AssemblyName System.IO.Compression.FileSystem

function Verify-Zip($path) {
    Write-Host "=== $path ==="
    $z = [System.IO.Compression.ZipFile]::OpenRead($path)
    foreach ($e in $z.Entries) {
        if ($e.Name -match 'htaccess|server\.js|fix_node') {
            Write-Host "  Found: $($e.FullName)"
        }
    }
    $z.Dispose()
}

Verify-Zip 'C:\Users\shubh\Desktop\admin_backend_deploy.zip'
Verify-Zip 'D:\friendly_salary\admin_backend_deploy.zip'
