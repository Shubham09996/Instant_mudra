import re, subprocess

server_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\routes-D0dT-HMj.js"
client_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\routes-CN_vWDNZ.js"

with open(server_path, 'r', encoding='utf-8') as f:
    s = f.read()

# 1. Update uses in server to have high-end corporate cards
new_server_uses = '''var uses = [
	{
		icon: "⚡",
		t: "10-Minute Bank Disbursal",
		d: "Direct credit into your salary bank account via IMPS/NEFT instantly upon digital KYC approval."
	},
	{
		icon: "📊",
		t: "Fair & Fixed 1% Daily Rate",
		d: "Pay strictly for the days you use. 100% transparent terms with Key Fact Statement before acceptance."
	},
	{
		icon: "📅",
		t: "Payday Aligned (7-40 Days)",
		d: "Customized repayment schedules that align perfectly with your corporate payday for effortless settlement."
	},
	{
		icon: "🔒",
		t: "Bank-Grade 256-Bit Security",
		d: "Military-grade encryption protecting your data and privacy in full compliance with RBI guidelines."
	}
];'''
s = re.sub(r'var uses = \[.*?\];', new_server_uses, s, flags=re.DOTALL)

# 2. Update stats in server
new_server_stats = '''var stats = [
	{
		v: "50,000+",
		l: "Salaried Indians Funded"
	},
	{
		v: "₹100 Cr+",
		l: "Disbursed to Bank Accounts"
	},
	{
		v: "10 Mins",
		l: "Fastest Turnaround Time"
	},
	{
		v: "4.9 / 5",
		l: "Customer Trust Rating"
	}
];'''
s = re.sub(r'var stats = \[.*?\];', new_server_stats, s, flags=re.DOTALL)

# 3. Update steps in server
new_server_steps = '''var steps = [
	{
		n: "01",
		icon: Smartphone,
		t: "Quick 2-Min KYC",
		d: "Enter your mobile, PAN, and complete instant paperless Aadhaar verification."
	},
	{
		n: "02",
		icon: FileText,
		t: "Instant Sanction & KFS",
		d: "Review your transparent Key Fact Statement and loan agreement with zero hidden charges."
	},
	{
		n: "03",
		icon: Upload,
		t: "Money in Your Bank",
		d: "Approved funds transferred directly into your salary bank account within 10 minutes."
	}
];'''
s = re.sub(r'var steps = \[.*?\];', new_server_steps, s, flags=re.DOTALL)

# 4. Enhance Hero Section in server
old_server_hero_pattern = r'/\* @__PURE__ \*/ jsx\("section", \{\s*className: "hero-mint relative overflow-hidden",.*?/\* @__PURE__ \*/ jsx\("section", \{\s*className: "stats-band'

