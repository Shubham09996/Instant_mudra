import re

server_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\routes-D0dT-HMj.js"
client_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\routes-CN_vWDNZ.js"

with open(server_path, 'r', encoding='utf-8') as f:
    s = f.read()

# 1. Update stats in server
old_stats = '''var stats = [
	{
		v: "₹840 Cr+",
		l: "disbursed since 2019"
	},
	{
		v: "4.6 / 5",
		l: "average borrower rating"
	},
	{
		v: "11 min",
		l: "median approval time"
	},
	{
		v: "320+",
		l: "cities and towns served"
	}
];'''

new_stats = '''var stats = [
	{
		v: "50,000+",
		l: "salaried professionals served"
	},
	{
		v: "₹100 Cr+",
		l: "disbursed to salary accounts"
	},
	{
		v: "10 min",
		l: "average disbursement time"
	},
	{
		v: "4.9 / 5",
		l: "average customer rating"
	}
];'''

if old_stats in s:
    s = s.replace(old_stats, new_stats)
    print("Server stats replaced!")
else:
    print("Server old_stats not matched exactly, trying regex...")
    s = re.sub(r'var stats = \[.*?\];', new_stats, s, flags=re.DOTALL)
    print("Server stats replaced via regex!")

# 2. Update steps in server
old_steps_pattern = r'var steps = \[.*?\];'
new_steps = '''var steps = [
	{
		n: "01",
		icon: Smartphone,
		t: "Apply Online in 2 Mins",
		d: "Enter basic employment details and complete instant paperless mobile KYC."
	},
	{
		n: "02",
		icon: FileText,
		t: "Instant Sanction & KFS",
		d: "Receive your clear loan agreement and Key Fact Statement with 100% transparent rates."
	},
	{
		n: "03",
		icon: Upload,
		t: "10-Minute Bank Transfer",
		d: "Funds transferred straight into your verified salary bank account within 10 minutes."
	}
];'''
s = re.sub(old_steps_pattern, new_steps, s, flags=re.DOTALL)
print("Server steps replaced!")

# 3. Update uses in server
old_uses_pattern = r'var uses = \[.*?\];'
new_uses = '''var uses = [
	{
		icon: "💼",
		t: "Month-End Cash Crunch",
		d: "Cover rent, groceries, and essential household bills smoothly before your salary credits."
	},
	{
		icon: "🏥",
		t: "Medical & Family Care",
		d: "Urgent hospital deposits or unexpected medical needs without dipping into your savings."
	},
	{
		icon: "🎓",
		t: "Education & Courses",
		d: "Semester fees, coaching tuition, and professional skill certifications on time."
	},
	{
		icon: "✈️",
		t: "Travel & Celebrations",
		d: "Festival expenses, family weddings, and travel bookings with transparent, easy repayment."
	}
];'''
s = re.sub(old_uses_pattern, new_uses, s, flags=re.DOTALL)
print("Server uses replaced!")

# 4. Update Hero left column in server
s = s.replace('"Fast financial support"', '"★ INDIA\'S #1 SALARY ADVANCE PLATFORM"')
s = s.replace('children: ["Need funds ", /* @__PURE__ */ jsx("span", {\n							className: "text-primary",\n							children: "right away?"\n						})]', 'children: ["Need funds ", /* @__PURE__ */ jsx("span", {\n							className: "text-primary",\n							children: "before payday?"\n						})]')
s = s.replace('Quick financial support up to ₹2 lakh, without collateral or hidden charges. Apply online from anywhere with a 100% paperless process.', 'Quick, paperless salary advance up to ₹2 lakh for salaried professionals across India. 100% transparent terms, fixed daily pricing, and instant disbursement to your account in 10 minutes.')
s = s.replace('Get an instant loan in ', 'Get Salary Advance in ')
s = s.replace('Secure application · RBI-registered NBFC partners', '🔒 100% Digital & Paperless · ⚡ 10-Min Direct Bank Credit · 🛡️ RBI-Regulated NBFC Partners')

# 5. Add floating emerald card in server hero
old_server_img = '''/* @__PURE__ */ jsx(Reveal, {
					delay: 120,
					children: /* @__PURE__ */ jsx("div", {
						className: "hero-image-wrap relative mx-auto h-[22rem] w-full max-w-[34rem] min-[700px]:h-[25rem] lg:h-[30rem]",
						children: /* @__PURE__ */ jsx("img", {
							src: heroImg_default,
							width: 832,
							height: 800,
							alt: "Smiling man using a mobile phone",
							className: "absolute bottom-[-2rem] right-[-1rem] h-[25rem] w-auto max-w-none object-contain min-[700px]:h-[28rem] lg:bottom-[-4rem] lg:h-[34rem] xl:h-[38rem]"
						})
					})
				})'''

