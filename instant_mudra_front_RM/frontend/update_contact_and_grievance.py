import os
import re
import json

base_dir = r"d:\friendly_salary\friendly_salary_front_RM"

# 1. Update privacy files
print("--- Updating Privacy Files ---")
privacy_items = [
  ("About this policy", "This notice describes personal information that may be collected when you visit Friendly Salary, request assistance from us, or use a linked application service. This notice applies to Friendly Salary as a digital platform. Any bank or NBFC requested lending partner making you an offer may have its own privacy policy and lender terms. Please review those documents as well."),
  ("Information you provide", "Depending on the requested services, information you provide may include your name, mobile number, email address, identity numbers, photograph or selfie, address information, employment details, bank details, and any information submitted in support of identity, eligibility, bank verification and loan verification. When you contact us, we process the details and message you provide. Please submit only documents requested through our official, approved channels."),
  ("Information collected during website use", "During your visit we may collect device details, IP address, approximate location, operating system and device information, requested time stamps, and analytics data that help keep services secure, optimize technical performance, maintain platform security, and improve website usage. Google Tag Manager may load analytics or other tags where configured; the exact data collected depends on the tags actually enabled and your browser settings."),
  ("Why information is used", "Personal information may be used to respond to enquiries, review loan requests, verify identity or eligibility, communicate about an application, prevent misuse or fraud, operate the website and meet applicable legal or regulatory requirements. Any processing by a lending partner is subject to the partner's own privacy notices and applicable law."),
  ("Sharing with others", "Where necessary for a requested service and permitted by law, information may be shared with the relevant lending partner and with service providers supporting hosting, communications, identity checks or application processing. Information may also be disclosed where legally required. The privacy schedules and policies of participating lending partners and third-party processors must be confirmed in the final approved policy."),
  ("Security and retention", "We aim to limit access to personal information to authorised personnel and use reasonable administrative and technical safeguards. The internet cannot be completely risk-free. Information should be retained only as long as justified by operational needs, confirmed in terms and application/loan offer, and/or as required under applicable retention procedures and applicable law. Specific retention periods must be confirmed by the business and lending partner."),
  ("Your choices and requests", "You may contact us to ask about details retained, correct or update details, or withdraw consent where applicable, or exercise other information, subject to legal and regulatory retention requirements. If a lending partner controls particular records, your request may have to be directed to that partner. Requests will be handled according to applicable law."),
  ("Children", "Loan products are intended for eligible adults. Please do not submit an application on behalf of a child through this website."),
  ("External services and links", "Application, payment, or external service links may take you away from this website to a third-party partner platform. That partner's privacy policy applies to information collected on its own site."),
  ("Changes to this notice", "We may update this notice from time to time by posting the updated version here. The effective date will clarify which version is displayed here."),
  ("Grievance Redressal & Contact Officer", "In accordance with Information Technology Act, 2000 and the RBI Digital Lending Guidelines, the details of the Grievance Redressal Officer are as follows: Name:  | Email: support@friendlysalary.com | Phone: +91 81785 51318 | Address: Delhi NCR, India. For general customer support, privacy queries, and assistance, contact support@friendlysalary.com or call +91 76691 00120 (Monday to Sunday, 10:00 AM to 07:00 PM IST).")
]

server_sections_js = "[\n" + ",\n".join([f'  {{ title: {json.dumps(t)}, children: jsx("p", {{ children: {json.dumps(d)} }}) }}' for t, d in privacy_items]) + "\n]"
server_privacy_code = f'''let getApiUrl=(p)=>{{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${{base}}${{p.startsWith('/')?p:'/'+p}}`}};
import {{ n as LegalPage }} from "./legal-page-BH6xge3Z.js";
import {{ jsx }} from "react/jsx-runtime";
//#region src/routes/privacy.tsx?tsr-split=component
function Privacy() {{
	return jsx(LegalPage, {{
		eyebrow: "PRIVACY & DATA PROTECTION",
		title: "Privacy Policy",
		intro: "How personal information may be handled when you browse Friendly Salary, contact us or use a linked loan application service.",
		sections: {server_sections_js}
	}});
}}
//#endregion
export {{ Privacy as component }};
'''

