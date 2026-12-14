import re, subprocess

server_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\routes-D0dT-HMj.js"
client_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\routes-CN_vWDNZ.js"

with open(server_path, 'r', encoding='utf-8') as f:
    s = f.read()

# Replace the hero image block in server with the clean 3D card showcase
old_server_hero_img = '''/* @__PURE__ */ jsx(Reveal, {
					delay: 120,
					children: /* @__PURE__ */ jsxs("div", {
						className: "hero-image-wrap relative mx-auto h-[24rem] w-full max-w-[34rem] min-[700px]:h-[28rem] lg:h-[33rem]",
						children: [
							/* @__PURE__ */ jsx("img", {
								src: heroImg_default,
								width: 832,
								height: 800,
								alt: "Friendly Salary Professional",
								className: "absolute bottom-[-1rem] right-[-1rem] h-[25rem] w-auto max-w-none object-contain rounded-3xl drop-shadow-2xl min-[700px]:h-[28rem] lg:bottom-[-3rem] lg:h-[34rem] xl:h-[38rem]"
							}),
							/* @__PURE__ */ jsxs("div", {
								className: "absolute bottom-4 left-0 sm:-left-6 z-20 rounded-2xl bg-gradient-to-br from-[#042f2e]/95 via-[#064e3b]/95 to-[#022c22]/95 backdrop-blur-xl p-4 sm:p-5 text-white shadow-[0_20px_50px_rgba(4,47,46,0.6)] border border-teal-500/30 w-64 sm:w-72 transition-transform hover:scale-105 duration-300",
								children: [
									/* @__PURE__ */ jsxs("div", {
										className: "flex items-center justify-between pb-2 border-b border-teal-700/40",
										children: [
											/* @__PURE__ */ jsxs("div", {
												className: "flex items-center gap-1.5",
												children: [
													/* @__PURE__ */ jsx("img", { src: "/favicon.png", className: "h-5 w-5 rounded object-contain bg-white/10 p-0.5", alt: "Logo" }),
													/* @__PURE__ */ jsx("span", { className: "text-[11px] font-bold tracking-wider text-teal-100", children: "Friendly Salary" })
												]
											}),
											/* @__PURE__ */ jsx("span", {
												className: "text-[9px] font-extrabold tracking-widest uppercase text-teal-300 bg-teal-900/60 px-2 py-0.5 rounded-full border border-teal-400/30",
												children: "SALARY ADVANCE"
											})
										]
									}),
									/* @__PURE__ */ jsx("p", {
										className: "mt-2.5 text-[10px] font-semibold tracking-wider uppercase text-teal-300/80",
										children: "DUE ON REPAYMENT DATE"
									}),
									/* @__PURE__ */ jsx("p", {
										className: "text-2xl sm:text-3xl font-black tracking-tight text-white mt-0.5",
										children: "₹65,000"
									}),
									/* @__PURE__ */ jsxs("div", {
										className: "mt-2.5 pt-2 border-t border-teal-700/40 flex items-center justify-between text-[11px] text-teal-200/90 font-medium",
										children: [
											/* @__PURE__ */ jsx("span", { children: "₹50,000 Principal" }),
											/* @__PURE__ */ jsx("span", { className: "text-emerald-400 font-bold", children: "✓ 30 Days" })
										]
									})
								]
							})
						]
					})
				})'''

