import os
import shutil
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC_DIST = os.path.join(ROOT, "telle-dashboard", "Dashboard", "dist")

TARGET_DIRS = [
    os.path.join(ROOT, "telecaller_cpanel_build"),
    os.path.join(ROOT, "server", "public"),
    os.path.join(ROOT, "server", "telecaller"),
    os.path.join(ROOT, "frontend", "telecaller"),
    os.path.join(ROOT, "frontend", "TLCPANEL"),
    os.path.join(ROOT, "frontend", "build", "dist", "client", "telecaller"),
    os.path.join(ROOT, "frontend", "build", "dist", "client", "TLCPANEL"),
]

print("1. Syncing build files from:", SRC_DIST)
if os.path.exists(SRC_DIST):
    for target in TARGET_DIRS:
        os.makedirs(target, exist_ok=True)
        # Copy assets directory (remove stale hashed index-*.js/css files first)
        src_assets = os.path.join(SRC_DIST, "assets")
        dst_assets = os.path.join(target, "assets")
        if os.path.exists(src_assets):
            os.makedirs(dst_assets, exist_ok=True)
            for old_asset in os.listdir(dst_assets):
                if (old_asset.startswith("index") and (old_asset.endswith(".js") or old_asset.endswith(".css"))):
                    try:
                        os.remove(os.path.join(dst_assets, old_asset))
                    except OSError:
                        pass
            for item in os.listdir(src_assets):
                s = os.path.join(src_assets, item)
                d = os.path.join(dst_assets, item)
                if os.path.isfile(s):
                    shutil.copy2(s, d)
        # Copy index.html and other root files
        for item in os.listdir(SRC_DIST):
            s = os.path.join(SRC_DIST, item)
            d = os.path.join(target, item)
            if os.path.isfile(s):
                shutil.copy2(s, d)
        print("  -> Synced to:", os.path.relpath(target, ROOT))
else:
    print("Error: SRC_DIST does not exist!")

def make_zip(zip_path, folder_path, exclude_dirs=None, exclude_files=None):
    if exclude_dirs is None:
        exclude_dirs = set()
    if exclude_files is None:
        exclude_files = set()
    
    print(f"Creating {os.path.basename(zip_path)} from {os.path.relpath(folder_path, ROOT)}...")
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        for root, dirs, files in os.walk(folder_path):
            dirs[:] = [d for d in dirs if d not in exclude_dirs]
            for file in files:
                if file in exclude_files or file.endswith('.zip'):
                    continue
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, folder_path)
                zipf.write(full_path, rel_path)
    size_mb = os.path.getsize(zip_path) / (1024 * 1024)
    print(f"  -> Generated {os.path.basename(zip_path)}: {size_mb:.2f} MB")

# 1. telecaller_deploy.zip (from telecaller_cpanel_build)
tc_build = os.path.join(ROOT, "telecaller_cpanel_build")
make_zip(os.path.join(ROOT, "telecaller_deploy.zip"), tc_build)

# 2. frontend_deploy.zip (complete Phusion Passenger frontend for public_html)
fe_dir = os.path.join(ROOT, "frontend")
fe_zip_path = os.path.join(ROOT, "frontend_deploy.zip")
print(f"Creating frontend_deploy.zip from {fe_dir}...")
with zipfile.ZipFile(fe_zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
    for fname in ['app.js', 'server.mjs', 'package.json', 'package-lock.json', '.env', '.htaccess']:
        fpath = os.path.join(fe_dir, fname)
        if os.path.exists(fpath):
            zf.write(fpath, fname)
    for folder in ['build', 'telecaller', 'TLCPANEL']:
        f_folder = os.path.join(fe_dir, folder)
        if os.path.exists(f_folder):
            for root, dirs, files in os.walk(f_folder):
                dirs[:] = [d for d in dirs if d not in {'node_modules', '.git', '.cache'}]
                for file in files:
                    if file.endswith('.zip'):
                        continue
                    full_p = os.path.join(root, file)
                    rel_p = os.path.relpath(full_p, fe_dir)
                    zf.write(full_p, rel_p)
fe_size_mb = os.path.getsize(fe_zip_path) / (1024 * 1024)
print(f"  -> Generated frontend_deploy.zip: {fe_size_mb:.2f} MB")

# 3. server_deploy.zip (from server, excluding node_modules except hostinger-mail-api-sdk)
server_dir = os.path.join(ROOT, "server")
server_zip_path = os.path.join(ROOT, "server_deploy.zip")
make_zip(
    server_zip_path,
    server_dir,
    exclude_dirs={"node_modules", ".git", ".cache", "tmp", "logs"}
)
# Ensure hostinger-mail-api-sdk is included
hostinger_sdk = os.path.join(server_dir, "node_modules", "hostinger-mail-api-sdk")
if os.path.exists(hostinger_sdk):
    with zipfile.ZipFile(server_zip_path, 'a', zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(hostinger_sdk):
            for file in files:
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, server_dir)
                zf.write(full_path, rel_path)
    print("  -> Appended node_modules/hostinger-mail-api-sdk to server_deploy.zip")

# 4. friendly_salary_project.zip
print("4. Creating friendly_salary_project.zip...")
proj_zip = os.path.join(ROOT, "friendly_salary_project.zip")
skip_proj = {'node_modules', '.git', '.gemini', '.cache', 'dist_old', 'archive', 'tmp', 'logs'}
with zipfile.ZipFile(proj_zip, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in skip_proj]
        for f in files:
            if f.endswith('.zip'):
                continue
            full_path = os.path.join(root, f)
            rel_path = os.path.relpath(full_path, ROOT)
            zf.write(full_path, rel_path)
proj_mb = os.path.getsize(proj_zip) / (1024 * 1024)
print(f"  -> Generated friendly_salary_project.zip: {proj_mb:.2f} MB")

print("Done! All packages updated successfully.")
