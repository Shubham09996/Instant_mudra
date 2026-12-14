import os
import re

def update_routes():
    server_path = 'frontend/build/dist/server/assets/routes-D0dT-HMj.js'
    client_path = 'frontend/build/dist/client/assets/routes-CN_vWDNZ.js'
    
    # 1. Server routes
    with open(server_path, 'r', encoding='utf-8') as f:
        s = f.read()
    
    s_new = s.replace('className: "text-marigold",\n								children: "10 minutes"', 'className: "text-white font-extrabold",\n								children: "10 minutes"')
    if s_new == s:
        s_new = re.sub(r'className:\s*"text-marigold",\s*children:\s*"10 minutes"', 'className: "text-white font-extrabold",\n								children: "10 minutes"', s)
    with open(server_path, 'w', encoding='utf-8') as f:
        f.write(s_new)
    print("Server routes: 10 minutes updated to white!")

    # 2. Client routes
    with open(client_path, 'r', encoding='utf-8') as f:
        c = f.read()
    c_new = c.replace('className:`text-marigold`,children:`10 minutes`', 'className:`text-white font-extrabold`,children:`10 minutes`')
    with open(client_path, 'w', encoding='utf-8') as f:
        f.write(c_new)
    print("Client routes: 10 minutes updated to white!")

