import os
import re

def update_css():
    css_path = 'frontend/build/dist/client/assets/styles-BXUek3EF.css'
    with open(css_path, 'r', encoding='utf-8') as f:
        css = f.read()
    
    # 1. Update font-sans to Plus Jakarta Sans / Inter
    old_font_sans = '--font-sans: "Manrope", ui-sans-serif, system-ui, sans-serif;'
    new_font_sans = '--font-sans: "Plus Jakarta Sans", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;'
    if old_font_sans in css:
        css = css.replace(old_font_sans, new_font_sans)
        print("CSS: --font-sans updated to Plus Jakarta Sans!")
    else:
        print("WARN: old_font_sans not matched in CSS")

    # 2. Update .stats-item border-bottom on mobile to avoid cutoffs in 2x2 grid
    css = re.sub(
        r'\.stats-item\s*\{\s*border-bottom:\s*1px\s*solid\s*var\(--border\);\s*padding-bottom:\s*1\.25rem;\s*position:\s*relative\s*\}',
        '.stats-item { border-bottom: 0; padding-bottom: 0.5rem; position: relative }',
        css
    )
    print("CSS: .stats-item updated for clean 2x2 grid!")

    with open(css_path, 'w', encoding='utf-8') as f:
        f.write(css)

def update_homepage_stats():
    server_path = 'frontend/build/dist/server/assets/routes-D0dT-HMj.js'
    client_path = 'frontend/build/dist/client/assets/routes-CN_vWDNZ.js'

    # --- Server ---
    with open(server_path, 'r', encoding='utf-8') as f:
        s = f.read()

    # 1. Update stats values: 840 Cr -> 80 Cr, 11 min -> 60 mins
    s = s.replace('v: "₹840 Cr+"', 'v: "₹80 Cr+"')
    s = s.replace('v: "11 min"', 'v: "60 mins"')
    s = s.replace('v: "11 mins"', 'v: "60 mins"')

    # 2. Update container to grid-cols-2 on mobile
    old_grid = 'className: "relative mx-auto grid max-w-[1560px] gap-6 px-5 py-7 sm:grid-cols-[0.8fr_1fr_1fr] sm:gap-0 sm:px-8 sm:py-9 lg:grid-cols-[0.78fr_repeat(4,1fr)]"'
    new_grid = 'className: "relative mx-auto grid max-w-[1560px] grid-cols-2 gap-x-4 gap-y-6 px-5 py-7 sm:grid-cols-[0.8fr_1fr_1fr] sm:gap-0 sm:px-8 sm:py-9 lg:grid-cols-[0.78fr_repeat(4,1fr)]"'
    s = s.replace(old_grid, new_grid)

    # 3. Update stats-intro to span 2 columns on mobile
    old_intro = 'className: "stats-intro sm:col-span-3 lg:col-span-1"'
    new_intro = 'className: "stats-intro col-span-2 sm:col-span-3 lg:col-span-1 pb-3 sm:pb-0"'
    s = s.replace(old_intro, new_intro)

    with open(server_path, 'w', encoding='utf-8') as f:
        f.write(s)
    print("Server homepage stats updated!")

    # --- Client ---
    with open(client_path, 'r', encoding='utf-8') as f:
        c = f.read()

    c = c.replace('v:`₹840 Cr+`', 'v:`₹80 Cr+`')
    c = c.replace('v:`11 min`', 'v:`60 mins`')
    c = c.replace('v:`11 mins`', 'v:`60 mins`')

    old_c_grid = 'className:`relative mx-auto grid max-w-[1560px] gap-6 px-5 py-7 sm:grid-cols-[0.8fr_1fr_1fr] sm:gap-0 sm:px-8 sm:py-9 lg:grid-cols-[0.78fr_repeat(4,1fr)]`'
    new_c_grid = 'className:`relative mx-auto grid max-w-[1560px] grid-cols-2 gap-x-4 gap-y-6 px-5 py-7 sm:grid-cols-[0.8fr_1fr_1fr] sm:gap-0 sm:px-8 sm:py-9 lg:grid-cols-[0.78fr_repeat(4,1fr)]`'
    c = c.replace(old_c_grid, new_c_grid)

    old_c_intro = 'className:`stats-intro sm:col-span-3 lg:col-span-1`'
    new_c_intro = 'className:`stats-intro col-span-2 sm:col-span-3 lg:col-span-1 pb-3 sm:pb-0`'
    c = c.replace(old_c_intro, new_c_intro)

    with open(client_path, 'w', encoding='utf-8') as f:
        f.write(c)
    print("Client homepage stats updated!")