new_server_hero = '''/* @__PURE__ */ jsx("section", {
			className: "hero-mint relative overflow-hidden bg-grid-pattern pt-10 pb-16 lg:py-24",
			children: /* @__PURE__ */ jsxs("div", {
				className: "relative mx-auto grid max-w-[1560px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:px-14",
				children: [
					/* Left Hero Content */
					/* @__PURE__ */ jsxs(Reveal, {
						children: [
							/* Glowing Live Status Pill */
							/* @__PURE__ */ jsxs("div", {
								className: "glow-pill inline-flex items-center gap-2.5 rounded-full px-4 py-2 text-xs font-bold text-teal-900 mb-6 shadow-sm",
								children: [
									/* @__PURE__ */ jsxs("span", {
										className: "relative flex h-2.5 w-2.5",
										children: [
											/* @__PURE__ */ jsx("span", { className: "pulse-radar absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" }),
											/* @__PURE__ */ jsx("span", { className: "relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" })
										]
									}),
									/* @__PURE__ */ jsx("span", { children: "★ INDIA'S #1 SALARY ADVANCE PLATFORM • RATED 4.9/5" })
								]
							}),
							/* Main Punchy Headline */
							/* @__PURE__ */ jsxs("h1", {
								className: "font-display text-4xl sm:text-6xl xl:text-7xl font-black text-slate-900 tracking-tight leading-[1.06]",
								children: [
									"Your Salary, ",
									/* @__PURE__ */ jsx("br", {}),
									/* @__PURE__ */ jsx("span", {
										className: "gradient-text",
										children: "When You Need It."
									})
								]
							}),
							/* Subtitle narrative */
							/* @__PURE__ */ jsx("p", {
								className: "mt-6 max-w-xl text-base sm:text-xl font-normal leading-relaxed text-slate-600",
								children: "Instant salary advances up to ₹2,00,000 transferred straight into your bank account in 10 minutes. 100% paperless, zero collateral, and a transparent 1% daily rate aligned with your payday."
							}),
							/* High-Conversion Action Row */
							/* @__PURE__ */ jsxs("div", {
								className: "mt-8 flex flex-wrap items-center gap-4",
								children: [
									/* @__PURE__ */ jsxs("a", {
										href: "/apply",
										className: "btn-next-level inline-flex items-center gap-2 px-8 py-4 text-base font-bold shadow-lg",
										children: [
											"Apply for Salary Advance",
											/* @__PURE__ */ jsx("span", { className: "text-lg", children: "⚡" })
										]
									}),
									/* @__PURE__ */ jsxs("a", {
										href: "/calculator",
										className: "btn-outline-next-level inline-flex items-center gap-2 px-7 py-4 text-base",
										children: [
											"Explore Calculator",
											/* @__PURE__ */ jsx("span", { "aria-hidden": "true", children: "↗" })
										]
									})
								]
							}),
							/* Live Trust Indicators */
							/* @__PURE__ */ jsxs("div", {
								className: "mt-8 pt-6 border-t border-slate-200/80 flex flex-wrap items-center gap-6 text-xs sm:text-sm font-semibold text-slate-600",
								children: [
									/* @__PURE__ */ jsxs("span", { className: "flex items-center gap-1.5", children: [/* @__PURE__ */ jsx("span", { className: "text-emerald-600", children: "⚡" }), " 10-Min Direct Bank Credit"] }),
									/* @__PURE__ */ jsxs("span", { className: "flex items-center gap-1.5", children: [/* @__PURE__ */ jsx("span", { className: "text-teal-600", children: "🔒" }), " 256-Bit Bank Grade Security"] }),
									/* @__PURE__ */ jsxs("span", { className: "flex items-center gap-1.5", children: [/* @__PURE__ */ jsx("span", { className: "text-emerald-600", children: "🛡️" }), " RBI Regulated Lending Partners"] })
								]
							})
						]
					}),
					/* Right 3D Showcase Hub */
					/* @__PURE__ */ jsx(Reveal, {
						delay: 120,
						children: /* @__PURE__ */ jsxs("div", {
							className: "relative mx-auto flex flex-col items-center justify-center max-w-[34rem] p-2",
							children: [
								/* Ambient Glow Backdrop */
								/* @__PURE__ */ jsx("div", { className: "absolute -inset-4 rounded-full bg-gradient-to-r from-teal-400/20 via-emerald-300/15 to-teal-500/20 blur-3xl -z-10 animate-pulse" }),
								/* Floating Top Pill */
								/* @__PURE__ */ jsxs("div", {
									className: "absolute -top-3 -right-2 sm:-right-4 z-20 rounded-full bg-white/95 backdrop-blur-md px-4 py-2 shadow-xl border border-emerald-100 flex items-center gap-2 text-xs font-bold text-slate-800 animate-float-reverse",
									children: [
										/* @__PURE__ */ jsx("span", { className: "h-2 w-2 rounded-full bg-emerald-500 pulse-radar" }),
										"Instant Approval: 8 mins"
									]
								}),
								/* Central 3D Card Hub */
								/* @__PURE__ */ jsxs("div", {
									className: "glass-card w-full rounded-3xl p-5 shadow-[0_25px_60px_-15px_rgba(13,148,136,0.22)]",
									children: [
										/* Card Top Bar */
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
												/* @__PURE__ */ jsxs("span", {
													className: "inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-200/70",
													children: [/* @__PURE__ */ jsx("span", { className: "h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" }), "Pre-Approved"]
												})
											]
										}),
										/* 3D Metallic Card Image with Float Animation */
										/* @__PURE__ */ jsx("div", {
											className: "my-4 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 to-teal-950 p-2 shadow-inner animate-float",
											children: /* @__PURE__ */ jsx("img", {
												src: "/assets/salary-advance-card.webp",
												width: 1200,
												height: 896,
												alt: "Friendly Salary 3D Metallic Card",
												className: "w-full h-auto object-cover rounded-xl"
											})
										}),
										/* Live Advance Metrics Bar */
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
										/* Trust strip */
										/* @__PURE__ */ jsxs("div", {
											className: "mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600",
											children: [
												/* @__PURE__ */ jsx("span", { className: "font-semibold text-emerald-700", children: "⚡ Direct Bank Disbursal" }),
												/* @__PURE__ */ jsx("span", { className: "text-slate-400 font-medium", children: "★ 4.9/5 (50k+ reviews)" })
											]
										})
									]
								})
							]
						})
					})
				]
			})
		}),
		/* @__PURE__ */ jsx("section", {
			className: "stats-band'''

