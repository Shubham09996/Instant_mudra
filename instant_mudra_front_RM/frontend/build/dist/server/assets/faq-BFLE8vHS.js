let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { jsx, jsxs } from "react/jsx-runtime";

function Faq() {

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
								"Clear Answers & Transparent Borrowing"
							]
						}),
						jsx("h1", {
							className: "mt-5 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-6xl",
							children: "Frequently Asked Questions"
						}),
						jsx("p", {
							className: "mx-auto mt-4 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed",
							children: "Everything you need to know about our digital salary advance, 1% daily ROI, instant e-KYC, direct disbursals, and safe repayment."
						})
					]
				})
			}),

			/* FAQ Accordion Section */
			jsx("section", {
				className: "mx-auto max-w-4xl px-5 py-12 sm:py-16",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						[
							"Who is eligible to apply for a Friendly Salary loan?",
							"Friendly Salary loans are exclusively available for salaried professionals with no age limit. You must be an Indian citizen with a minimum net monthly salary of ₹70,000 credited directly into your bank account, along with a valid PAN and an Aadhaar linked to your mobile number for instant paperless e-KYC. Only salaried individuals can apply."
						],
						[
							"How much can I borrow and what is the tenure?",
							"You can apply for short-term personal loans from ₹10,000 up to ₹2,00,000. Loan tenures range from 7 to 45 days, specifically tailored to cover emergency expenses until your next salary date."
						],
						[
							"How is the interest calculated?",
							"Interest is fixed at 1.0% per day on the approved loan principal for the exact number of days you borrow. For example, a ₹25,000 loan for 15 days incurs ₹3,750 in total interest. There are zero compounding or mystery hidden charges."
						],
						[
							"What documents do I need to upload?",
							"Our application is 100% paperless. You only need: 1) PAN Card, 2) Aadhaar (for instant OTP e-KYC verification), and 3) Latest 3 months salary bank statement (PDF or Net Banking fetch)."
						],
						[
							"How long does disbursal take after approval?",
							"Once your digital KYC is verified and you review and e-sign the Key Fact Statement (KFS) and Loan Agreement, funds are disbursed directly into your bank account via instant IMPS within 10 to 15 minutes."
						],
						[
							"Can I prepay or close my loan early?",
							"Yes! You can prepay your loan in full or in part at any time through our verified Repay page. Friendly Salary charges zero prepayment penalty or foreclosure fees."
						],
						[
							"Is Friendly Salary regulated by the RBI?",
							"Friendly Salary operates as an authorized digital lending platform that connects borrowers exclusively with RBI-registered NBFC lending partners, operating in strict compliance with the RBI Digital Lending Directions and Fair Practice Code."
						],
						[
							"How do I reach customer support or escalate a grievance?",
							"Our customer care helpline is +91 76691 00120 (Monday to Sunday: 10:00 AM to 07:00 PM IST) and email is support@friendlysalary.com. Any unresolved complaints may be escalated directly to our designated Grievance Redressal Officer (+91 81785 51318, grievance@friendlysalary.com)."
						]
					].map(([q, a], idx) => jsxs("details", {
						key: idx,
						open: idx === 0,
						className: "group rounded-2xl border border-border bg-card p-5 sm:p-6 transition-all duration-200 hover:border-primary/40 hover:shadow-xs",
						children: [
							jsxs("summary", {
								className: "flex cursor-pointer items-center justify-between gap-4 font-bold text-ink text-base sm:text-lg list-none select-none",
								children: [
									jsx("span", { className: "text-slate-900 group-hover:text-primary transition-colors", children: q }),
									jsx("span", {
										className: "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 group-open:rotate-180 transition-transform text-xs font-bold",
										children: "▼"
									})
								]
							}),
							jsx("p", {
								className: "mt-3.5 text-sm sm:text-base text-muted-foreground leading-relaxed border-t border-border/60 pt-3.5",
								children: a
							})
						]
					}, idx))
				})
			}),

			/* Support Help Box */
			jsx("section", {
				className: "mx-auto max-w-4xl px-5 pb-16",
				children: jsxs("div", {
					className: "rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-sm", style: { backgroundColor: "#f0fdfa", border: "1px solid rgba(13, 148, 136, 0.3)" },
					children: [
						jsxs("div", {
							children: [
								jsx("h3", { className: "text-xl font-bold text-ink", children: "Still have questions?" }),
								jsx("p", { className: "mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed", children: "Our dedicated support team is available Monday to Sunday (10:00 AM – 07:00 PM IST) to help you." })
							]
						}),
						jsxs("div", {
							className: "flex flex-wrap items-center shrink-0", style: { gap: "14px" },
							children: [
								jsxs("a", {
									href: "tel:+917669100120",
									className: "faq-call-btn",
									style: { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "8px", height: "44px", minHeight: "44px", padding: "0 24px", borderRadius: "9999px", background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)", backgroundColor: "#0d9488", color: "#ffffff", fontSize: "13px", fontWeight: "800", textDecoration: "none", boxShadow: "0 4px 14px rgba(13, 148, 136, 0.35)", border: "1px solid rgba(255, 255, 255, 0.25)", cursor: "pointer" },
									children: [
										jsx("svg", { className: "h-4 w-4 shrink-0", style: { width: "16px", height: "16px", color: "#ffffff", stroke: "#ffffff" }, fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" }) }),
										"Call +91 76691 00120"
									]
								}),
								jsx("a", {
									href: "/contact",
									className: "btn-outline-pill", style: { backgroundColor: "#ffffff", color: "#0f766e", border: "2px solid #0d9488" },
									children: "Contact Us →"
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
							children: "Apply for Your Salary Advance Today"
						}),
						jsx("p", {
							className: "mx-auto mt-3 max-w-xl text-sm sm:text-base text-white/90 leading-relaxed", style: { color: "rgba(255, 255, 255, 0.9)" },
							children: "Fast paperless loan approval from ₹10,000 to ₹2,00,000. Funds transferred directly to your bank account."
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
									children: "Calculate EMI & ROI"
								})
							]
						})
					]
				})
			})
		]
	});

}

export { Faq as component };