def update_about_page():
    server_path = 'frontend/build/dist/server/assets/about-hnkYSDe8.js'
    client_path = 'frontend/build/dist/client/assets/about-QR8E8MQO.js'

    # --- Server About ---
    with open(server_path, 'r', encoding='utf-8') as f:
        s = f.read()

    # 1. Update values
    s = s.replace('["₹840 Cr+", "Total Disbursed"]', '["₹80 Cr+", "Total Disbursed"]')
    s = s.replace('["10 Min", "Fast Digital Disbursal"]', '["60 Mins", "Fast Digital Disbursal"]')

    # 2. Typography upgrades in Our Mission
    s = s.replace(
        'className: "text-3xl sm:text-4xl font-extrabold text-ink tracking-tight"',
        'className: "font-display text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight"'
    )
    s = s.replace(
        'className: "inline-block text-xs font-bold uppercase tracking-widest text-primary"',
        'className: "font-display inline-block text-xs font-black uppercase tracking-widest text-[#0d9488]"'
    )
    s = s.replace(
        'className: "space-y-6 text-base sm:text-lg text-slate-600 leading-relaxed"',
        'className: "space-y-6 text-base sm:text-lg text-slate-600 leading-relaxed font-sans"'
    )
    s = s.replace(
        'className: "space-y-3 pt-2 text-sm font-semibold text-ink"',
        'className: "space-y-3 pt-2 text-sm font-medium text-slate-800 font-sans"'
    )
    s = s.replace(
        'className: "mt-4 text-lg font-bold text-ink"',
        'className: "font-display mt-4 text-lg font-bold text-slate-900"'
    )
    s = s.replace(
        'className: "mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed"',
        'className: "font-sans mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed"'
    )

    with open(server_path, 'w', encoding='utf-8') as f:
        f.write(s)
    print("Server About page updated!")

    # --- Client About ---
    with open(client_path, 'r', encoding='utf-8') as f:
        c = f.read()

    c = c.replace('["₹840 Cr+", "Total Disbursed"]', '["₹80 Cr+", "Total Disbursed"]')
    c = c.replace('[`₹840 Cr+`,`Total Disbursed`]', '[`₹80 Cr+`,`Total Disbursed`]')
    c = c.replace('["10 Min", "Fast Digital Disbursal"]', '["60 Mins", "Fast Digital Disbursal"]')
    c = c.replace('[`10 Min`,`Fast Digital Disbursal`]', '[`60 Mins`,`Fast Digital Disbursal`]')

    c = c.replace(
        'className: "text-3xl sm:text-4xl font-extrabold text-ink tracking-tight"',
        'className: "font-display text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight"'
    )
    c = c.replace(
        'className:`text-3xl sm:text-4xl font-extrabold text-ink tracking-tight`',
        'className:`font-display text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight`'
    )
    c = c.replace(
        'className: "inline-block text-xs font-bold uppercase tracking-widest text-primary"',
        'className: "font-display inline-block text-xs font-black uppercase tracking-widest text-[#0d9488]"'
    )
    c = c.replace(
        'className:`inline-block text-xs font-bold uppercase tracking-widest text-primary`',
        'className:`font-display text-xs font-black uppercase tracking-widest text-[#0d9488]`'
    )
    c = c.replace(
        'className: "space-y-6 text-base sm:text-lg text-slate-600 leading-relaxed"',
        'className: "space-y-6 text-base sm:text-lg text-slate-600 leading-relaxed font-sans"'
    )
    c = c.replace(
        'className:`space-y-6 text-base sm:text-lg text-slate-600 leading-relaxed`',
        'className:`space-y-6 text-base sm:text-lg text-slate-600 leading-relaxed font-sans`'
    )
    c = c.replace(
        'className: "space-y-3 pt-2 text-sm font-semibold text-ink"',
        'className: "space-y-3 pt-2 text-sm font-medium text-slate-800 font-sans"'
    )
    c = c.replace(
        'className:`space-y-3 pt-2 text-sm font-semibold text-ink`',
        'className:`space-y-3 pt-2 text-sm font-medium text-slate-800 font-sans`'
    )
    c = c.replace(
        'className: "mt-4 text-lg font-bold text-ink"',
        'className: "font-display mt-4 text-lg font-bold text-slate-900"'
    )
    c = c.replace(
        'className:`mt-4 text-lg font-bold text-ink`',
        'className:`font-display mt-4 text-lg font-bold text-slate-900`'
    )
    c = c.replace(
        'className: "mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed"',
        'className: "font-sans mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed"'
    )
    c = c.replace(
        'className:`mt-2 text-xs sm:text-sm text-muted-foreground leading-relaxed`',
        'className:`font-sans mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed`'
    )

    with open(client_path, 'w', encoding='utf-8') as f:
        f.write(c)
    print("Client About page updated!")

if __name__ == '__main__':
    update_css()
    update_homepage_stats()
    update_about_page()
