import os
import zipfile

def create_frontend_zip():
    zip_path = 'frontend_deploy.zip'
    frontend_dir = os.path.abspath('frontend')
    
    files_to_add = [
        'app.js',
        'server.mjs',
        'package.json',
        'package-lock.json',
        '.env',
        '.htaccess',
    ]
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for fname in files_to_add:
            full_path = os.path.join(frontend_dir, fname)
            if os.path.exists(full_path):
                zf.write(full_path, fname)
                print(f'[frontend] Added: {fname}')
            else:
                print(f'[frontend] MISSING: {fname}')
        
        build_dir = os.path.join(frontend_dir, 'build')
        for root, dirs, files in os.walk(build_dir):
            for file in files:
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, frontend_dir)
                zf.write(full_path, rel_path)
        
        for folder in ['telecaller', 'TLCPANEL']:
            f_dir = os.path.join(frontend_dir, folder)
            if os.path.exists(f_dir):
                for root, dirs, files in os.walk(f_dir):
                    for file in files:
                        full_path = os.path.join(root, file)
                        rel_path = os.path.relpath(full_path, frontend_dir)
                        zf.write(full_path, rel_path)
    
    size_mb = os.path.getsize(zip_path) / (1024 * 1024)
    print(f'frontend_deploy.zip built: {size_mb:.2f} MB')

def create_server_zip():
    zip_path = 'server_deploy.zip'
    server_dir = os.path.abspath('server')
    
    files_to_add = [
        'app.js',
        'package.json',
        'package-lock.json',
        '.env',
        '.env.example',
        '.htaccess',
        'schema.sql',
        'index.html',
        'favicon.ico',
        'favicon.png',
        'favicon.svg',
        'logo.png',
        'friendlysalary-logo.png',
        'manifest.json',
    ]
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for fname in files_to_add:
            full_path = os.path.join(server_dir, fname)
            if os.path.exists(full_path):
                zf.write(full_path, fname)
                print(f'[server] Added: {fname}')
            else:
                print(f'[server] MISSING: {fname}')
        
        dist_dir = os.path.join(server_dir, 'dist')
        for root, dirs, files in os.walk(dist_dir):
            for file in files:
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, server_dir)
                zf.write(full_path, rel_path)

        src_dir = os.path.join(server_dir, 'src')
        for root, dirs, files in os.walk(src_dir):
            for file in files:
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, server_dir)
                zf.write(full_path, rel_path)

        scripts_dir = os.path.join(server_dir, 'scripts')
        for root, dirs, files in os.walk(scripts_dir):
            for file in files:
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, server_dir)
                zf.write(full_path, rel_path)

        for folder in ['telecaller', 'public', 'assets', 'node_modules/hostinger-mail-api-sdk']:
            f_dir = os.path.join(server_dir, folder)
            if os.path.exists(f_dir):
                for root, dirs, files in os.walk(f_dir):
                    for file in files:
                        full_path = os.path.join(root, file)
                        rel_path = os.path.relpath(full_path, server_dir)
                        zf.write(full_path, rel_path)
                
    size_mb = os.path.getsize(zip_path) / (1024 * 1024)
    print(f'server_deploy.zip built: {size_mb:.2f} MB')

def create_telecaller_zip():
    zip_path = 'telecaller_deploy.zip'
    tc_dir = os.path.abspath('telecaller_cpanel_build')
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(tc_dir):
            for file in files:
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, tc_dir)
                zf.write(full_path, rel_path)
                
    size_mb = os.path.getsize(zip_path) / (1024 * 1024)
    print(f'telecaller_deploy.zip built: {size_mb:.2f} MB')

def create_project_zip():
    zip_path = 'friendly_salary_project.zip'
    skip = {'node_modules', '.git', '.gemini', '.cache', 'dist_old', 'archive'}
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk('.'):
            dirs[:] = [d for d in dirs if d not in skip]
            for f in files:
                if f.endswith('.zip'):
                    continue
                full_path = os.path.join(root, f)
                rel_path = os.path.relpath(full_path, '.')
                zf.write(full_path, rel_path)
                
    size_mb = os.path.getsize(zip_path) / (1024 * 1024)
    print(f'friendly_salary_project.zip built: {size_mb:.2f} MB')

if __name__ == '__main__':
    create_frontend_zip()
    create_server_zip()
    create_telecaller_zip()
    create_project_zip()