def update_footer():
    server_chrome = 'frontend/build/dist/server/assets/site-chrome-DiMhfDiY.js'
    client_chrome = 'frontend/build/dist/client/assets/site-chrome-BOdvynTU.js'
    user_portal = 'frontend/build/dist/client/assets/user-portal.js'
    
    nbfc_text = "© 2026 friendlysalary.com all rights reserved. NBFC Partner: Waqt Finance Pvt Ltd - RBI LICENCE NO.: B.10.00143"
    
    # --- Server site-chrome ---
    with open(server_chrome, 'r', encoding='utf-8') as f:
        sc = f.read()
    
    # Update copyright
    old_copy = '''/* @__PURE__ */ jsxs("p", {
								className: "mt-4 text-xs font-semibold text-background/85",
								children: [
									"© ",
									(/* @__PURE__ */ new Date()).getFullYear(),
									" Friendly Salary. All rights reserved."
								]
							}),'''
    
    new_copy = f'''/* @__PURE__ */ jsx("p", {{
								className: "mt-4 text-xs font-semibold text-background/90",
								children: "{nbfc_text}"
							}}),'''
    
    if old_copy in sc:
        sc = sc.replace(old_copy, new_copy)
        print("Server site-chrome copyright updated (exact match)!")
    else:
        sc = re.sub(
            r'/\* @__PURE__ \*/ jsxs\("p",\s*\{\s*className:\s*"mt-4 text-xs font-semibold text-background/85",\s*children:\s*\[\s*"© ",\s*\(/\\* @__PURE__ \*/ new Date\(\)\)\.getFullYear\(\),\s*" Friendly Salary\. All rights reserved\."\s*\]\s*\}\),',
            new_copy,
            sc
        )
        print("Server site-chrome copyright updated (regex)!")

    # Remove the duplicate RBI-registered NBFC partners line since it's now in the copyright line
    sc = sc.replace('"RBI-registered NBFC partners",\n									/* @__PURE__ */ jsx("br", {}),\n									"Short term personal loans', '"Short term personal loans')
    
    # Update footer links mapping with bullet points
    # In server: link.external ? /* @__PURE__ */ jsx("a", ... children: link.label ) : /* @__PURE__ */ jsx(Link, ... children: link.label)
    old_links_map = '''].map((link) => link.external ? /* @__PURE__ */ jsx("a", {
							href: link.to,
							className: "focus-ring rounded text-sm text-background/85 transition-colors hover:text-primary",
							children: link.label
						}, link.label) : /* @__PURE__ */ jsx(Link, {
							to: link.to,
							className: "focus-ring rounded text-sm text-background/85 transition-colors hover:text-primary",
							children: link.label
						}, link.label))'''

    new_links_map = '''].map((link) => link.external ? /* @__PURE__ */ jsxs("a", {
							href: link.to,
							className: "focus-ring inline-flex items-center rounded text-sm text-background/85 transition-colors hover:text-white group",
							children: [
								/* @__PURE__ */ jsx("span", { className: "text-emerald-400 font-bold mr-2 text-base leading-none select-none group-hover:text-emerald-300", children: "•" }),
								link.label
							]
						}, link.label) : /* @__PURE__ */ jsxs(Link, {
							to: link.to,
							className: "focus-ring inline-flex items-center rounded text-sm text-background/85 transition-colors hover:text-white group",
							children: [
								/* @__PURE__ */ jsx("span", { className: "text-emerald-400 font-bold mr-2 text-base leading-none select-none group-hover:text-emerald-300", children: "•" }),
								link.label
							]
						}, link.label))'''

    if old_links_map in sc:
        sc = sc.replace(old_links_map, new_links_map)
        print("Server site-chrome footer links updated with bullet points!")
    else:
        print("WARN: Server site-chrome footer links exact match failed, trying regex...")
        sc = re.sub(
            r'\]\.map\(\(link\) => link\.external \? /\* @__PURE__ \*/ jsx\("a", \{.*?\}, link\.label\)\)',
            new_links_map,
            sc,
            flags=re.DOTALL
        )
        print("Server site-chrome footer links regex replaced!")

    with open(server_chrome, 'w', encoding='utf-8') as f:
        f.write(sc)

    # --- Client site-chrome ---
    with open(client_chrome, 'r', encoding='utf-8') as f:
        cc = f.read()

    # Client copyright
    old_cc_copy = 'children:[`© `,new Date().getFullYear(),` Friendly Salary. All rights reserved.`]'
    new_cc_copy = f'children:`{nbfc_text}`'
    if old_cc_copy in cc:
        cc = cc.replace(old_cc_copy, new_cc_copy)
        print("Client site-chrome copyright updated!")
    else:
        print("WARN: Client copyright match failed!")

    # Remove duplicate RBI text if present
    cc = cc.replace('`RBI-registered NBFC partners`,(0,j.jsx)(`br`,{}),`Short term personal loans', '`Short term personal loans')

    # Client footer links mapping with bullet points
    old_cc_links = '.map(e=>e.external?(0,j.jsx)(`a`,{href:e.to,className:`focus-ring rounded text-sm text-background/85 transition-colors hover:text-primary`,children:e.label},e.label):(0,j.jsx)(r,{to:e.to,className:`focus-ring rounded text-sm text-background/85 transition-colors hover:text-primary`,children:e.label},e.label))'
    new_cc_links = '.map(e=>e.external?(0,j.jsxs)(`a`,{href:e.to,className:`focus-ring inline-flex items-center rounded text-sm text-background/85 transition-colors hover:text-white group`,children:[(0,j.jsx)(`span`,{className:`text-emerald-400 font-bold mr-2 text-base leading-none select-none group-hover:text-emerald-300`,children:`•`}),e.label]},e.label):(0,j.jsxs)(r,{to:e.to,className:`focus-ring inline-flex items-center rounded text-sm text-background/85 transition-colors hover:text-white group`,children:[(0,j.jsx)(`span`,{className:`text-emerald-400 font-bold mr-2 text-base leading-none select-none group-hover:text-emerald-300`,children:`•`}),e.label]},e.label))'

    if old_cc_links in cc:
        cc = cc.replace(old_cc_links, new_cc_links)
        print("Client site-chrome footer links updated with bullet points!")
    else:
        print("WARN: Client site-chrome footer links match failed!")

    with open(client_chrome, 'w', encoding='utf-8') as f:
        f.write(cc)

    # --- User Portal ---
    if os.path.exists(user_portal):
        with open(user_portal, 'r', encoding='utf-8') as f:
            up = f.read()
        old_up_copy = 'children:["\\xA9 ",new Date().getFullYear()," Friendly Salary. All rights reserved."]'
        new_up_copy = f'children:"{nbfc_text}"'
        if old_up_copy in up:
            up = up.replace(old_up_copy, new_up_copy)
            up = up.replace('"RBI-registered NBFC partners",(0,le.jsx)("br",{}),"Short term personal loans', '"Short term personal loans')
            with open(user_portal, 'w', encoding='utf-8') as f:
                f.write(up)
            print("User portal copyright updated!")

if __name__ == '__main__':
    update_routes()
    update_footer()