client_sections_js = "[\n" + ",\n".join([f'  {{ title: {json.dumps(t)}, children: (0, r.jsx)("p", {{ children: {json.dumps(d)} }}) }}' for t, d in privacy_items]) + "\n]"
client_privacy_code = f'''let getApiUrl=(p)=>{{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${{base}}${{p.startsWith('/')?p:'/'+p}}`}};
import{{i as e}}from"./index-Dx0hAz04.js";import{{n as t}}from"./legal-page-ZYxyygIU.js";var r=e();function i(){{return(0,r.jsx)(t,{{eyebrow:`PRIVACY & DATA PROTECTION`,title:`Privacy Policy`,intro:`How personal information may be handled when you browse Friendly Salary, contact us or use a linked loan application service.`,sections:{client_sections_js}}})}}export{{i as component}};
'''

server_priv_path = os.path.join(base_dir, r"frontend\build\dist\server\assets\privacy-BZyy2qHA.js")
client_priv_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\privacy-D06I4P3s.js")
with open(server_priv_path, "w", encoding="utf-8") as f:
    f.write(server_privacy_code)
with open(client_priv_path, "w", encoding="utf-8") as f:
    f.write(client_privacy_code)
print("Updated Privacy Policy server and client bundles.")

# Also update update_privacy_files.py
update_script_path = os.path.join(base_dir, r"frontend\update_privacy_files.py")
with open(update_script_path, "w", encoding="utf-8") as f:
    f.write(f'''import json

server_privacy_path = r"{server_priv_path}"
client_privacy_path = r"{client_priv_path}"

privacy_items = {json.dumps(privacy_items, indent=2)}

server_sections_js = "[\n" + ",\n".join([f'  {{ title: {{json.dumps(t)}}, children: jsx("p", {{{{ children: {{json.dumps(d)}} }}}}) }}' for t, d in privacy_items]) + "\n]"

server_privacy_code = f\'\'\'{server_privacy_code}\'\'\'

with open(server_privacy_path, 'w', encoding='utf-8') as f:
    f.write(server_privacy_code)

client_sections_js = "[\n" + ",\n".join([f'  {{ title: {{json.dumps(t)}}, children: (0, r.jsx)("p", {{{{ children: {{json.dumps(d)}} }}}}) }}' for t, d in privacy_items]) + "\n]"

client_privacy_code = f\'\'\'{client_privacy_code}\'\'\'

with open(client_privacy_path, 'w', encoding='utf-8') as f:
    f.write(client_privacy_code)

print("Updated /privacy server and client files!")
''')

# 2. Update Grievance Redressal
print("--- Updating Grievance Redressal ---")
server_gr_path = os.path.join(base_dir, r"frontend\build\dist\server\assets\grievance-redressal-WyP8X8N8.js")
client_gr_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\grievance-redressal-Dh2rkWxY.js")

