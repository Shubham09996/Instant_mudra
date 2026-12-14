let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { jsx, jsxs } from "react/jsx-runtime";

function RatesTerms() {

	return jsxs(Page, {
		children: [
			/* Hero Section */
			jsx("section", {
				className: "relative overflow-hidden bg-gradient-to-b from-teal-950/10 via-sand/40 to-transparent py-14 sm:py-20 border-b border-border/40",
				children: jsxs("div", {
					className: "mx-auto max-w-5xl px-5 text-center",
					children: [
						jsxs("div", {
							className: "inline-flex items-center gap-2 rounded-full border border-teal-500/30 bg-teal-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-teal-800",
							children: [
								jsx("span", { className: "h-2 w-2 rounded-full bg-teal-500 animate-pulse" }),
								"Fair Practice & Digital Lending Guidelines"
							]
						}),
						jsx("h1", {
							className: "mt-5 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-6xl",
							children: "Rates, Terms & Charges"
						}),
						jsx("p", {
							className: "mx-auto mt-4 max-w-3xl text-base sm:text-lg text-muted-foreground leading-relaxed",
							children: "100% upfront clarity on loan interest, fee structures, eligibility criteria, and repayment terms in accordance with RBI Digital Lending Directions."
						})
					]
				})
			}),

			/* Core Parameters Grid */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 py-12 sm:py-16",
				children: jsxs("div", {
					className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6",
					children: [
						["Loan Range", "₹10,000 – ₹2,00,000", "Based on monthly salary and verified credit profile", "₹"],
						["Repayment Tenure", "7 to 45 Days", "Flexible repayment tenure aligned to your next salary date", "📅"],
						["Interest Rate", "Fixed 1.0% / Day", "Transparent simple daily calculation on borrowed amount", "%"],
						["Processing Fee", "10% (+18% GST)", "One-time deduction before disbursal, zero hidden extras", "⚡"]
					].map(([title, val, desc, icon], idx) => jsxs("div", {
						className: "rounded-3xl border border-border bg-card p-6 shadow-sm hover:border-primary/40 hover:shadow-md transition-all flex flex-col justify-between",
						children: [
							jsx("div", {
								children: [
									jsx("div", { className: "flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-primary font-bold text-lg border border-teal-100", children: icon }),
									jsx("span", { className: "mt-4 inline-block text-[11px] font-bold uppercase tracking-wider text-primary", children: title }),
									jsx("p", { className: "mt-1.5 font-display text-2xl font-black text-ink", children: val }),
									jsx("p", { className: "mt-2 text-xs text-muted-foreground leading-relaxed", children: desc })
								]
							})
						]
					}, idx))
				})
			}),

			/* Illustrative Loan Breakdown */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 pb-16",
				children: jsxs("div", {
					className: "overflow-hidden rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-sm",
					children: [
						jsx("h2", {
							className: "text-2xl sm:text-3xl font-extrabold text-ink tracking-tight",
							children: "Illustrative Repayment Schedules"
						}),
						jsx("p", {
							className: "mt-2 text-xs sm:text-sm text-muted-foreground max-w-3xl",
							children: "Here is an exact breakdown of illustrative loans showing net amount credited into your bank account and final amount repayable."
						}),
						jsx("div", {
							className: "mt-6 overflow-x-auto",
							children: jsxs("table", {
								className: "w-full text-left text-sm",
								children: [
									jsx("thead", {
										className: "border-b border-border bg-slate-50/80 text-xs font-bold uppercase tracking-wider text-slate-700",
										children: jsxs("tr", {
											children: [
												jsx("th", { className: "px-4 py-3.5", children: "Loan Principal" }),
												jsx("th", { className: "px-4 py-3.5", children: "Tenure" }),
												jsx("th", { className: "px-4 py-3.5", children: "Proc. Fee (10%)" }),
												jsx("th", { className: "px-4 py-3.5", children: "GST (18%)" }),
												jsx("th", { className: "px-4 py-3.5 font-bold text-emerald-700", children: "Net Disbursed" }),
												jsx("th", { className: "px-4 py-3.5", children: "Total Interest" }),
												jsx("th", { className: "px-4 py-3.5 text-right font-black text-primary", children: "Total Payable" })
											]
										})
									}),
									jsx("tbody", {
										className: "divide-y divide-border/60",
										children: [
											["₹20,000", "15 days", "₹2,000", "₹360", "₹17,640", "₹3,000", "₹23,000"],
											["₹30,000", "30 days", "₹3,000", "₹540", "₹26,460", "₹9,000", "₹39,000"],
											["₹50,000", "30 days", "₹5,000", "₹900", "₹44,100", "₹15,000", "₹65,000"],
											["₹75,000", "30 days", "₹7,500", "₹1,350", "₹66,150", "₹22,500", "₹97,500"],
											["₹1,00,000", "45 days", "₹10,000", "₹1,800", "₹88,200", "₹45,000", "₹1,45,000"]
										].map(([amt, ten, fee, gst, disb, int, tot], idx) => jsxs("tr", {
											className: idx % 2 === 0 ? "bg-white" : "bg-slate-50/40",
											children: [
												jsx("td", { className: "px-4 py-3.5 font-bold text-ink", children: amt }),
												jsx("td", { className: "px-4 py-3.5 text-muted-foreground", children: ten }),
												jsx("td", { className: "px-4 py-3.5 text-muted-foreground", children: fee }),
												jsx("td", { className: "px-4 py-3.5 text-muted-foreground", children: gst }),
												jsx("td", { className: "px-4 py-3.5 font-bold text-emerald-700", children: disb }),
												jsx("td", { className: "px-4 py-3.5 text-muted-foreground", children: int }),
												jsx("td", { className: "px-4 py-3.5 text-right font-black text-primary text-base", children: tot })
											]
										}, idx))
									})
								]
							})
						})
					]
				})
			}),

			/* Eligibility Criteria Section */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 pb-16",
				children: jsxs("div", {
					className: "rounded-3xl border border-border bg-slate-50/50 p-8 sm:p-10",
					children: [
						jsx("span", {
							className: "text-xs font-bold uppercase tracking-wider text-primary",
							children: "WHO CAN APPLY"
						}),
						jsx("h2", {
							className: "mt-2 text-2xl sm:text-3xl font-extrabold text-ink tracking-tight",
							children: "Eligibility & Mandatory Documentation"
						}),
						jsx("div", {
							className: "mt-8 grid grid-cols-1 md:grid-cols-4 gap-6",
							children: [
								["Citizenship & Age", "Must be an Indian citizen with valid identity proof (PAN & Aadhaar). No age limit to apply."],
								["Salaried Income (Min ₹70k)", "Minimum monthly net in-hand salary of ₹70,000 credited directly into your bank account. Strictly for salaried individuals only."],
								["Digital Verification", "Aadhaar linked to your active mobile number for paperless OTP-based e-KYC and PAN."],
								["Active Bank Account", "Active savings account with Net Banking or Debit Card to set up automated repayment."]
							].map(([heading, detail], i) => jsxs("div", {
								className: "rounded-2xl border border-border bg-white p-5 shadow-xs",
								children: [
									jsx("span", { className: "flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-black text-primary", children: i + 1 }),
									jsx("h4", { className: "mt-3 font-bold text-ink text-sm", children: heading }),
									jsx("p", { className: "mt-1.5 text-xs text-muted-foreground leading-relaxed", children: detail })
								]
							}, i))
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
							children: "Clear, Honest, Digital Borrowing"
						}),
						jsx("p", {
							className: "mx-auto mt-3 max-w-xl text-sm sm:text-base text-white/90 leading-relaxed", style: { color: "rgba(255, 255, 255, 0.9)" },
							children: "Apply online in under 4 minutes. 100% paperless e-KYC with funds transferred directly to your bank account."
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
									href: "/calculator",
									className: "btn-secondary-cta", style: { background: "linear-gradient(135deg, #059669 0%, #047857 100%)", backgroundColor: "#059669", color: "#ffffff", border: "2px solid #34d399" },
									children: "Open EMI Calculator"
								})
							]
						})
					]
				})
			})
		]
	});

}

export { RatesTerms as component };
