fp = 'd:/friendly_salary/friendly_salary_front_RM/frontend/build/dist/client/assets/site-chrome-BOdvynTU.js'
with open(fp, 'r', encoding='utf-8') as f:
    c = f.read()

idx = c.find('ha=[')
idx_end = c.find('],ma_mob=', idx) + 1

print('Current broken chunk:', repr(c[idx:idx_end]))

clean_ha = 'ha=[{to:"/",label:"Home",icon:b},{to:"/about",label:"About Us",icon:ee},{to:"/calculator",label:"Calculator",icon:g},{to:"/rates-terms",label:"Rates & Terms",icon:y},{to:"/faq",label:"FAQ",icon:v},{to:"/repay",label:"Repay Loan",icon:v},{to:"/contact",label:"Contact",icon:S}]'
c = c[:idx] + clean_ha + c[idx_end:]

with open(fp, 'w', encoding='utf-8') as f:
    f.write(c)

print('Cleaned ha in site-chrome-BOdvynTU.js successfully!')

