import os, glob, re

def update_grievance_email():
    print("Starting Grievance email update to grievance@friendlysalary.com...")
    
    # 1. Update contact-CND32klH.js and contact-D3uZWe28.js
    contact_files = [
        'frontend/build/dist/server/assets/contact-CND32klH.js',
        'frontend/build/dist/client/assets/contact-D3uZWe28.js'
    ]
    for cf in contact_files:
        if os.path.exists(cf):
            with open(cf, 'r', encoding='utf-8') as f:
                c = f.read()
            c_orig = c
            
            # Grievance card email line
            old_card_email = '''												jsxs("p", {
													className: "font-semibold text-ink",
													children: [
														"✉️ Email: ",
														jsx("a", {
															href: "mailto:support@friendlysalary.com",
															className: "text-primary hover:underline",
															children: "support@friendlysalary.com"
														})
													]
												})'''
            new_card_email = '''												jsxs("p", {
													className: "font-semibold text-ink",
													children: [
														"✉️ Email: ",
														jsx("a", {
															href: "mailto:grievance@friendlysalary.com",
															className: "text-primary hover:underline",
															children: "grievance@friendlysalary.com"
														})
													]
												})'''
            c = c.replace(old_card_email, new_card_email)
            
            # Grievance button link
            old_card_btn = 'href: "mailto:support@friendlysalary.com",\n\t\t\t\t\t\t\t\t\t\tclassName: "mt-7 btn-contact-grievance"'
            new_card_btn = 'href: "mailto:grievance@friendlysalary.com",\n\t\t\t\t\t\t\t\t\t\tclassName: "mt-7 btn-contact-grievance"'
            c = c.replace(old_card_btn, new_card_btn)
            
            # Level 2 escalation email line
            old_esc_email = 'children: ["✉️ Email: ", jsx("a", { href: "mailto:support@friendlysalary.com", className: "text-primary hover:underline", children: "support@friendlysalary.com" })]'
            new_esc_email = 'children: ["✉️ Email: ", jsx("a", { href: "mailto:grievance@friendlysalary.com", className: "text-primary hover:underline", children: "grievance@friendlysalary.com" })]'
            c = c.replace(old_esc_email, new_esc_email)
            
            if c != c_orig:
                with open(cf, 'w', encoding='utf-8') as f:
                    f.write(c)
                print(f"Updated {os.path.basename(cf)}")
            else:
                print(f"WARNING: No changes in {os.path.basename(cf)}")

    # 2. Update contact.html
    contact_html = 'frontend/build/dist/client/contact.html'
    if os.path.exists(contact_html):
        with open(contact_html, 'r', encoding='utf-8') as f:
            c = f.read()
        c_orig = c
        
        # Grievance card email
        c = c.replace('✉️ Email: <a href="mailto:support@friendlysalary.com" class="text-primary hover:underline">support@friendlysalary.com</a>',
                      '✉️ Email: <a href="mailto:grievance@friendlysalary.com" class="text-primary hover:underline">grievance@friendlysalary.com</a>')
                      
        # Grievance button
        c = c.replace('<a href="mailto:support@friendlysalary.com" class="mt-7 btn-contact-grievance"',
                      '<a href="mailto:grievance@friendlysalary.com" class="mt-7 btn-contact-grievance"')
                      
        if c != c_orig:
            with open(contact_html, 'w', encoding='utf-8') as f:
                f.write(c)
            print("Updated contact.html Grievance card and button")
        else:
            print("WARNING: contact.html not modified")

    # 3. Update footer in site-chrome server & client
    sc_server = 'frontend/build/dist/server/assets/site-chrome-DiMhfDiY.js'
    if os.path.exists(sc_server):
        with open(sc_server, 'r', encoding='utf-8') as f:
            c = f.read()
        old_sc_srv = '''								/* @__PURE__ */ jsx("p", {
									className: "font-bold text-background",
									children: "Grievance Officer"
								}),
								/* @__PURE__ */ jsx("a", {
									href: "mailto:support@friendlysalary.com",
									className: "block text-background/75 hover:text-primary",
									children: "Mail: support@friendlysalary.com (Tel: +91 81785 51318)"
								})'''
        new_sc_srv = '''								/* @__PURE__ */ jsx("p", {
									className: "font-bold text-background",
									children: "Grievance Officer"
								}),
								/* @__PURE__ */ jsx("a", {
									href: "mailto:grievance@friendlysalary.com",
									className: "block text-background/75 hover:text-primary",
									children: "Mail: grievance@friendlysalary.com (Tel: +91 81785 51318)"
								})'''
        if old_sc_srv in c:
            c = c.replace(old_sc_srv, new_sc_srv)
            with open(sc_server, 'w', encoding='utf-8') as f:
                f.write(c)
            print("Updated site-chrome-DiMhfDiY.js footer")
        else:
            print("WARNING: old_sc_srv not found in site-chrome server")

    sc_client = 'frontend/build/dist/client/assets/site-chrome-BOdvynTU.js'
    if os.path.exists(sc_client):
        with open(sc_client, 'r', encoding='utf-8') as f:
            c = f.read()
        old_sc_cli = 'className:`font-bold text-background`,children:`Grievance Officer`}),(0,j.jsx)(`a`,{href:`mailto:support@friendlysalary.com`,className:`block text-background/75 hover:text-primary`,children:`Mail: support@friendlysalary.com (Tel: +91 81785 51318)`'
        new_sc_cli = 'className:`font-bold text-background`,children:`Grievance Officer`}),(0,j.jsx)(`a`,{href:`mailto:grievance@friendlysalary.com`,className:`block text-background/75 hover:text-primary`,children:`Mail: grievance@friendlysalary.com (Tel: +91 81785 51318)`'
        if old_sc_cli in c:
            c = c.replace(old_sc_cli, new_sc_cli)
            with open(sc_client, 'w', encoding='utf-8') as f:
                f.write(c)
            print("Updated site-chrome-BOdvynTU.js footer")
        else:
            print("WARNING: old_sc_cli not found in site-chrome client")

    # 4. Update footer in all HTML pages
    html_files = glob.glob('frontend/build/dist/client/*.html')
    old_html_footer = '<p class="font-bold text-background">Grievance Officer</p><a href="mailto:support@friendlysalary.com" class="block text-background/75 hover:text-primary">Mail: support@friendlysalary.com (Tel: +91 81785 51318)</a>'
    new_html_footer = '<p class="font-bold text-background">Grievance Officer</p><a href="mailto:grievance@friendlysalary.com" class="block text-background/75 hover:text-primary">Mail: grievance@friendlysalary.com (Tel: +91 81785 51318)</a>'
    for hf in html_files:
        with open(hf, 'r', encoding='utf-8') as f:
            c = f.read()
        if old_html_footer in c:
            c = c.replace(old_html_footer, new_html_footer)
            with open(hf, 'w', encoding='utf-8') as f:
                f.write(c)
            print(f"Updated footer in {os.path.basename(hf)}")

    # 5. Policy files
    policy_replacements = [
        # Disclaimer
        ('"Grievance Officer | support@friendlysalary.com | +91 81785 51318"',
         '"Grievance Officer | grievance@friendlysalary.com | +91 81785 51318"'),
        ('Grievance Officer | support@friendlysalary.com | +91 81785 51318',
         'Grievance Officer | grievance@friendlysalary.com | +91 81785 51318'),

        # Fair practice code
        ('["Grievance Officer", "Email: support@friendlysalary.com"',
         '["Grievance Officer", "Email: grievance@friendlysalary.com"'),
        ('escalate directly to our Grievance Officer:</span></li><li class="flex gap-3"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"></span>Grievance Officer</li><li class="flex gap-3"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"></span>Email: support@friendlysalary.com',
         'escalate directly to our Grievance Officer:</span></li><li class="flex gap-3"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"></span>Grievance Officer</li><li class="flex gap-3"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"></span>Email: grievance@friendlysalary.com'),

        # FAQ
        ('Grievance Redressal Officer (+91 81785 51318, support@friendlysalary.com)',
         'Grievance Redressal Officer (+91 81785 51318, grievance@friendlysalary.com)'),

        # Grievance Redressal Page
        ('"Contact Email: support@friendlysalary.com"', '"Contact Email: grievance@friendlysalary.com"'),
        ('Contact Email: support@friendlysalary.com', 'Contact Email: grievance@friendlysalary.com'),
        ('"Grievance Desk: support@friendlysalary.com | +91 81785 51318"',
         '"Grievance Desk: grievance@friendlysalary.com | +91 81785 51318"'),
        ('Grievance Desk: support@friendlysalary.com | +91 81785 51318',
         'Grievance Desk: grievance@friendlysalary.com | +91 81785 51318'),

        # Privacy
        ('"Grievance Email: support@friendlysalary.com"', '"Grievance Email: grievance@friendlysalary.com"'),
        ('Grievance Email: support@friendlysalary.com', 'Grievance Email: grievance@friendlysalary.com'),

        # Refund Policy
        ('"Grievance Officer | support@friendlysalary.com | +91 81785 51318"',
         '"Grievance Officer | grievance@friendlysalary.com | +91 81785 51318"'),

        # Responsible Lending
        ('["Grievance Officer", "Email: support@friendlysalary.com"',
         '["Grievance Officer", "Email: grievance@friendlysalary.com"'),
        ('report it immediately to our Grievance Officer:</span></li><li class="flex gap-3"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"></span>Grievance Officer</li><li class="flex gap-3"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"></span>Email: support@friendlysalary.com',
         'report it immediately to our Grievance Officer:</span></li><li class="flex gap-3"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"></span>Grievance Officer</li><li class="flex gap-3"><span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"></span>Email: grievance@friendlysalary.com'),

        # Terms
        ('"Grievance Officer | support@friendlysalary.com | +91 81785 51318"',
         '"Grievance Officer | grievance@friendlysalary.com | +91 81785 51318"'),

        # Rates & Terms
        ('Grievance Redressal Officer (Email: support@friendlysalary.com, Phone: +91 81785 51318)',
         'Grievance Redressal Officer (Email: grievance@friendlysalary.com, Phone: +91 81785 51318)')
    ]

    policy_files = [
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
        'frontend/build/dist/client/rates-terms.html'
    ]

    for pf in policy_files:
        if os.path.exists(pf):
            with open(pf, 'r', encoding='utf-8') as f:
                c = f.read()
            c_orig = c
            for old_s, new_s in policy_replacements:
                c = c.replace(old_s, new_s)
            if c != c_orig:
                with open(pf, 'w', encoding='utf-8') as f:
                    f.write(c)
                print(f"Updated policy file: {os.path.basename(pf)}")

    # 6. Generator scripts
    gen_scripts = [
        'frontend/generate_contact_page.py',
        'frontend/generate_rates_terms.py',
        'frontend/update_contact_and_grievance.py',
        'frontend/update_privacy_files.py'
    ]
    for gs in gen_scripts:
        if os.path.exists(gs):
            with open(gs, 'r', encoding='utf-8') as f:
                c = f.read()
            c = c.replace('Contact Grievance Officer at support@friendlysalary.com',
                          'Contact Grievance Officer at grievance@friendlysalary.com')
            c = c.replace('Grievance Officer: support@friendlysalary.com',
                          'Grievance Officer: grievance@friendlysalary.com')
            with open(gs, 'w', encoding='utf-8') as f:
                f.write(c)
            print(f"Updated generator script: {os.path.basename(gs)}")

    print("Completed Grievance email update.")

if __name__ == '__main__':
    update_grievance_email()