server_gr_code = '''let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as LegalPage, t as LegalList } from "./legal-page-BH6xge3Z.js";
import { jsx } from "react/jsx-runtime";
//#region src/routes/grievance-redressal.tsx?tsr-split=component
function GrievanceRedressal() {
	return /* @__PURE__ */ jsx(LegalPage, {
		eyebrow: "We are here to resolve",
		title: "Grievance Redressal",
		intro: "Friendly Salary aims to resolve complaints about applications, repayments, communication and digital lending support quickly and fairly.",
		sections: [
			{
				title: "Level 1: Customer support",
				children: /* @__PURE__ */ jsx("p", { children: "For general questions, loan inquiries, or service issues, please contact our support team at support@friendlysalary.com or call +91 76691 00120 (Monday to Sunday, 10:00 AM to 07:00 PM IST). Please include your full name, registered mobile number, and application reference number. We aim to acknowledge requests promptly and resolve routine issues within 24 to 48 business hours." })
			},
			{
				title: "Level 2: Grievance Redressal Officer",
				children: /* @__PURE__ */ jsx("p", { children: "If your issue remains unresolved or you are not satisfied with the resolution from Level 1, you may escalate the matter to our designated Grievance Redressal Officer:  | Email: support@friendlysalary.com | Phone: +91 81785 51318 | Address: Delhi NCR, India. Please include your earlier ticket ID and previous correspondence so your case can be reviewed and resolved without delay." })
			},
			{
				title: "Level 3: Lender and RBI Escalation",
				children: /* @__PURE__ */ jsx("p", { children: "Loan-sanction, repayment and lender-policy matters may also be escalated to Friendly Salary's RBI-registered NBFC lending partner through the contact details stated in your Loan Agreement and Key Fact Statement. If your complaint is not redressed within 30 days, you may approach the Reserve Bank of India (RBI) Complaint Management System at cms.rbi.org.in." })
			},
			{
				title: "Complaint information & Guidelines",
				children: /* @__PURE__ */ jsx(LegalList, { items: [
					"A unique complaint reference ticket will be provided for tracking your issue.",
					"Do not share OTPs, PINs, passwords, or bank login details in any email or communication.",
					"Customer Support Helpline: +91 76691 00120 | support@friendlysalary.com",
					"Grievance Officer:  | support@friendlysalary.com | +91 81785 51318",
					"Friendly Salary Operating Location: Delhi NCR, India."
				] })
			}
		]
	});
}
//#endregion
export { GrievanceRedressal as component };
'''

client_gr_code = '''let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${base}${p.startsWith('/')?p:'/'+p}`};
import{i as e}from"./index-Dx0hAz04.js";import{n as t,t as n}from"./legal-page-ZYxyygIU.js";var r=e();function i(){return(0,r.jsx)(t,{eyebrow:`We are here to resolve`,title:`Grievance Redressal`,intro:`Friendly Salary aims to resolve complaints about applications, repayments, communication and digital lending support quickly and fairly.`,sections:[{title:`Level 1: Customer support`,children:(0,r.jsx)(`p`,{children:`For general questions, loan inquiries, or service issues, please contact our support team at support@friendlysalary.com or call +91 76691 00120 (Monday to Sunday, 10:00 AM to 07:00 PM IST). Please include your full name, registered mobile number, and application reference number. We aim to acknowledge requests promptly and resolve routine issues within 24 to 48 business hours.`})},{title:`Level 2: Grievance Redressal Officer`,children:(0,r.jsx)(`p`,{children:`If your issue remains unresolved or you are not satisfied with the resolution from Level 1, you may escalate the matter to our designated Grievance Redressal Officer:  | Email: support@friendlysalary.com | Phone: +91 81785 51318 | Address: Delhi NCR, India. Please include your earlier ticket ID and previous correspondence so your case can be reviewed and resolved without delay.`})},{title:`Level 3: Lender and RBI Escalation`,children:(0,r.jsx)(`p`,{children:`Loan-sanction, repayment and lender-policy matters may also be escalated to Friendly Salary's RBI-registered NBFC lending partner through the contact details stated in your Loan Agreement and Key Fact Statement. If your complaint is not redressed within 30 days, you may approach the Reserve Bank of India (RBI) Complaint Management System at cms.rbi.org.in.`})},{title:`Complaint information & Guidelines`,children:(0,r.jsx)(n,{items:[`A unique complaint reference ticket will be provided for tracking your issue.`,`Do not share OTPs, PINs, passwords, or bank login details in any email or communication.`,`Customer Support Helpline: +91 76691 00120 | support@friendlysalary.com`,`Grievance Officer:  | support@friendlysalary.com | +91 81785 51318`,`Friendly Salary Operating Location: Delhi NCR, India.`]})}]})}export{i as component};
'''

with open(server_gr_path, "w", encoding="utf-8") as f:
    f.write(server_gr_code)
with open(client_gr_path, "w", encoding="utf-8") as f:
    f.write(client_gr_code)