new_server_hero_showcase = '''/* @__PURE__ */ jsx(Reveal, {
					delay: 120,
					children: /* @__PURE__ */ jsxs("div", {
						className: "relative mx-auto flex flex-col items-center justify-center max-w-[34rem] p-2",
						children: [
							/* 3D Fintech Card Showcase */
							/* @__PURE__ */ jsxs("div", {
								className: "relative w-full rounded-3xl border border-teal-200/60 bg-white/80 backdrop-blur-xl p-5 shadow-[0_20px_60px_-15px_rgba(13,148,136,0.18)] transition-all hover:shadow-[0_25px_70px_-12px_rgba(13,148,136,0.25)]",
								children: [
									/* Card Top Header */
									/* @__PURE__ */ jsxs("div", {
										className: "flex items-center justify-between pb-3 border-b border-slate-100",
										children: [
											/* @__PURE__ */ jsxs("div", {
												className: "flex items-center gap-2",
												children: [
													/* @__PURE__ */ jsx("img", { src: "/favicon.png", className: "h-6 w-6 rounded-md object-contain", alt: "Friendly Salary" }),
													/* @__PURE__ */ jsx("span", { className: "font-display text-sm font-bold text-slate-900", children: "Friendly Salary" })
												]
											}),
											/* @__PURE__ */ jsx("span", {
												className: "inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-200/70",
												children: [/* @__PURE__ */ jsx("span", { className: "h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" }), "Pre-Approved"]
											})
										]
									}),
									/* 3D Card Image */
									/* @__PURE__ */ jsx("div", {
										className: "my-4 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 to-teal-950 p-2 shadow-inner",
										children: /* @__PURE__ */ jsx("img", {
											src: "/assets/salary-advance-card.webp",
											width: 1200,
											height: 896,
											alt: "Friendly Salary Card",
											className: "w-full h-auto object-cover rounded-xl transition-transform duration-500 hover:scale-[1.03]"
										})
									}),
									/* Live Metrics Bar */
									/* @__PURE__ */ jsxs("div", {
										className: "grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center border border-slate-100",
										children: [
											/* @__PURE__ */ jsxs("div", { children: [
												/* @__PURE__ */ jsx("p", { className: "text-[11px] font-medium text-slate-500", children: "Loan Advance" }),
												/* @__PURE__ */ jsx("p", { className: "font-bold text-slate-900 text-sm mt-0.5", children: "₹50,000" })
											] }),
											/* @__PURE__ */ jsxs("div", { className: "border-x border-slate-200/80 px-1", children: [
												/* @__PURE__ */ jsx("p", { className: "text-[11px] font-medium text-slate-500", children: "Tenor" }),
												/* @__PURE__ */ jsx("p", { className: "font-bold text-emerald-600 text-sm mt-0.5", children: "30 Days" })
											] }),
											/* @__PURE__ */ jsxs("div", { children: [
												/* @__PURE__ */ jsx("p", { className: "text-[11px] font-medium text-slate-500", children: "Due on Payday" }),
												/* @__PURE__ */ jsx("p", { className: "font-bold text-[#0d9488] text-sm mt-0.5", children: "₹65,000" })
											] })
										]
									}),
									/* Trust footer */
									/* @__PURE__ */ jsxs("div", {
										className: "mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600",
										children: [
											/* @__PURE__ */ jsx("span", { className: "font-semibold text-emerald-700", children: "⚡ 10-Min Direct Bank Disbursal" }),
											/* @__PURE__ */ jsx("span", { className: "text-slate-400 font-medium", children: "★ 4.9/5 (50k+ reviews)" })
										]
									})
								]
							})
						]
					})
				})'''

if old_server_hero_img in s:
    s = s.replace(old_server_hero_img, new_server_hero_showcase)
    print("Server hero showcase updated!")
else:
    print("Direct string match failed, trying regex...")
    s = re.sub(r'/\* @__PURE__ \*/ jsx\(Reveal, \{\s*delay: 120,\s*children: /\* @__PURE__ \*/ jsxs\("div", \{\s*className: "hero-image-wrap.*?\}\)\s*\}\)', new_server_hero_showcase, s, flags=re.DOTALL)
    print("Server hero showcase updated via regex!")

# Update Headline in server
s = s.replace('"Fast financial support"', '"★ INDIA\'S #1 SALARY ADVANCE PLATFORM"')
s = s.replace('children: ["Need funds ", /* @__PURE__ */ jsx("span", {\n							className: "text-primary",\n							children: "before payday?"\n						})]', 'children: ["Smart, Instant Credit ", /* @__PURE__ */ jsx("span", {\n							className: "text-primary",\n							children: "For Salaried Professionals."\n						})]')
s = s.replace('Quick, paperless salary advance up to ₹2 lakh for salaried professionals across India. 100% transparent terms, fixed daily pricing, and instant disbursement to your account in 10 minutes.', 'Access short-term salary advances from ₹25,000 to ₹2,00,000 directly into your bank account. 100% paperless digital approval, zero collateral, and fair daily rates aligned with your payday.')
s = s.replace('Get Salary Advance in ', 'Apply for Salary Advance in ')

# Clean all uses cards to have consistent clean white cards
s = s.replace('className: `card-lift h-full rounded-2xl border border-border p-6 ${i === 0 ? "bg-ink text-background" : "bg-sand"}`', 'className: "card-lift h-full rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm hover:border-teal-300"')
s = s.replace('className: `mt-2 text-sm ${i === 0 ? "text-background/65" : "text-muted-foreground"}`', 'className: "mt-2 text-sm text-muted-foreground leading-relaxed"')

with open(server_path, 'w', encoding='utf-8') as f:
    f.write(s)
print("Server file written successfully!")

# Now Client file
with open(client_path, 'r', encoding='utf-8') as f:
    c = f.read()

