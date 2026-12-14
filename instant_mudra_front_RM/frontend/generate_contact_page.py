import os

base_dir = r"d:\friendly_salary\friendly_salary_front_RM"

# SVGs as JSX helper strings
phone_svg_jsx = 'jsx("svg", { className: "h-6 w-6", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" }) })'
mail_svg_jsx = 'jsx("svg", { className: "h-6 w-6", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" }) })'
shield_svg_jsx = 'jsx("svg", { className: "h-6 w-6", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" }) })'
building_svg_jsx = 'jsx("svg", { className: "h-6 w-6", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" }) })'

jsx_body = '''
	return jsxs(Page, {
		children: [
			/* Hero Section */
			jsx("section", {
				className: "relative overflow-hidden bg-gradient-to-b from-teal-950/10 via-sand/40 to-transparent py-14 sm:py-20 border-b border-border/40",
				children: jsxs("div", {
					className: "mx-auto max-w-6xl px-5 text-center",
					children: [
						jsxs("div", {
							className: "inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-teal-800",
							children: [
								jsx("span", { className: "h-2 w-2 rounded-full bg-teal-500 animate-pulse" }),
								"Customer Support & Grievance Redressal"
							]
						}),
						jsx("h1", {
							className: "mt-5 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-6xl",
							children: "We are here to help you"
						}),
						jsx("p", {
							className: "mx-auto mt-4 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed",
							children: "Have questions about loan eligibility, KYC, repayment schedule, or application status? Connect with our dedicated support team or reach our Grievance Redressal Officer."
						}),
						jsxs("div", {
							className: "mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-xs sm:text-sm font-semibold text-ink/80",
							children: [
								jsx("span", {
									className: "inline-flex items-center gap-2 rounded-xl bg-card border border-border/80 px-3.5 py-2 shadow-2xs",
									children: "⚡ Turnaround within 24 business hours"
								}),
								jsx("span", {
									className: "inline-flex items-center gap-2 rounded-xl bg-card border border-border/80 px-3.5 py-2 shadow-2xs",
									children: "🛡️ RBI Regulated NBFC Lending Partners"
								}),
								jsx("span", {
									className: "inline-flex items-center gap-2 rounded-xl bg-card border border-border/80 px-3.5 py-2 shadow-2xs",
									children: "🇮🇳 Pan-India Digital Lending Support"
								})
							]
						})
					]
				})
			}),

			/* 4-Card Contact Grid */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 py-12 sm:py-16",
				children: jsxs("div", {
					className: "grid gap-6 sm:grid-cols-2 lg:grid-cols-4",
					children: [
						/* Card 1: Phone */
						jsxs("div", {
							className: "card-lift flex flex-col justify-between rounded-3xl border border-border bg-card p-6 shadow-sm hover:border-primary/40 hover:shadow-md transition-all",
							children: [
								jsxs("div", {
									children: [
										jsx("div", {
											className: "flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 border border-teal-200",
											children: ''' + phone_svg_jsx + '''
										}),
										jsx("span", {
											className: "mt-4 inline-block text-[11px] font-bold uppercase tracking-wider text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md",
											children: "Customer Care Helpline"
										}),
										jsx("h3", {
											className: "mt-2 text-xl font-bold text-ink",
											children: "Call Our Support"
										}),
										jsx("p", {
											className: "mt-1 text-xs text-muted-foreground",
											children: "Monday to Sunday: 10:00 AM to 07:00 PM"
										}),
										jsx("p", {
											className: "mt-4 font-mono text-lg font-extrabold text-teal-900 tracking-tight",
											children: "+91 76691 00120"
										}),
										jsx("p", {
											className: "mt-1 text-xs text-muted-foreground",
											children: "Direct tele-support for all your queries and loan assistance."
										})
									]
								}),
								jsx("a", {
									href: "tel:+917669100120",
									className: "mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground hover:bg-teal-800 transition-colors shadow-xs",
									children: "Call Helpline Now →"
								})
							]
						}),

						/* Card 2: Email */
						jsxs("div", {
							className: "card-lift flex flex-col justify-between rounded-3xl border border-border bg-card p-6 shadow-sm hover:border-primary/40 hover:shadow-md transition-all",
							children: [
								jsxs("div", {
									children: [
										jsx("div", {
											className: "flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 border border-teal-200",
											children: ''' + mail_svg_jsx + '''
										}),
										jsx("span", {
											className: "mt-4 inline-block text-[11px] font-bold uppercase tracking-wider text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md",
											children: "Customer Helpdesk"
										}),
										jsx("h3", {
											className: "mt-2 text-xl font-bold text-ink",
											children: "Email Support"
										}),
										jsx("p", {
											className: "mt-1 text-xs text-muted-foreground",
											children: "Resolution within 24-48 business hours"
										}),
										jsx("p", {
											className: "mt-4 text-sm font-bold text-teal-900 break-all",
											children: "support@friendlysalary.com"
										}),
										jsx("p", {
											className: "mt-1 text-xs text-muted-foreground",
											children: "Send queries, repayment proof, or document updates."
										})
									]
								}),
								jsx("a", {
									href: "mailto:support@friendlysalary.com",
									className: "mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground hover:bg-teal-800 transition-colors shadow-xs",
									children: "Send Email →"
								})
							]
						}),

						/* Card 3: Grievance Officer */
						jsxs("div", {
							className: "card-lift flex flex-col justify-between rounded-3xl border-2 border-teal-600/30 bg-teal-50/40 p-6 shadow-sm hover:border-teal-600/60 hover:shadow-md transition-all",
							children: [
								jsxs("div", {
									children: [
										jsx("div", {
											className: "flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-800 text-white border border-teal-900",
											children: ''' + shield_svg_jsx + '''
										}),
										jsx("span", {
											className: "mt-4 inline-block text-[11px] font-bold uppercase tracking-wider text-teal-900 bg-teal-100/90 px-2.5 py-0.5 rounded-md",
											children: "RBI Escalation Matrix"
										}),
										jsx("h3", {
											className: "mt-2 text-xl font-bold text-ink",
											children: "Grievance Officer"
										}),
										jsx("p", {
											className: "mt-1 text-xs font-bold text-teal-800",
											children: ""
										}),
										jsxs("div", {
											className: "mt-3 space-y-1 text-xs",
											children: [
												jsxs("p", {
													className: "text-muted-foreground",
													children: [
														"Phone: ",
														jsx("a", {
															href: "tel:+918178551318",
															className: "font-mono font-bold text-ink hover:underline",
															children: "+91 81785 51318"
														})
													]
												}),
												jsxs("p", {
													className: "text-muted-foreground",
													children: [
														"Email: ",
														jsx("a", {
															href: "mailto:support@friendlysalary.com",
															className: "font-bold text-ink hover:underline break-all",
															children: "support@friendlysalary.com"
														})
													]
												})
											]
										}),
										jsx("p", {
											className: "mt-2 text-xs text-muted-foreground",
											children: "Designated nodal authority for unresolved issues and regulatory compliance."
										})
									]
								}),
								jsx("a", {
									href: "mailto:support@friendlysalary.com",
									className: "mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-900 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-950 transition-colors shadow-xs",
									children: "Contact Grievance Officer →"
								})
							]
						}),

						/* Card 4: Office Location */
						jsxs("div", {
							className: "card-lift flex flex-col justify-between rounded-3xl border border-border bg-card p-6 shadow-sm hover:border-primary/40 hover:shadow-md transition-all",
							children: [
								jsxs("div", {
									children: [
										jsx("div", {
											className: "flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 border border-amber-200",
											children: ''' + building_svg_jsx + '''
										}),
										jsx("span", {
											className: "mt-4 inline-block text-[11px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-md",
											children: "Registered Office"
										}),
										jsx("h3", {
											className: "mt-2 text-xl font-bold text-ink",
											children: "Operating Location"
										}),
										jsx("p", {
											className: "mt-1 text-xs text-muted-foreground",
											children: "Pan-India Digital Lending Platform"
										}),
										jsx("p", {
											className: "mt-4 text-sm font-bold text-ink",
											children: "Friendly Salary, Delhi NCR, India"
										}),
										jsx("p", {
											className: "mt-1 text-xs text-muted-foreground",
											children: "Serving salaried borrowers digitally with RBI-registered NBFC partners."
										})
									]
								}),
								jsx("a", {
									href: "/about",
									className: "mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-sand px-4 py-2.5 text-xs font-bold text-ink hover:bg-muted transition-colors shadow-xs",
									children: "Learn About Us →"
								})
							]
						})
					]
				})
			}),

			/* Grievance Redressal Escalation Matrix Box */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 pb-16",
				children: jsxs("div", {
					className: "rounded-3xl border border-border bg-card p-8 sm:p-10 shadow-sm",
					children: [
						jsxs("div", {
							className: "max-w-3xl",
							children: [
								jsx("span", {
									className: "text-xs font-bold uppercase tracking-wider text-primary",
									children: "Consumer Protection & Fair Practice Standards"
								}),
								jsx("h2", {
									className: "mt-2 text-2xl sm:text-3xl font-bold text-ink",
									children: "3-Step Grievance Escalation Mechanism"
								}),
								jsx("p", {
									className: "mt-2 text-sm text-muted-foreground leading-relaxed",
									children: "Friendly Salary follows an institutional grievance redressal process in accordance with Reserve Bank of India (RBI) Digital Lending Guidelines."
								})
							]
						}),
						jsxs("div", {
							className: "mt-8 grid gap-6 md:grid-cols-3",
							children: [
								/* Step 1 */
								jsxs("div", {
									className: "rounded-2xl border border-border/80 bg-sand/60 p-6",
									children: [
										jsxs("div", {
											className: "flex items-center gap-3",
											children: [
												jsx("span", {
													className: "flex h-8 w-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground",
													children: "1"
												}),
												jsx("h3", {
													className: "font-bold text-ink",
													children: "Level 1: Customer Support"
												})
											]
										}),
										jsx("p", {
											className: "mt-3 text-xs leading-relaxed text-muted-foreground",
											children: "Contact our customer helpline or email desk with your registered phone and loan application reference."
										}),
										jsxs("div", {
											className: "mt-4 space-y-1.5 text-xs",
											children: [
												jsxs("p", {
													className: "font-semibold text-ink",
													children: ["📞 Phone: ", jsx("a", { href: "tel:+917669100120", className: "text-primary hover:underline", children: "+91 76691 00120" })]
												}),
												jsxs("p", {
													className: "font-semibold text-ink",
													children: ["✉️ Email: ", jsx("a", { href: "mailto:support@friendlysalary.com", className: "text-primary hover:underline", children: "support@friendlysalary.com" })]
												}),
												jsx("p", {
													className: "text-[11px] text-teal-800 font-bold mt-2",
													children: "Resolution: Within 24 to 48 business hours"
												})
											]
										})
									]
								}),

								/* Step 2 */
								jsxs("div", {
									className: "rounded-2xl border-2 border-teal-600/30 bg-teal-50/50 p-6",
									children: [
										jsxs("div", {
											className: "flex items-center gap-3",
											children: [
												jsx("span", {
													className: "flex h-8 w-8 items-center justify-center rounded-full bg-teal-800 text-xs font-bold text-white",
													children: "2"
												}),
												jsx("h3", {
													className: "font-bold text-ink",
													children: "Level 2: Grievance Officer"
												})
											]
										}),
										jsx("p", {
											className: "mt-3 text-xs leading-relaxed text-muted-foreground",
											children: "If unresolved or unsatisfactory, escalate directly to our designated Grievance Redressal Officer."
										}),
										jsxs("div", {
											className: "mt-4 space-y-1.5 text-xs",
											children: [
												jsx("p", {
													className: "font-bold text-teal-900",
													children: "Officer: "
												}),
												jsxs("p", {
													className: "font-semibold text-ink",
													children: ["📞 Phone: ", jsx("a", { href: "tel:+918178551318", className: "text-primary hover:underline", children: "+91 81785 51318" })]
												}),
												jsxs("p", {
													className: "font-semibold text-ink",
													children: ["✉️ Email: ", jsx("a", { href: "mailto:support@friendlysalary.com", className: "text-primary hover:underline", children: "support@friendlysalary.com" })]
												}),
												jsx("p", {
													className: "text-[11px] text-teal-800 font-bold mt-2",
													children: "Turnaround: Within 7 working days"
												})
											]
										})
									]
								}),

								/* Step 3 */
								jsxs("div", {
									className: "rounded-2xl border border-border/80 bg-sand/60 p-6",
									children: [
										jsxs("div", {
											className: "flex items-center gap-3",
											children: [
												jsx("span", {
													className: "flex h-8 w-8 items-center justify-center rounded-full bg-slate-700 text-xs font-bold text-white",
													children: "3"
												}),
												jsx("h3", {
													className: "font-bold text-ink",
													children: "Level 3: RBI Escalation"
												})
											]
										}),
										jsx("p", {
											className: "mt-3 text-xs leading-relaxed text-muted-foreground",
											children: "If the complaint remains unresolved for more than 30 days, borrowers may approach the RBI CMS Portal."
										}),
										jsxs("div", {
											className: "mt-4 space-y-1.5 text-xs",
											children: [
												jsxs("p", {
													className: "font-semibold text-ink",
													children: ["🌐 Portal: ", jsx("a", { href: "https://cms.rbi.org.in", target: "_blank", rel: "noreferrer", className: "text-primary hover:underline", children: "cms.rbi.org.in" })]
												}),
												jsx("p", {
													className: "text-muted-foreground",
													children: "Reserve Bank - Integrated Ombudsman Scheme"
												})
											]
										})
									]
								})
							]
						}),

						/* Anti-fraud banner */
						jsxs("div", {
							className: "mt-8 flex flex-col sm:flex-row items-start sm:items-center gap-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 p-5",
							children: [
								jsx("span", { className: "text-2xl", children: "🛡️" }),
								jsxs("div", {
									className: "text-xs sm:text-sm text-ink/80 leading-relaxed",
									children: [
										jsx("strong", { className: "text-amber-950 font-bold", children: "Anti-Fraud Caution: " }),
										"Friendly Salary and its partner NBFCs never ask for security deposits, processing fees via personal accounts, OTPs, or passwords. All loan disbursements and repayments happen strictly via our official platform channels."
									]
								})
							]
						})
					]
				})
			}),

			/* Bottom Action CTA */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 pb-20",
				children: jsxs("div", {
					className: "overflow-hidden rounded-3xl bg-gradient-to-r from-[#042f2e] via-[#064e43] to-[#042f2e] p-8 sm:p-12 text-center text-white shadow-xl",
					children: [
						jsx("h2", {
							className: "text-2xl sm:text-3xl font-extrabold",
							children: "Need an Instant Salary Advance?"
						}),
						jsx("p", {
							className: "mx-auto mt-3 max-w-xl text-sm sm:text-base text-white/80",
							children: "Get quick emergency cash from ₹10,000 to ₹2,00,000 disbursed directly into your bank account in minutes."
						}),
						jsxs("div", {
							className: "mt-6 flex flex-wrap items-center justify-center gap-4",
							children: [
								jsx("a", {
									href: "/apply",
									className: "btn-saffron rounded-full px-8 py-3 text-sm font-bold shadow-lg transition-transform hover:-translate-y-0.5",
									children: "Apply for Loan Now →"
								}),
								jsx("a", {
									href: "/repay",
									className: "inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 bg-white/10 px-7 py-3 text-sm font-bold text-white backdrop-blur-sm hover:bg-white/20 transition-all",
									children: "Quick Repayment"
								})
							]
						})
					]
				})
			})
		]
	});
'''