print("Updated Grievance Redressal server and client bundles.")

# 3. Update Fair Practice Code
print("--- Updating Fair Practice Code ---")
server_fpc_path = os.path.join(base_dir, r"frontend\build\dist\server\assets\fair-practice-code-MaVZnlJQ.js")
client_fpc_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\fair-practice-code-B5svq1Ls.js")

with open(server_fpc_path, "r", encoding="utf-8") as f:
    s_fpc = f.read()
s_fpc = re.sub(r'contact Puneet at grievance@[^"\']+', r'contact , Grievance Officer, at support@friendlysalary.com or +91 81785 51318', s_fpc)
with open(server_fpc_path, "w", encoding="utf-8") as f:
    f.write(s_fpc)

with open(client_fpc_path, "r", encoding="utf-8") as f:
    c_fpc = f.read()
c_fpc = re.sub(r'contact Puneet at grievance@[^`\'"]+', r'contact , Grievance Officer, at support@friendlysalary.com or +91 81785 51318', c_fpc)
with open(client_fpc_path, "w", encoding="utf-8") as f:
    f.write(c_fpc)
print("Updated Fair Practice Code server and client bundles.")

# 4. Update Responsible Lending
print("--- Updating Responsible Lending ---")
server_rl_path = os.path.join(base_dir, r"frontend\build\dist\server\assets\responsible-lending-Dsd7kBKt.js")
client_rl_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\responsible-lending-BJ5rwiza.js")

with open(server_rl_path, "r", encoding="utf-8") as f:
    s_rl = f.read()
s_rl = s_rl.replace("support@friendlysalary.com or grievance@friendlysalary.com", "support@friendlysalary.com or support@friendlysalary.com (+91 81785 51318)")
with open(server_rl_path, "w", encoding="utf-8") as f:
    f.write(s_rl)

with open(client_rl_path, "r", encoding="utf-8") as f:
    c_rl = f.read()
c_rl = c_rl.replace("support@friendlysalary.com or grievance@friendlysalary.com", "support@friendlysalary.com or support@friendlysalary.com (+91 81785 51318)")
c_rl = c_rl.replace("support@Friendly Salary.com or grievance@Friendly Salary.com", "support@friendlysalary.com or support@friendlysalary.com (+91 81785 51318)")
with open(client_rl_path, "w", encoding="utf-8") as f:
    f.write(c_rl)
print("Updated Responsible Lending server and client bundles.")

# 5. Update Site-Chrome (Header & Footer)
print("--- Updating Site Chrome (Footer & Header) ---")
server_sc_path = os.path.join(base_dir, r"frontend\build\dist\server\assets\site-chrome-DiMhfDiY.js")
client_sc_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\site-chrome-BOdvynTU.js")

with open(server_sc_path, "r", encoding="utf-8") as f:
    s_sc = f.read()

# Replace Puneet in Grievance Officer
s_sc = s_sc.replace('"Name: Puneet"', '"Name: "')
s_sc = s_sc.replace('mailto:grievance@friendlysalary.com', 'mailto:support@friendlysalary.com')
s_sc = s_sc.replace('"Mail: grievance@friendlysalary.com"', '"Mail: support@friendlysalary.com (Tel: +91 81785 51318)"')
# Replace Nodal officer name
s_sc = s_sc.replace('"Name: Himnashu"', '"Name: "')
s_sc = s_sc.replace('mailto:nodal@friendlysalary.com', 'mailto:support@friendlysalary.com')
s_sc = s_sc.replace('"Mail: nodal@friendlysalary.com"', '"Mail: support@friendlysalary.com"')

with open(server_sc_path, "w", encoding="utf-8") as f:
    f.write(s_sc)

with open(client_sc_path, "r", encoding="utf-8") as f:
    c_sc = f.read()

