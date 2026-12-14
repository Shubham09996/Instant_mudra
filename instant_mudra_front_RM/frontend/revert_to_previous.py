import shutil

# 1. Restore routes-D0dT-HMj.js
src_server_routes = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\routes-D0dT-HMj.js"
dst_server_routes = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\routes-D0dT-HMj.js"
shutil.copyfile(src_server_routes, dst_server_routes)
print("Restored routes-D0dT-HMj.js")

# 2. Restore routes-CN_vWDNZ.js
src_client_routes = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\routes-CN_vWDNZ.js"
dst_client_routes = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\routes-CN_vWDNZ.js"
shutil.copyfile(src_client_routes, dst_client_routes)
print("Restored routes-CN_vWDNZ.js")

# 3. Restore heroImg-MsSQXgRn.webp
src_hero_img = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\heroImg-MsSQXgRn.webp"
dst_hero_img = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\heroImg-MsSQXgRn.webp"
shutil.copyfile(src_hero_img, dst_hero_img)
print("Restored heroImg-MsSQXgRn.webp")

# 4. Clean up CSS in styles-BXUek3EF.css
css_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\styles-BXUek3EF.css"
with open(css_path, 'r', encoding='utf-8') as f:
    css = f.read()

# Cut off any added sections
for marker in ['/* === NEXT-LEVEL FINTECH UI ENHANCEMENTS === */', '/* === NEXT-LEVEL ULTRA LUXURY ANIMATIONS & EFFECTS === */']:
    idx = css.find(marker)
    if idx != -1:
        css = css[:idx]

# Ensure lending-partners remains hidden
if '.lending-partners' not in css:
    css += '\n.lending-partners, .partner-card, .partner-disclosure { display: none !important; }\n'

with open(css_path, 'w', encoding='utf-8') as f:
    f.write(css)
print("Restored styles-BXUek3EF.css cleanly")

