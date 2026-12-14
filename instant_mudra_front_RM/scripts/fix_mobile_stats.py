import os
import re

def fix_css():
    css_path = 'frontend/build/dist/client/assets/styles-BXUek3EF.css'
    with open(css_path, 'r', encoding='utf-8') as f:
        css = f.read()

    custom_rule = """
/* Mobile 2x2 Stats Grid for Phones */
.col-span-2 {
  grid-column: span 2 / span 2;
}

@media (max-width: 639px) {
  .stats-band > div {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
    column-gap: 1.25rem !important;
    row-gap: 1.5rem !important;
  }
  .stats-intro {
    grid-column: span 2 / span 2 !important;
    margin-bottom: 0.25rem !important;
    padding-bottom: 1rem !important;
    border-bottom: 1px solid var(--border) !important;
  }
  .stats-item {
    border-bottom: 0 !important;
    padding-bottom: 0 !important;
    padding-left: 0 !important;
  }
}
"""
    if "/* Mobile 2x2 Stats Grid for Phones */" not in css:
        css += custom_rule
        with open(css_path, 'w', encoding='utf-8') as f:
            f.write(css)
        print("CSS: Added mobile 2x2 stats grid rule!")
    else:
        print("CSS: Rule already present")

def fix_routes():
    server_path = 'frontend/build/dist/server/assets/routes-D0dT-HMj.js'
    client_path = 'frontend/build/dist/client/assets/routes-CN_vWDNZ.js'

    # --- Server routes ---
    with open(server_path, 'r', encoding='utf-8') as f:
        s = f.read()

    old_s_div = 'className: "mx-auto grid max-w-6xl gap-7 px-5 py-8 sm:grid-cols-[0.8fr_1fr_1fr] sm:gap-0 sm:px-8 sm:py-9 lg:grid-cols-[0.78fr_repeat(4,1fr)]"'
    new_s_div = 'className: "mx-auto grid max-w-6xl grid-cols-2 gap-x-5 gap-y-7 px-5 py-8 sm:grid-cols-[0.8fr_1fr_1fr] sm:gap-0 sm:px-8 sm:py-9 lg:grid-cols-[0.78fr_repeat(4,1fr)]"'
    if old_s_div in s:
        s = s.replace(old_s_div, new_s_div)
        print("Server routes: Updated to grid-cols-2!")
    else:
        print("WARN: Server routes div not matched")

    old_s_intro = 'className: "stats-intro sm:col-span-3 lg:col-span-1"'
    new_s_intro = 'className: "stats-intro col-span-2 sm:col-span-3 lg:col-span-1 pb-3 sm:pb-0"'
    if old_s_intro in s:
        s = s.replace(old_s_intro, new_s_intro)
        print("Server routes: Updated stats-intro to col-span-2!")

    with open(server_path, 'w', encoding='utf-8') as f:
        f.write(s)

    # --- Client routes ---
    with open(client_path, 'r', encoding='utf-8') as f:
        c = f.read()

    old_c_div = 'className:`mx-auto grid max-w-6xl gap-7 px-5 py-8 sm:grid-cols-[0.8fr_1fr_1fr] sm:gap-0 sm:px-8 sm:py-9 lg:grid-cols-[0.78fr_repeat(4,1fr)]`'
    new_c_div = 'className:`mx-auto grid max-w-6xl grid-cols-2 gap-x-5 gap-y-7 px-5 py-8 sm:grid-cols-[0.8fr_1fr_1fr] sm:gap-0 sm:px-8 sm:py-9 lg:grid-cols-[0.78fr_repeat(4,1fr)]`'
    if old_c_div in c:
        c = c.replace(old_c_div, new_c_div)
        print("Client routes: Updated to grid-cols-2!")
    else:
        print("WARN: Client routes div not matched")

    old_c_intro = 'className:`stats-intro sm:col-span-3 lg:col-span-1`'
    new_c_intro = 'className:`stats-intro col-span-2 sm:col-span-3 lg:col-span-1 pb-3 sm:pb-0`'
    if old_c_intro in c:
        c = c.replace(old_c_intro, new_c_intro)
        print("Client routes: Updated stats-intro to col-span-2!")

    with open(client_path, 'w', encoding='utf-8') as f:
        f.write(c)

if __name__ == '__main__':
    fix_css()
    fix_routes()