s = re.sub(old_server_hero_pattern, new_server_hero, s, flags=re.DOTALL)
print("Server Hero Section fully redesigned!")

# 5. Clean up section headers and styles in server
s = s.replace('"Made for real life"', '"WHY FRIENDLY SALARY"')
s = s.replace('"One loan. Many ways forward."', '"Empowering India\'s Salaried Workforce"')
s = s.replace('"From an urgent hospital deposit to a season of new stock, choose a repayment plan that fits your month."', '"Experience transparent, stress-free credit built specifically for your monthly salary lifecycle."')
s = s.replace('"Simple by design"', '"SIMPLE 3-STEP JOURNEY"')
s = s.replace('"How it works"', '"From Application to Account in 10 Minutes"')

with open(server_path, 'w', encoding='utf-8') as f:
    f.write(s)
print("Server file updated successfully!")

# Now Client file
with open(client_path, 'r', encoding='utf-8') as f:
    c = f.read()

# Update client stats
new_c_stats = '''var g=[{v:`50,000+`,l:`Salaried Indians Funded`},{v:`₹100 Cr+`,l:`Disbursed to Bank Accounts`},{v:`10 Mins`,l:`Fastest Turnaround Time`},{v:`4.9 / 5`,l:`Customer Trust Rating`}];'''
c = re.sub(r'var g=\[\{v:`50,000\+`.*?\}\];', new_c_stats, c, flags=re.DOTALL)

# Update client uses
new_c_uses = '''var v=[{icon:`⚡`,t:`10-Minute Bank Disbursal`,d:`Direct credit into your salary bank account via IMPS/NEFT instantly upon digital KYC approval.`},{icon:`📊`,t:`Fair & Fixed 1% Daily Rate`,d:`Pay strictly for the days you use. 100% transparent terms with Key Fact Statement before acceptance.`},{icon:`📅`,t:`Payday Aligned (7-40 Days)`,d:`Customized repayment schedules that align perfectly with your corporate payday for effortless settlement.`},{icon:`🔒`,t:`Bank-Grade 256-Bit Security`,d:`Military-grade encryption protecting your data and privacy in full compliance with RBI guidelines.`}];'''
c = re.sub(r'var v=\[\{icon:`💼`.*?\}\];', new_c_uses, c, flags=re.DOTALL)

# Update client steps
new_c_steps = '''var w=[{n:`01`,icon:m,t:`Quick 2-Min KYC`,d:`Enter your mobile, PAN, and complete instant paperless Aadhaar verification.`},{n:`02`,icon:d,t:`Instant Sanction & KFS`,d:`Review your transparent Key Fact Statement and loan agreement with zero hidden charges.`},{n:`03`,icon:f,t:`Money in Your Bank`,d:`Approved funds transferred directly into your salary bank account within 10 minutes.`}];'''
c = re.sub(r'var w=\[\{n:`01`.*?\}\];', new_c_steps, c, flags=re.DOTALL)

