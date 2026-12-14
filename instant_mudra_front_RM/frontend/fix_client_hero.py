import subprocess

client_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\routes-CN_vWDNZ.js"

# Let's clean up test file
import os
test_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\routes-CN_vWDNZ_test.js"
if os.path.exists(test_path):
    os.remove(test_path)

with open(client_path, 'r', encoding='utf-8') as f:
    c = f.read()

# Let's fix the hero image block in client
target = '''(0,y.jsx)(b,{delay:120,children:(0,y.jsxs)(`div`,{className:`hero-image-wrap relative mx-auto h-[24rem] w-full max-w-[34rem] min-[700px]:h-[28rem] lg:h-[33rem]`,children:[(0,y.jsx)(`img`,{src:p,width:832,height:800,alt:`Friendly Salary Professional`,className:`absolute bottom-[-1rem] right-[-1rem] h-[25rem] w-auto max-w-none object-contain rounded-3xl drop-shadow-2xl min-[700px]:h-[28rem] lg:bottom-[-3rem] lg:h-[34rem] xl:h-[38rem]`}),(0,y.jsxs)(`div`,{className:`absolute bottom-4 left-0 sm:-left-6 z-20 rounded-2xl bg-gradient-to-br from-[#042f2e]/95 via-[#064e3b]/95 to-[#022c22]/95 backdrop-blur-xl p-4 sm:p-5 text-white shadow-[0_20px_50px_rgba(4,47,46,0.6)] border border-teal-500/30 w-64 sm:w-72 transition-transform hover:scale-105 duration-300`,children:[(0,y.jsxs)(`div`,{className:`flex items-center justify-between pb-2 border-b border-teal-700/40`,children:[(0,y.jsxs)(`div`,{className:`flex items-center gap-1.5`,children:[(0,y.jsx)(`img`,{src:`/favicon.png`,className:`h-5 w-5 rounded object-contain bg-white/10 p-0.5`,alt:`Logo`}),(0,y.jsx)(`span`,{className:`text-[11px] font-bold tracking-wider text-teal-100`,children:`Friendly Salary`})]}),(0,y.jsx)(`span`,{className:`text-[9px] font-extrabold tracking-widest uppercase text-teal-300 bg-teal-900/60 px-2 py-0.5 rounded-full border border-teal-400/30`,children:`SALARY ADVANCE`})]}),(0,y.jsx)(`p`,{className:`mt-2.5 text-[10px] font-semibold tracking-wider uppercase text-teal-300/80`,children:`DUE ON REPAYMENT DATE`}),(0,y.jsx)(`p`,{className:`text-2xl sm:text-3xl font-black tracking-tight text-white mt-0.5`,children:`₹65,000`}),(0,y.jsxs)(`div`,{className:`mt-2.5 pt-2 border-t border-teal-700/40 flex items-center justify-between text-[11px] text-teal-200/90 font-medium`,children:[(0,y.jsx)(`span`,{children:`₹50,000 Principal`}),(0,y.jsx)(`span`,{className:`text-emerald-400 font-bold`,children:`✓ 30 Days`})]})]})]})})'''

# Replace whatever is in the hero image slot right now
import re
idx1 = c.find('(0,y.jsx)(b,{delay:120,children:')
idx2 = c.find(',(0,y.jsx)(`section`,{className:`stats-band')

if idx1 != -1 and idx2 != -1:
    c = c[:idx1] + target + c[idx2:]
    print("Cleanly replaced hero image slot!")
else:
    print("Could not find delimiters", idx1, idx2)

with open(client_path, 'w', encoding='utf-8') as f:
    f.write(c)

res = subprocess.run(['node', '--check', client_path], capture_output=True, text=True)
if res.returncode == 0:
    print("Client routes syntax check PASSED!")
else:
    print("Client routes syntax error:")
    print(res.stderr[:400])