# Update client hero showcase
new_client_hero_showcase = '''(0,y.jsx)(b,{delay:120,children:(0,y.jsxs)(`div`,{className:`relative mx-auto flex flex-col items-center justify-center max-w-[34rem] p-2`,children:[(0,y.jsxs)(`div`,{className:`relative w-full rounded-3xl border border-teal-200/60 bg-white/80 backdrop-blur-xl p-5 shadow-[0_20px_60px_-15px_rgba(13,148,136,0.18)] transition-all hover:shadow-[0_25px_70px_-12px_rgba(13,148,136,0.25)]`,children:[(0,y.jsxs)(`div`,{className:`flex items-center justify-between pb-3 border-b border-slate-100`,children:[(0,y.jsxs)(`div`,{className:`flex items-center gap-2`,children:[(0,y.jsx)(`img`,{src:`/favicon.png`,className:`h-6 w-6 rounded-md object-contain`,alt:`Friendly Salary`}),(0,y.jsx)(`span`,{className:`font-display text-sm font-bold text-slate-900`,children:`Friendly Salary`})]}),(0,y.jsxs)(`span`,{className:`inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-200/70`,children:[(0,y.jsx)(`span`,{className:`h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse`}),`Pre-Approved`]})]}),(0,y.jsx)(`div`,{className:`my-4 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 to-teal-950 p-2 shadow-inner`,children:(0,y.jsx)(`img`,{src:`/assets/salary-advance-card.webp`,width:1200,height:896,alt:`Friendly Salary Card`,className:`w-full h-auto object-cover rounded-xl transition-transform duration-500 hover:scale-[1.03]`})}),(0,y.jsxs)(`div`,{className:`grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center border border-slate-100`,children:[(0,y.jsxs)(`div`,{children:[(0,y.jsx)(`p`,{className:`text-[11px] font-medium text-slate-500`,children:`Loan Advance`}),(0,y.jsx)(`p`,{className:`font-bold text-slate-900 text-sm mt-0.5`,children:`₹50,000`})]}),(0,y.jsxs)(`div`,{className:`border-x border-slate-200/80 px-1`,children:[(0,y.jsx)(`p`,{className:`text-[11px] font-medium text-slate-500`,children:`Tenor`}),(0,y.jsx)(`p`,{className:`font-bold text-emerald-600 text-sm mt-0.5`,children:`30 Days`})]}),(0,y.jsxs)(`div`,{children:[(0,y.jsx)(`p`,{className:`text-[11px] font-medium text-slate-500`,children:`Due on Payday`}),(0,y.jsx)(`p`,{className:`font-bold text-[#0d9488] text-sm mt-0.5`,children:`₹65,000`})]})]}),(0,y.jsxs)(`div`,{className:`mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600`,children:[(0,y.jsx)(`span`,{className:`font-semibold text-emerald-700`,children:`⚡ 10-Min Direct Bank Disbursal`}),(0,y.jsx)(`span`,{className:`text-slate-400 font-medium`,children:`★ 4.9/5 (50k+ reviews)`})]})]})]})})'''

idx_client_start = c.find('(0,y.jsx)(b,{delay:120,children:')
idx_client_end = c.find('(0,y.jsx)(`section`,{className:`stats-band')

if idx_client_start != -1 and idx_client_end != -1:
    c = c[:idx_client_start] + new_client_hero_showcase + ']}),' + c[idx_client_end:]
    print("Client hero showcase updated!")
else:
    print("Client delimiters not found!")

# Update client headline
c = c.replace('[`Need funds `,(0,y.jsx)(`span`,{className:`text-primary`,children:`before payday?`})]', '[`Smart, Instant Credit `,(0,y.jsx)(`span`,{className:`text-primary`,children:`For Salaried Professionals.`})]')
c = c.replace('Quick, paperless salary advance up to ₹2 lakh for salaried professionals across India. 100% transparent terms, fixed daily pricing, and instant disbursement to your account in 10 minutes.', 'Access short-term salary advances from ₹25,000 to ₹2,00,000 directly into your bank account. 100% paperless digital approval, zero collateral, and fair daily rates aligned with your payday.')
c = c.replace('`Get Salary Advance in `', '`Apply for Salary Advance in `')

# Clean all uses cards in client
c = c.replace('className:`card-lift h-full rounded-2xl border border-border p-6 ${0===t?`bg-ink text-background`:`bg-sand`}`', 'className:`card-lift h-full rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm hover:border-teal-300`')
c = c.replace('className:`mt-2 text-sm ${0===t?`text-background/65`:`text-muted-foreground`}`', 'className:`mt-2 text-sm text-muted-foreground leading-relaxed`')

with open(client_path, 'w', encoding='utf-8') as f:
    f.write(c)

print("Client file written successfully!")

# Syntax check
res_s = subprocess.run(['node', '--check', server_path], capture_output=True, text=True)
res_c = subprocess.run(['node', '--check', client_path], capture_output=True, text=True)
print("Server syntax check:", "PASSED" if res_s.returncode == 0 else res_s.stderr[:400])
print("Client syntax check:", "PASSED" if res_c.returncode == 0 else res_c.stderr[:400])

