let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { jsx, jsxs } from "react/jsx-runtime";

//#region src/routes/contact.tsx?tsr-split=component
function Contact() {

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

			/* Contact Cards Grid: 3 Clean Columns (Office card removed per user request) */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 py-12 sm:py-16",
				children: jsxs("div", {
					className: "grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8",
					children: [
						/* Card 1: Customer Care Phone & Email */
						jsxs("div", {
							className: "card-lift flex flex-col justify-between rounded-3xl border border-border bg-card p-7 shadow-sm hover:border-primary/40 hover:shadow-md transition-all",
							children: [
								jsxs("div", {
									children: [
										jsx("div", {
											className: "flex h-13 w-13 items-center justify-center rounded-2xl bg-teal-50 text-primary border border-teal-100",
											children: jsx("svg", { className: "h-6 w-6", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" }) })
										}),
										jsx("span", {
											className: "mt-5 inline-block text-[11px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2.5 py-0.5 rounded-md",
											children: "Primary Helpline"
										}),
										jsx("h3", {
											className: "mt-2.5 text-2xl font-bold text-ink",
											children: "Customer Care"
										}),
										jsx("p", {
											className: "mt-1.5 text-xs text-muted-foreground",
											children: "Monday to Sunday: 10:00 AM to 07:00 PM IST"
										}),
										jsxs("div", {
											className: "mt-5 space-y-2 text-sm",
											children: [
												jsxs("p", {
													className: "flex items-center gap-2 font-bold text-ink",
													children: [
														"📞 Phone: ",
														jsx("a", {
															href: "tel:+917669100120",
															className: "text-primary hover:underline",
															children: "+91 76691 00120"
														})
													]
												}),
												jsxs("p", {
													className: "flex items-start gap-2 text-xs font-semibold text-ink/85",
													children: [
														"📍 Address: ",
														jsx("span", {
															className: "font-semibold text-ink",
															children: "K-388A Gali No. 8C, Mahipalpur, New Delhi - 110037"
														})
													]
												}),
												jsxs("p", {
													className: "flex items-center gap-2 font-bold text-ink",
													children: [
														"✉️ Mail: ",
														jsx("a", {
															href: "mailto:support@friendlysalary.com",
															className: "text-primary hover:underline",
															children: "support@friendlysalary.com"
														})
													]
												})
											]
										}),
										jsx("p", {
											className: "mt-3 text-xs text-muted-foreground",
											children: "For fast loan enquiries, KYC assistance, and verification updates."
										})
									]
								}),
								jsx("a", {
									href: "tel:+917669100120",
									className: "mt-7 btn-contact-care", style: { background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)", backgroundColor: "#0d9488", color: "#ffffff", border: "1px solid rgba(255,255,255,0.25)" },
									children: "Call Customer Care Now →"
								})
							]
						}),

						/* Card 2: Nodal Officer */
						jsxs("div", {
							className: "card-lift flex flex-col justify-between rounded-3xl border border-border bg-card p-7 shadow-sm hover:border-primary/40 hover:shadow-md transition-all",
							children: [
								jsxs("div", {
									children: [
										jsx("div", {
											className: "flex h-13 w-13 items-center justify-center rounded-2xl bg-teal-50 text-primary border border-teal-100",
											children: jsx("svg", { className: "h-6 w-6", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" }) })
										}),
										jsx("span", {
											className: "mt-5 inline-block text-[11px] font-bold uppercase tracking-wider text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md",
											children: "Escalation Level 1"
										}),
										jsx("h3", {
											className: "mt-2.5 text-2xl font-bold text-ink",
											children: "Nodal Officer"
										}),
										jsx("p", {
											className: "mt-1.5 text-xs text-muted-foreground",
											children: "Nodal Support"
										}),
										jsxs("div", {
											className: "mt-5 space-y-2 text-sm",
											children: [
												jsxs("p", {
													className: "font-semibold text-ink",
													children: [
														"Email: ",
														jsx("a", {
															href: "mailto:support@friendlysalary.com",
															className: "text-primary hover:underline",
															children: "support@friendlysalary.com"
														})
													]
												})
											]
										}),
										jsx("p", {
											className: "mt-3 text-xs text-muted-foreground",
											children: "For escalations where customer care support did not resolve your issue."
										})
									]
								}),
								jsx("a", {
									href: "mailto:support@friendlysalary.com",
									className: "mt-7 btn-contact-nodal", style: { background: "linear-gradient(135deg, #115e59 0%, #134e4a 100%)", backgroundColor: "#115e59", color: "#ffffff", border: "1px solid rgba(255,255,255,0.25)" },
									children: "Email Nodal Officer →"
								})
							]
						}),

						/* Card 3: Grievance Redressal Officer */
						jsxs("div", {
							className: "card-lift flex flex-col justify-between rounded-3xl border-2 border-teal-500/40 bg-teal-50/20 p-7 shadow-sm hover:border-teal-500 hover:shadow-md transition-all",
							children: [
								jsxs("div", {
									children: [
										jsx("div", {
											className: "flex h-13 w-13 items-center justify-center rounded-2xl text-white", style: { backgroundColor: "#115e59", color: "#ffffff", border: "1px solid #134e4a" },
											children: jsx("svg", { className: "h-6 w-6", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" }) })
										}),
										jsx("span", {
											className: "mt-5 inline-block text-[11px] font-bold uppercase tracking-wider text-teal-900 bg-teal-100 px-2.5 py-0.5 rounded-md",
											children: "Regulatory Compliance"
										}),
										jsx("h3", {
											className: "mt-2.5 text-2xl font-bold text-ink",
											children: "Grievance Officer"
										}),
										jsx("p", {
											className: "mt-1.5 text-xs text-muted-foreground",
											children: "Official Grievance Redressal Authority"
										}),
										jsxs("div", {
											className: "mt-5 space-y-2 text-sm",
											children: [
												jsxs("p", {
													className: "font-semibold text-ink",
													children: [
														"📞 Phone: ",
														jsx("a", {
															href: "tel:+918178551318",
															className: "text-primary hover:underline",
															children: "+91 81785 51318"
														})
													]
												}),
												jsxs("p", {
													className: "flex items-start gap-2 text-xs font-semibold text-ink/85",
													children: [
														"📍 Office: ",
														jsx("span", {
															className: "font-semibold text-ink",
															children: "K-388A Gali No. 8C, Mahipalpur, New Delhi - 110037"
														})
													]
												}),
												jsxs("p", {
													className: "font-semibold text-ink",
													children: [
														"✉️ Email: ",
														jsx("a", {
															href: "mailto:grievance@friendlysalary.com",
															className: "text-primary hover:underline",
															children: "grievance@friendlysalary.com"
														})
													]
												})
											]
										}),
										jsx("p", {
											className: "mt-3 text-xs text-muted-foreground",
											children: "Designated nodal authority for unresolved complaints and regulatory matters."
										})
									]
								}),
								jsx("a", {
									href: "mailto:support@friendlysalary.com",
									className: "mt-7 btn-contact-grievance", style: { background: "linear-gradient(135deg, #134e4a 0%, #042f2e 100%)", backgroundColor: "#134e4a", color: "#ffffff", border: "1px solid rgba(255,255,255,0.25)" },
									children: "Contact Grievance Officer →"
								})
							]
						})
					]
				})
			}),

			/* Social Media Channels Section */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 pb-12",
				children: jsxs("div", {
					className: "rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm", style: { background: "linear-gradient(135deg, #f0fdfa 0%, #ecfdf5 50%, #f0fdfa 100%)", border: "1px solid rgba(13, 148, 136, 0.25)" },
					children: [
						jsxs("div", {
							className: "text-center md:text-left",
							children: [
								jsx("span", {
									className: "inline-block text-[11px] font-bold uppercase tracking-widest text-teal-800",
									children: "Official Social Handles"
								}),
								jsx("h3", {
									className: "mt-1 text-xl sm:text-2xl font-extrabold text-ink tracking-tight",
									children: "Connect With Friendly Salary on Social Media"
								}),
								jsx("p", {
									className: "mt-1.5 text-xs sm:text-sm text-muted-foreground max-w-xl",
									children: "Follow our official verified pages for daily financial tips, loan updates, customer alerts, and exclusive announcements."
								})
							]
						}),
						jsxs("div", {
							className: "flex flex-wrap items-center justify-center gap-3.5 shrink-0",
							children: [
								jsxs("a", {
									href: "https://www.instagram.com/friendlysalary3570/",
									target: "_blank",
									rel: "noopener noreferrer",
									className: "btn-instagram",
									style: { background: "linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)", backgroundColor: "#dc2743", color: "#ffffff", height: "44px", minHeight: "44px", padding: "0 22px", borderRadius: "9999px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "10px", boxShadow: "0 4px 14px rgba(220, 39, 67, 0.35)", textDecoration: "none", fontWeight: 800 },
									children: [
										jsx("svg", {
											className: "w-5 h-5 fill-current shrink-0",
											style: { width: "20px", height: "20px", minWidth: "20px", minHeight: "20px", flexShrink: 0 },
											viewBox: "0 0 24 24",
											children: jsx("path", {
												d: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"
											})
										}),
										"Instagram (@friendlysalary3570)"
									]
								}),
								jsxs("a", {
									href: "https://www.facebook.com/FriendlySalary",
									target: "_blank",
									rel: "noopener noreferrer",
									className: "btn-facebook",
									style: { background: "#1877F2", backgroundColor: "#1877F2", color: "#ffffff", height: "44px", minHeight: "44px", padding: "0 22px", borderRadius: "9999px", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "10px", boxShadow: "0 4px 14px rgba(24, 119, 242, 0.35)", textDecoration: "none", fontWeight: 800 },
									children: [
										jsx("svg", {
											className: "w-5 h-5 fill-current shrink-0",
											style: { width: "20px", height: "20px", minWidth: "20px", minHeight: "20px", flexShrink: 0 },
											viewBox: "0 0 24 24",
											children: jsx("path", {
												d: "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
											})
										}),
										"Facebook (@FriendlySalary)"
									]
								})
							]
						})
					]
				})
			}),

			/* Grievance Redressal Escalation Matrix Box: 2 Clean Levels (Level 3 removed per user request) */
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
									children: "Grievance Escalation Process"
								}),
								jsx("p", {
									className: "mt-3 text-sm text-muted-foreground leading-relaxed",
									children: "Borrowers may follow this structured 2-step escalation pathway for any service feedback, query, or unresolved complaint."
								})
							]
						}),

						/* 2-Step Grid */
						jsxs("div", {
							className: "mt-8 grid grid-cols-1 md:grid-cols-2 gap-6",
							children: [
								/* Step 1 */
								jsxs("div", {
									className: "rounded-2xl border border-border/80 bg-sand/60 p-6",
									children: [
										jsxs("div", {
											className: "flex items-center gap-3",
											children: [
												jsx("span", {
													className: "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white", style: { backgroundColor: "#0d9488", color: "#ffffff" },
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
											children: "Contact our customer support team with your registered phone number, loan ID, and query details."
										}),
										jsxs("div", {
											className: "mt-4 space-y-1.5 text-xs",
											children: [
												jsxs("p", {
													className: "font-semibold text-ink",
													children: ["📞 Helpline: ", jsx("a", { href: "tel:+917669100120", className: "text-primary hover:underline", children: "+91 76691 00120" })]
												}),
												jsxs("p", {
													className: "flex items-start gap-1.5 text-xs font-medium text-ink/80",
													children: ["📍 Address: ", jsx("span", { className: "font-semibold text-ink", children: "K-388A Gali No. 8C, Mahipalpur, New Delhi - 110037" })]
												}),
												jsxs("p", {
													className: "font-semibold text-ink",
													children: ["✉️ Email: ", jsx("a", { href: "mailto:grievance@friendlysalary.com", className: "text-primary hover:underline", children: "grievance@friendlysalary.com" })]
												}),
												jsx("p", {
													className: "text-[11px] text-teal-800 font-bold mt-2",
													children: "Turnaround: Within 24 to 48 business hours"
												})
											]
										})
									]
								}),

								/* Step 2 */
								jsxs("div", {
									className: "rounded-2xl border border-teal-500/40 bg-teal-50/30 p-6",
									children: [
										jsxs("div", {
											className: "flex items-center gap-3",
											children: [
												jsx("span", {
													className: "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white", style: { backgroundColor: "#115e59", color: "#ffffff" },
													children: "2"
												}),
												jsx("h3", {
													className: "font-bold text-ink",
													children: "Level 2: Grievance Redressal Officer"
												})
											]
										}),
										jsx("p", {
											className: "mt-3 text-xs leading-relaxed text-muted-foreground",
											children: "If your concern remains unresolved after Level 1, escalate directly to our Grievance Officer with previous ticket details."
										}),
										jsxs("div", {
											className: "mt-4 space-y-1.5 text-xs",
											children: [
												jsxs("p", {
													className: "font-semibold text-ink",
													children: ["📞 Phone: ", jsx("a", { href: "tel:+918178551318", className: "text-primary hover:underline", children: "+91 81785 51318" })]
												}),
												jsxs("p", {
													className: "flex items-start gap-1.5 text-xs font-medium text-ink/80",
													children: ["📍 Office: ", jsx("span", { className: "font-semibold text-ink", children: "K-388A Gali No. 8C, Mahipalpur, New Delhi - 110037" })]
												}),
												jsxs("p", {
													className: "font-semibold text-ink",
													children: ["✉️ Email: ", jsx("a", { href: "mailto:grievance@friendlysalary.com", className: "text-primary hover:underline", children: "grievance@friendlysalary.com" })]
												}),
												jsx("p", {
													className: "text-[11px] text-teal-800 font-bold mt-2",
													children: "Turnaround: Within 7 working days"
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
					className: "fintech-cta-banner overflow-hidden rounded-3xl p-8 sm:p-12 text-center text-white shadow-xl", style: { background: "linear-gradient(135deg, #042f2e 0%, #064e43 50%, #042f2e 100%)", backgroundColor: "#042f2e", color: "#ffffff" },
					children: [
						jsx("h2", {
							className: "text-2xl sm:text-3xl font-extrabold text-white", style: { color: "#ffffff" },
							children: "Need an Instant Salary Advance?"
						}),
						jsx("p", {
							className: "mx-auto mt-3 max-w-xl text-sm sm:text-base text-white/90 leading-relaxed", style: { color: "rgba(255, 255, 255, 0.9)" },
							children: "Get quick emergency cash from ₹10,000 to ₹2,00,000 disbursed directly into your bank account in minutes."
						}),
						jsxs("div", {
							className: "mt-6 flex flex-wrap items-center justify-center gap-4",
							children: [
								jsx("a", {
									href: "/apply",
									className: "btn-saffron rounded-full px-8 py-3.5 text-sm font-bold shadow-lg transition-transform hover:-translate-y-0.5",
									children: "Apply for Loan Now →"
								}),
								jsx("a", {
									href: "/repay",
									className: "btn-secondary-cta", style: { background: "linear-gradient(135deg, #059669 0%, #047857 100%)", backgroundColor: "#059669", color: "#ffffff", border: "2px solid #34d399" },
									children: "Quick Repayment"
								})
							]
						})
					]
				})
			})
		]
	});

}
//#endregion
export { Contact as component };
