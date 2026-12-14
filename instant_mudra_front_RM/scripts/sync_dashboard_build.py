import os
import shutil

src = os.path.abspath('telle-dashboard/Dashboard/dist')
targets = [
    os.path.abspath('frontend/telecaller'),
    os.path.abspath('frontend/TLCPANEL'),
    os.path.abspath('frontend/build/dist/client/telecaller'),
    os.path.abspath('frontend/build/dist/client/TLCPANEL'),
    os.path.abspath('server/telecaller'),
    os.path.abspath('server/public'),
    os.path.abspath('telecaller_cpanel_build')
]

for target in targets:
    if os.path.exists(target):
        # copy files from src to target
        for root, dirs, files in os.walk(src):
            rel = os.path.relpath(root, src)
            target_root = os.path.join(target, rel)
            os.makedirs(target_root, exist_ok=True)
            for f in files:
                shutil.copy2(os.path.join(root, f), os.path.join(target_root, f))
        print(f'Synced to {target}')
