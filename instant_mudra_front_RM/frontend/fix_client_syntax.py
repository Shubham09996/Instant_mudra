import subprocess, os

client_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\routes-CN_vWDNZ.js"
temp_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\temp_check.js"
if os.path.exists(temp_path):
    os.remove(temp_path)

with open(client_path, 'r', encoding='utf-8') as f:
    c = f.read()

idx_start = c.find('(0,y.jsx)(b,{delay:120,children:')
idx_end = c.find('(0,y.jsx)(`section`,{className:`stats-band')

print("idx_start:", idx_start)
print("idx_end:", idx_end)

# Let's inspect what is currently between idx_start and idx_end:
between = c[idx_start:idx_end]
print("Current ending of between:", repr(between[-40:]))

# The correct block:
clean_showcase = '''(0,y.jsx)(b,{delay:120,children:(0,y.jsxs)(`div`,{className:`relative mx-auto flex flex-col items-center justify-center max-w-[34rem] p-2`,children:[(0,y.jsxs)(`div`,{className:`relative w-full rounded-3xl border border-teal-200/60 bg-white/80 backdrop-blur-xl p-5 shadow-[0_20px_60px_-15px_rgba(13,148,136,0.18)] transition-all hover:shadow-[0_25px_70px_-12px_rgba(13,148,136,0.25)]`,children:[(0,y.jsxs)(`div`,{className:`flex items-center justify-between pb-3 border-b border-slate-100`,children:[(0,y.jsxs)(`div`,{className:`flex items-center gap-2`,children:[(0,y.jsx)(`img`,{src:`/favicon.png`,className:`h-6 w-6 rounded-md object-contain`,alt:`Friendly Salary`}),(0,y.jsx)(`span`,{className:`font-display text-sm font-bold text-slate-900`,children:`Friendly Salary`})]}),(0,y.jsxs)(`span`,{className:`inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-200/70`,children:[(0,y.jsx)(`span`,{className:`h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse`}),`Pre-Approved`]})]}),(0,y.jsx)(`div`,{className:`my-4 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 to-teal-950 p-2 shadow-inner`,children:(0,y.jsx)(`img`,{src:`/assets/salary-advance-card.webp`,width:1200,height:896,alt:`Friendly Salary Card`,className:`w-full h-auto object-cover rounded-xl transition-transform duration-500 hover:scale-[1.03]`})}),(0,y.jsxs)(`div`,{className:`grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center border border-slate-100`,children:[(0,y.jsxs)(`div`,{children:[(0,y.jsx)(`p`,{className:`text-[11px] font-medium text-slate-500`,children:`Loan Advance`}),(0,y.jsx)(`p`,{className:`font-bold text-slate-900 text-sm mt-0.5`,children:`₹50,000`})]}),(0,y.jsxs)(`div`,{className:`border-x border-slate-200/80 px-1`,children:[(0,y.jsx)(`p`,{className:`text-[11px] font-medium text-slate-500`,children:`Tenor`}),(0,y.jsx)(`p`,{className:`font-bold text-emerald-600 text-sm mt-0.5`,children:`30 Days`})]}),(0,y.jsxs)(`div`,{children:[(0,y.jsx)(`p`,{className:`text-[11px] font-medium text-slate-500`,children:`Due on Payday`}),(0,y.jsx)(`p`,{className:`font-bold text-[#0d9488] text-sm mt-0.5`,children:`₹65,000`})]})]}),(0,y.jsxs)(`div`,{className:`mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600`,children:[(0,y.jsx)(`span`,{className:`font-semibold text-emerald-700`,children:`⚡ 10-Min Direct Bank Disbursal`}),(0,y.jsx)(`span`,{className:`text-slate-400 font-medium`,children:`★ 4.9/5 (50k+ reviews)`})]})]})]})})]})}),'''

c_fixed = c[:idx_start] + clean_showcase + c[idx_end:]

with open(client_path, 'w', encoding='utf-8') as f:
    f.write(c_fixed)

res = subprocess.run(['node', '--check', client_path], capture_output=True, text=True)
if res.returncode == 0:
    print("ALL SYNTAX CHECKS PASSED FOR CLIENT ROUTES!")
else:
    print("Syntax error:", res.stderr[:400])