c_sc = c_sc.replace('`Name: Puneet`', '`Name: `')
c_sc = c_sc.replace('`mailto:grievance@friendlysalary.com`', '`mailto:support@friendlysalary.com`')
c_sc = c_sc.replace('`mailto:grievance@Friendly Salary.com`', '`mailto:support@friendlysalary.com`')
c_sc = c_sc.replace('`Mail: grievance@friendlysalary.com`', '`Mail: support@friendlysalary.com (Tel: +91 81785 51318)`')
c_sc = c_sc.replace('`Mail: grievance@Friendly Salary.com`', '`Mail: support@friendlysalary.com (Tel: +91 81785 51318)`')

c_sc = c_sc.replace('`Name: Himnashu`', '`Name: `')
c_sc = c_sc.replace('`mailto:nodal@Friendly Salary.com`', '`mailto:support@friendlysalary.com`')
c_sc = c_sc.replace('`Mail: nodal@Friendly Salary.com`', '`Mail: support@friendlysalary.com`')

c_sc = c_sc.replace('`mailto:support@Friendly Salary.com`', '`mailto:support@friendlysalary.com`')
c_sc = c_sc.replace('`Mail: support@Friendly Salary.com`', '`Mail: support@friendlysalary.com`')

with open(client_sc_path, "w", encoding="utf-8") as f:
    f.write(c_sc)
print("Updated Site-Chrome bundles.")

# 6. Update Rates & Terms
print("--- Updating Rates & Terms ---")
server_rt_path = os.path.join(base_dir, r"frontend\build\dist\server\assets\rates-terms-2QQbbHVm.js")
client_rt_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\rates-terms-D6iY31aw.js")

contact_rates_terms_str = "For privacy and grievance questions, please contact our Grievance Redressal Officer:  (Email: support@friendlysalary.com, Phone: +91 81785 51318). For general customer assistance, contact: support@friendlysalary.com or call +91 76691 00120."

if os.path.exists(server_rt_path):
    with open(server_rt_path, "r", encoding="utf-8") as f:
        s_rt = f.read()
    s_rt = re.sub(r'desc:\s*"For privacy questions, please contact:[^"]+"', f'desc: "{contact_rates_terms_str}"', s_rt)
    with open(server_rt_path, "w", encoding="utf-8") as f:
        f.write(s_rt)

if os.path.exists(client_rt_path):
    with open(client_rt_path, "r", encoding="utf-8") as f:
        c_rt = f.read()
    c_rt = re.sub(r'desc:`For privacy questions, please contact:[^`]+`', f'desc:`{contact_rates_terms_str}`', c_rt)
    with open(client_rt_path, "w", encoding="utf-8") as f:
        f.write(c_rt)

generate_rt_path = os.path.join(base_dir, r"frontend\generate_rates_terms.py")
if os.path.exists(generate_rt_path):
    with open(generate_rt_path, "r", encoding="utf-8") as f:
        g_rt = f.read()
    g_rt = re.sub(r'desc:\s*"For privacy questions, please contact:[^"]+"', f'desc: "{contact_rates_terms_str}"', g_rt)
    with open(generate_rt_path, "w", encoding="utf-8") as f:
        f.write(g_rt)
print("Updated Rates & Terms bundles.")

# 7. Update User Portal, Repay, UserActiveLoanDashboard, and loan-dashboard
print("--- Updating Loan Dashboard and Receipts ---")
for file_rel in [
    r"frontend\build\dist\client\assets\user-portal.js",
    r"frontend\src\Repay.jsx",
    r"frontend\src\UserActiveLoanDashboard.jsx",
    r"frontend\src\loan-dashboard.jsx"
]:
    fpath = os.path.join(base_dir, file_rel)
    if os.path.exists(fpath):
        with open(fpath, "r", encoding="utf-8") as f:
            content = f.read()
        content = content.replace("support@Friendly Salary.site", "support@friendlysalary.com")
        content = content.replace("support@friendlysalary.site", "support@friendlysalary.com")
        content = content.replace("9217859989", "7669100120")
        with open(fpath, "w", encoding="utf-8") as f:
            f.write(content)
        print(f"Updated {file_rel}")

print("--- Base legal and contact files updated successfully! ---")

