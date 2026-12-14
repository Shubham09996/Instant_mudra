import os, re, glob

def remove_names():
    print("Starting name removal...")
    
    # 1. Update site-chrome server
    sc_server = 'frontend/build/dist/server/assets/site-chrome-DiMhfDiY.js'
    if os.path.exists(sc_server):
        with open(sc_server, 'r', encoding='utf-8') as f:
            content = f.read()
        
        target_nodal = '''								/* @__PURE__ */ jsx("p", {
									className: "mt-1 text-background/75",
									children: "Name: Himanshu Negi"
								}),\n'''
        if target_nodal in content:
            content = content.replace(target_nodal, '')
            print("Removed Nodal name from site-chrome server")
        else:
            print("WARNING: target_nodal not found in site-chrome server")
            
        target_grievance = '''								/* @__PURE__ */ jsx("p", {
									className: "mt-1 text-background/75",
									children: "Name: HIMANSHU NEGI"
								}),\n'''
        if target_grievance in content:
            content = content.replace(target_grievance, '')
            print("Removed Grievance name from site-chrome server")
        else:
            print("WARNING: target_grievance not found in site-chrome server")
            
        with open(sc_server, 'w', encoding='utf-8') as f:
            f.write(content)

    # 2. Update site-chrome client
    sc_client = 'frontend/build/dist/client/assets/site-chrome-BOdvynTU.js'
    if os.path.exists(sc_client):
        with open(sc_client, 'r', encoding='utf-8') as f:
            content = f.read()
            
        t1 = '(0,j.jsx)(`p`,{className:`mt-1 text-background/75`,children:`Name: Himanshu Negi`}),'
        t2 = '(0,j.jsx)(`p`,{className:`mt-1 text-background/75`,children:`Name: HIMANSHU NEGI`}),'
        
        if t1 in content:
            content = content.replace(t1, '')
            print("Removed Nodal name from site-chrome client")
        else:
            print("WARNING: t1 not found in site-chrome client")
            
        if t2 in content:
            content = content.replace(t2, '')
            print("Removed Grievance name from site-chrome client")
        else:
            print("WARNING: t2 not found in site-chrome client")
            
        with open(sc_client, 'w', encoding='utf-8') as f:
            f.write(content)

    # 3. Update all client HTML files for footer names
    html_files = glob.glob('frontend/build/dist/client/*.html')
    for hf in html_files:
        with open(hf, 'r', encoding='utf-8') as f:
            c = f.read()
        c_orig = c
        c = c.replace('<p class="mt-1 text-background/75">Name: Himanshu Negi</p>', '')
        c = c.replace('<p class="mt-1 text-background/75">Name: HIMANSHU NEGI</p>', '')
        if c != c_orig:
            with open(hf, 'w', encoding='utf-8') as f:
                f.write(c)
            print(f"Removed footer names from {os.path.basename(hf)}")

    # 4. Update contact.html specific sections
    contact_html = 'frontend/build/dist/client/contact.html'
    if os.path.exists(contact_html):
        with open(contact_html, 'r', encoding='utf-8') as f:
            c = f.read()
        
        c = c.replace('<p class="mt-1.5 text-xs text-muted-foreground">Himanshu Negi (Nodal Support)</p>',
                      '<p class="mt-1.5 text-xs text-muted-foreground">Nodal Support</p>')
        c = c.replace('<p class="font-semibold text-ink">Name: <strong class="text-slate-900">Himanshu Negi</strong></p>', '')
        c = c.replace('<p class="font-bold text-teal-950">Officer: <span class="text-primary">HIMANSHU NEGI</span></p>', '')
        c = c.replace('<p class="font-bold text-teal-900">Officer: HIMANSHU NEGI</p>', '')
        
        with open(contact_html, 'w', encoding='utf-8') as f:
            f.write(c)
        print("Updated contact.html cards and escalation sections")

    # 5. Update contact JS files (server and client)
    contact_files = [
        'frontend/build/dist/server/assets/contact-CND32klH.js',
        'frontend/build/dist/client/assets/contact-D3uZWe28.js'
    ]
    for cf in contact_files:
        if os.path.exists(cf):
            with open(cf, 'r', encoding='utf-8') as f:
                c = f.read()
            
            # Subtitle
            c = c.replace('children: "Himanshu Negi (Nodal Support)"', 'children: "Nodal Support"')
            
            # Name: Himanshu Negi block
            p_nodal = '''												jsxs("p", {
													className: "font-semibold text-ink",
													children: [
														"Name: ",
														jsx("strong", { className: "text-slate-900", children: "Himanshu Negi" })
													]
												}),\n'''
            if p_nodal in c:
                c = c.replace(p_nodal, '')
                print(f"Removed Nodal name block from {os.path.basename(cf)}")
            else:
                print(f"WARNING: p_nodal not found in {os.path.basename(cf)}")
                
            # Officer: HIMANSHU NEGI card block
            p_grievance_card = '''												jsxs("p", {
													className: "font-bold text-teal-950",
													children: ["Officer: ", jsx("span", { className: "text-primary", children: "HIMANSHU NEGI" })]
												}),\n'''
            if p_grievance_card in c:
                c = c.replace(p_grievance_card, '')
                print(f"Removed Grievance card officer block from {os.path.basename(cf)}")
            else:
                print(f"WARNING: p_grievance_card not found in {os.path.basename(cf)}")
                
            # Officer: HIMANSHU NEGI escalation block
            p_grievance_esc = '''												jsx("p", {
													className: "font-bold text-teal-900",
													children: "Officer: HIMANSHU NEGI"
												}),\n'''
            if p_grievance_esc in c:
                c = c.replace(p_grievance_esc, '')
                print(f"Removed Grievance escalation officer block from {os.path.basename(cf)}")
            else:
                print(f"WARNING: p_grievance_esc not found in {os.path.basename(cf)}")
                
            with open(cf, 'w', encoding='utf-8') as f:
                f.write(c)

    # 6. Policy JS & HTML files
    replacements = [
        # Disclaimer
        ('"Grievance Officer: HIMANSHU NEGI | support@friendlysalary.com | +91 81785 51318"',
         '"Grievance Officer | support@friendlysalary.com | +91 81785 51318"'),
        ('Grievance Officer: HIMANSHU NEGI | support@friendlysalary.com | +91 81785 51318',
         'Grievance Officer | support@friendlysalary.com | +91 81785 51318'),
        
        # Fair practice code / responsible lending
        ('"Grievance Officer: HIMANSHU NEGI"', '"Grievance Officer"'),
        ('Grievance Officer: HIMANSHU NEGI', 'Grievance Officer'),
        
        # FAQ
        ('Grievance Redressal Officer: HIMANSHU NEGI (+91 81785 51318, support@friendlysalary.com)',
         'Grievance Redressal Officer (+91 81785 51318, support@friendlysalary.com)'),
         
        # Grievance Redressal page
        ('"Officer Name: HIMANSHU NEGI", ', ''),
        ('<li class="flex gap-3"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"></span>Officer Name: HIMANSHU NEGI</li>', ''),
        
        # Privacy
        ('Designation: Grievance Redressal Officer: HIMANSHU NEGI', 'Designation: Grievance Redressal Officer'),
        ('Officer: HIMANSHU NEGI', 'Officer: Grievance Redressal Desk'),
        
        # Rates & terms
        ('Grievance Redressal Officer: HIMANSHU NEGI (Email: support@friendlysalary.com, Phone: +91 81785 51318)',
         'Grievance Redressal Officer (Email: support@friendlysalary.com, Phone: +91 81785 51318)'),
    ]

    target_paths = [
        'frontend/build/dist/client/assets/disclaimer-DtAXxpEw.js',
        'frontend/build/dist/server/assets/disclaimer-Lqlcxh2R.js',
        'frontend/build/dist/client/disclaimer.html',
        'frontend/build/dist/client/assets/fair-practice-code-B5svq1Ls.js',
        'frontend/build/dist/server/assets/fair-practice-code-MaVZnlJQ.js',
        'frontend/build/dist/client/fair-practice-code.html',
        'frontend/build/dist/client/assets/faq-CbpZVBON.js',
        'frontend/build/dist/server/assets/faq-BFLE8vHS.js',
        'frontend/build/dist/client/faq.html',
        'frontend/build/dist/client/assets/grievance-redressal-Dh2rkWxY.js',
        'frontend/build/dist/server/assets/grievance-redressal-WyP8X8N8.js',
        'frontend/build/dist/client/grievance-redressal.html',
        'frontend/build/dist/client/assets/privacy-D06I4P3s.js',
        'frontend/build/dist/server/assets/privacy-BZyy2qHA.js',
        'frontend/build/dist/client/privacy.html',
        'frontend/build/dist/client/assets/refund-policy-CFmg6Z62.js',
        'frontend/build/dist/server/assets/refund-policy-BAJSM03T.js',
        'frontend/build/dist/client/refund-policy.html',
        'frontend/build/dist/client/assets/responsible-lending-BJ5rwiza.js',
        'frontend/build/dist/server/assets/responsible-lending-Dsd7kBKt.js',
        'frontend/build/dist/client/responsible-lending.html',
        'frontend/build/dist/client/assets/terms-CrPKTYmd.js',
        'frontend/build/dist/server/assets/terms-inb3_o-X.js',
        'frontend/build/dist/client/terms.html',
        'frontend/build/dist/client/rates-terms.html',
    ]

    for p in target_paths:
        if os.path.exists(p):
            with open(p, 'r', encoding='utf-8') as f:
                c = f.read()
            c_orig = c
            for old_s, new_s in replacements:
                c = c.replace(old_s, new_s)
            if c != c_orig:
                with open(p, 'w', encoding='utf-8') as f:
                    f.write(c)
                print(f"Updated policy file: {os.path.basename(p)}")

    # 7. Also update frontend generator scripts
    gen_scripts = [
        'frontend/generate_contact_page.py',
        'frontend/generate_rates_terms.py',
        'frontend/update_contact_and_grievance.py',
        'frontend/update_privacy_files.py',
    ]
    for gs in gen_scripts:
        if os.path.exists(gs):
            with open(gs, 'r', encoding='utf-8') as f:
                c = f.read()
            c = c.replace('Himanshu Negi', '')
            c = c.replace('HIMANSHU NEGI', '')
            with open(gs, 'w', encoding='utf-8') as f:
                f.write(c)
            print(f"Cleaned generator script: {os.path.basename(gs)}")

    print("Finished name removal.")

if __name__ == '__main__':
    remove_names()