new_server_img = '''/* @__PURE__ */ jsx(Reveal, {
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

if old_server_img in s:
    s = s.replace(old_server_img, new_server_img)
    print("Server hero image & floating card updated!")
else:
    print("Old server img exact match not found, looking for substring...")
    s = re.sub(r'/\* @__PURE__ \*/ jsx\(Reveal, \{\s*delay: 120,\s*children: /\* @__PURE__ \*/ jsx\("div", \{\s*className: "hero-image-wrap.*?\}\)\s*\}\)', new_server_img, s, flags=re.DOTALL)
    print("Server hero image & floating card updated via regex!")

with open(server_path, 'w', encoding='utf-8') as f:
    f.write(s)
print("Server routes updated successfully!")

# Now Client routes
with open(client_path, 'r', encoding='utf-8') as f:
    c = f.read()

# Update client stats
new_client_stats = '''var g=[{v:`50,000+`,l:`salaried professionals served`},{v:`₹100 Cr+`,l:`disbursed to salary accounts`},{v:`10 min`,l:`average disbursement time`},{v:`4.9 / 5`,l:`average customer rating`}];'''
c = re.sub(r'var g=\[\{v:`₹840 Cr\+`.*?\}\];', new_client_stats, c, flags=re.DOTALL)

# Update client uses
new_client_uses = '''var v=[{icon:`💼`,t:`Month-End Cash Crunch`,d:`Cover rent, groceries, and essential household bills smoothly before your salary credits.`},{icon:`🏥`,t:`Medical & Family Care`,d:`Urgent hospital deposits or unexpected medical needs without dipping into your savings.`},{icon:`🎓`,t:`Education & Courses`,d:`Semester fees, coaching tuition, and professional skill certifications on time.`},{icon:`✈️`,t:`Travel & Celebrations`,d:`Festival expenses, family weddings, and travel bookings with transparent, easy repayment.`}];'''
c = re.sub(r'var v=\[\{icon:`🪔`.*?\}\];', new_client_uses, c, flags=re.DOTALL)

# Update client steps
new_client_steps = '''var w=[{n:`01`,icon:m,t:`Apply Online in 2 Mins`,d:`Enter basic employment details and complete instant paperless mobile KYC.`},{n:`02`,icon:d,t:`Instant Sanction & KFS`,d:`Receive your clear loan agreement and Key Fact Statement with 100% transparent rates.`},{n:`03`,icon:f,t:`10-Minute Bank Transfer`,d:`Funds transferred straight into your verified salary bank account within 10 minutes.`}];'''
c = re.sub(r'var w=\[\{n:`01`.*?\}\];', new_client_steps, c, flags=re.DOTALL)

# Update client hero text
c = c.replace('`Fast financial support`', '`★ INDIA\'S #1 SALARY ADVANCE PLATFORM`')
c = c.replace('[`Need funds `,(0,y.jsx)(`span`,{className:`text-primary`,children:`right away?`})]', '[`Need funds `,(0,y.jsx)(`span`,{className:`text-primary`,children:`before payday?`})]')
c = c.replace('Quick financial support up to ₹2 lakh, without collateral or hidden charges. Apply online from anywhere with a 100% paperless process.', 'Quick, paperless salary advance up to ₹2 lakh for salaried professionals across India. 100% transparent terms, fixed daily pricing, and instant disbursement to your account in 10 minutes.')
c = c.replace('`Get an instant loan in `', '`Get Salary Advance in `')
c = c.replace('Secure application · RBI-registered NBFC partners', '🔒 100% Digital & Paperless · ⚡ 10-Min Direct Bank Credit · 🛡️ RBI-Regulated NBFC Partners')

# Update client hero image & floating card
new_client_img = '''(0,y.jsx)(b,{delay:120,children:(0,y.jsxs)(`div`,{className:`hero-image-wrap relative mx-auto h-[24rem] w-full max-w-[34rem] min-[700px]:h-[28rem] lg:h-[33rem]`,children:[(0,y.jsx)(`img`,{src:p,width:832,height:800,alt:`Friendly Salary Professional`,className:`absolute bottom-[-1rem] right-[-1rem] h-[25rem] w-auto max-w-none object-contain rounded-3xl drop-shadow-2xl min-[700px]:h-[28rem] lg:bottom-[-3rem] lg:h-[34rem] xl:h-[38rem]`}),(0,y.jsxs)(`div`,{className:`absolute bottom-4 left-0 sm:-left-6 z-20 rounded-2xl bg-gradient-to-br from-[#042f2e]/95 via-[#064e3b]/95 to-[#022c22]/95 backdrop-blur-xl p-4 sm:p-5 text-white shadow-[0_20px_50px_rgba(4,47,46,0.6)] border border-teal-500/30 w-64 sm:w-72 transition-transform hover:scale-105 duration-300`,children:[(0,y.jsxs)(`div`,{className:`flex items-center justify-between pb-2 border-b border-teal-700/40`,children:[(0,y.jsxs)(`div`,{className:`flex items-center gap-1.5`,children:[(0,y.jsx)(`img`,{src:`/favicon.png`,className:`h-5 w-5 rounded object-contain bg-white/10 p-0.5`,alt:`Logo`}),(0,y.jsx)(`span`,{className:`text-[11px] font-bold tracking-wider text-teal-100`,children:`Friendly Salary`})]}),(0,y.jsx)(`span`,{className:`text-[9px] font-extrabold tracking-widest uppercase text-teal-300 bg-teal-900/60 px-2 py-0.5 rounded-full border border-teal-400/30`,children:`SALARY ADVANCE`})]}),(0,y.jsx)(`p`,{className:`mt-2.5 text-[10px] font-semibold tracking-wider uppercase text-teal-300/80`,children:`DUE ON REPAYMENT DATE`}),(0,y.jsx)(`p`,{className:`text-2xl sm:text-3xl font-black tracking-tight text-white mt-0.5`,children:`₹65,000`}),(0,y.jsxs)(`div`,{className:`mt-2.5 pt-2 border-t border-teal-700/40 flex items-center justify-between text-[11px] text-teal-200/90 font-medium`,children:[(0,y.jsx)(`span`,{children:`₹50,000 Principal`}),(0,y.jsx)(`span`,{className:`text-emerald-400 font-bold`,children:`✓ 30 Days`})]})]})]})})'''

c = re.sub(r'\(0,y\.jsx\)\(b,\{delay:120,children:\(0,y\.jsx\)\(`div`,\{className:`hero-image-wrap.*?\}\)\}\)', new_client_img, c, flags=re.DOTALL)

with open(client_path, 'w', encoding='utf-8') as f:
    f.write(c)

print("Client routes updated successfully!")