server_contact_code = f'''let getApiUrl=(p)=>{{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${{base}}${{p.startsWith('/')?p:'/'+p}}`}};
import {{ t as Page }} from "./site-chrome-DiMhfDiY.js";
import {{ jsx, jsxs }} from "react/jsx-runtime";

//#region src/routes/contact.tsx?tsr-split=component
function Contact() {{{jsx_body}}}
//#endregion
export {{ Contact as component }};
'''

client_contact_code = f'''let getApiUrl=(p)=>{{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${{base}}${{p.startsWith('/')?p:'/'+p}}`}};
import{{i as e}}from"./index-Dx0hAz04.js";import{{t as Page}}from"./site-chrome-BOdvynTU.js";
var n=e(),jsx=n.jsx,jsxs=n.jsxs;
function r(){{{jsx_body}}}
export{{r as component}};
'''

server_path = os.path.join(base_dir, r"frontend\build\dist\server\assets\contact-CND32klH.js")
client_path = os.path.join(base_dir, r"frontend\build\dist\client\assets\contact-D3uZWe28.js")

with open(server_path, "w", encoding="utf-8") as f:
    f.write(server_contact_code)

with open(client_path, "w", encoding="utf-8") as f:
    f.write(client_contact_code)

print("Generated modern Contact Us page for both server and client sharing identical JSX structure!")