# Redesign client hero section
old_c_hero_pattern = r'\(0,y\.jsx\)\(`section`,\{className:`hero-mint relative overflow-hidden`.*?\(0,y\.jsx\)\(`section`,\{className:`stats-band'

new_c_hero = '''(0,y.jsx)(`section`,{className:`hero-mint relative overflow-hidden bg-grid-pattern pt-10 pb-16 lg:py-24`,children:(0,y.jsxs)(`div`,{className:`relative mx-auto grid max-w-[1560px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:px-14`,children:[(0,y.jsxs)(b,{children:[(0,y.jsxs)(`div`,{className:`glow-pill inline-flex items-center gap-2.5 rounded-full px-4 py-2 text-xs font-bold text-teal-900 mb-6 shadow-sm`,children:[(0,y.jsxs)(`span`,{className:`relative flex h-2.5 w-2.5`,children:[(0,y.jsx)(`span`,{className:`pulse-radar absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75`}),(0,y.jsx)(`span`,{className:`relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500`})]}),(0,y.jsx)(`span`,{children:`★ INDIA'S #1 SALARY ADVANCE PLATFORM • RATED 4.9/5`})]}),(0,y.jsxs)(`h1`,{className:`font-display text-4xl sm:text-6xl xl:text-7xl font-black text-slate-900 tracking-tight leading-[1.06]`,children:[`Your Salary, `,(0,y.jsx)(`br`,{}),(0,y.jsx)(`span`,{className:`gradient-text`,children:`When You Need It.`})]}),(0,y.jsx)(`p`,{className:`mt-6 max-w-xl text-base sm:text-xl font-normal leading-relaxed text-slate-600`,children:`Instant salary advances up to ₹2,00,000 transferred straight into your bank account in 10 minutes. 100% paperless, zero collateral, and a transparent 1% daily rate aligned with your payday.`}),(0,y.jsxs)(`div`,{className:`mt-8 flex flex-wrap items-center gap-4`,children:[(0,y.jsxs)("a",{href:"/apply",className:`btn-next-level inline-flex items-center gap-2 px-8 py-4 text-base font-bold shadow-lg`,children:[`Apply for Salary Advance`,(0,y.jsx)(`span`,{className:`text-lg`,children:`⚡`})]}),(0,y.jsxs)("a",{href:"/calculator",className:`btn-outline-next-level inline-flex items-center gap-2 px-7 py-4 text-base`,children:[`Explore Calculator`,(0,y.jsx)(`span`,{"aria-hidden":`true`,children:`↗`})]})]}),(0,y.jsxs)(`div`,{className:`mt-8 pt-6 border-t border-slate-200/80 flex flex-wrap items-center gap-6 text-xs sm:text-sm font-semibold text-slate-600`,children:[(0,y.jsxs)(`span`,{className:`flex items-center gap-1.5`,children:[(0,y.jsx)(`span`,{className:`text-emerald-600`,children:`⚡`}),` 10-Min Direct Bank Credit`]}),(0,y.jsxs)(`span`,{className:`flex items-center gap-1.5`,children:[(0,y.jsx)(`span`,{className:`text-teal-600`,children:`🔒`}),` 256-Bit Bank Grade Security`]}),(0,y.jsxs)(`span`,{className:`flex items-center gap-1.5`,children:[(0,y.jsx)(`span`,{className:`text-emerald-600`,children:`🛡️`}),` RBI Regulated Lending Partners`]})]})]}),(0,y.jsx)(b,{delay:120,children:(0,y.jsxs)(`div`,{className:`relative mx-auto flex flex-col items-center justify-center max-w-[34rem] p-2`,children:[(0,y.jsx)(`div`,{className:`absolute -inset-4 rounded-full bg-gradient-to-r from-teal-400/20 via-emerald-300/15 to-teal-500/20 blur-3xl -z-10 animate-pulse`}),(0,y.jsxs)(`div`,{className:`absolute -top-3 -right-2 sm:-right-4 z-20 rounded-full bg-white/95 backdrop-blur-md px-4 py-2 shadow-xl border border-emerald-100 flex items-center gap-2 text-xs font-bold text-slate-800 animate-float-reverse`,children:[(0,y.jsx)(`span`,{className:`h-2 w-2 rounded-full bg-emerald-500 pulse-radar`}),`Instant Approval: 8 mins`]}),(0,y.jsxs)(`div`,{className:`glass-card w-full rounded-3xl p-5 shadow-[0_25px_60px_-15px_rgba(13,148,136,0.22)]`,children:[(0,y.jsxs)(`div`,{className:`flex items-center justify-between pb-3 border-b border-slate-100`,children:[(0,y.jsxs)(`div`,{className:`flex items-center gap-2`,children:[(0,y.jsx)(`img`,{src:`/favicon.png`,className:`h-6 w-6 rounded-md object-contain`,alt:`Friendly Salary`}),(0,y.jsx)(`span`,{className:`font-display text-sm font-bold text-slate-900`,children:`Friendly Salary`})]}),(0,y.jsxs)(`span`,{className:`inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 border border-emerald-200/70`,children:[(0,y.jsx)(`span`,{className:`h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse`}),`Pre-Approved`]})]}),(0,y.jsx)(`div`,{className:`my-4 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 to-teal-950 p-2 shadow-inner animate-float`,children:(0,y.jsx)(`img`,{src:`/assets/salary-advance-card.webp`,width:1200,height:896,alt:`Friendly Salary 3D Metallic Card`,className:`w-full h-auto object-cover rounded-xl`})}),(0,y.jsxs)(`div`,{className:`grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center border border-slate-100`,children:[(0,y.jsxs)(`div`,{children:[(0,y.jsx)(`p`,{className:`text-[11px] font-medium text-slate-500`,children:`Loan Advance`}),(0,y.jsx)(`p`,{className:`font-bold text-slate-900 text-sm mt-0.5`,children:`₹50,000`})]}),(0,y.jsxs)(`div`,{className:`border-x border-slate-200/80 px-1`,children:[(0,y.jsx)(`p`,{className:`text-[11px] font-medium text-slate-500`,children:`Tenor`}),(0,y.jsx)(`p`,{className:`font-bold text-emerald-600 text-sm mt-0.5`,children:`30 Days`})]}),(0,y.jsxs)(`div`,{children:[(0,y.jsx)(`p`,{className:`text-[11px] font-medium text-slate-500`,children:`Due on Payday`}),(0,y.jsx)(`p`,{className:`font-bold text-[#0d9488] text-sm mt-0.5`,children:`₹65,000`})]})]}),(0,y.jsxs)(`div`,{className:`mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600`,children:[(0,y.jsx)(`span`,{className:`font-semibold text-emerald-700`,children:`⚡ Direct Bank Disbursal`}),(0,y.jsx)(`span`,{className:`text-slate-400 font-medium`,children:`★ 4.9/5 (50k+ reviews)`})]})]})]})})]})}),(0,y.jsx)(`section`,{className:`stats-band'''

c = re.sub(old_c_hero_pattern, new_c_hero, c, flags=re.DOTALL)

# Clean up section titles in client
c = c.replace('`Made for real life`', '`WHY FRIENDLY SALARY`')
c = c.replace('`One loan. Many ways forward.`', '`Empowering India\'s Salaried Workforce`')
c = c.replace('`From an urgent hospital deposit to a season of new stock, choose a repayment plan that fits your month.`', '`Experience transparent, stress-free credit built specifically for your monthly salary lifecycle.`')
c = c.replace('`Simple by design`', '`SIMPLE 3-STEP JOURNEY`')
c = c.replace('`How it works`', '`From Application to Account in 10 Minutes`')

with open(client_path, 'w', encoding='utf-8') as f:
    f.write(c)

print("Client file updated successfully!")

# Syntax check
res_s = subprocess.run(['node', '--check', server_path], capture_output=True, text=True)
res_c = subprocess.run(['node', '--check', client_path], capture_output=True, text=True)
print("Server syntax check:", "PASSED" if res_s.returncode == 0 else res_s.stderr[:400])
print("Client syntax check:", "PASSED" if res_c.returncode == 0 else res_c.stderr[:400])

