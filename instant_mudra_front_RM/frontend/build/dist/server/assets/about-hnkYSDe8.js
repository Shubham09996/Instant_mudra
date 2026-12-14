let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { jsx, jsxs } from "react/jsx-runtime";

function About() {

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
								"About Friendly Salary"
							]
						}),
						jsx("h1", {
							className: "mt-5 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-6xl max-w-4xl mx-auto leading-tight",
							children: "Empowering Salaried India with Transparent, Dignified Credit"
						}),
						jsx("p", {
							className: "mx-auto mt-5 max-w-3xl text-base sm:text-lg text-muted-foreground leading-relaxed",
							children: "At Friendly Salary, we understand that emergency expenses, medical bills, education fees, or family obligations can arise before salary day. We provide fast, dependable digital credit from ₹10,000 to ₹2,00,000 with 100% paperless verification in partnership with RBI-registered NBFCs."
						}),
						/* Metric Badges */
						jsx("div", {
							className: "mt-10 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-4xl mx-auto",
							children: [
								["₹80 Cr+", "Total Disbursed"],
								["4.8 / 5.0", "Customer Trust Score"],
								["60 Mins", "Fast Digital Disbursal"],
								["320+ Cities", "Pan-India Coverage"]
							].map(([val, label]) => jsxs("div", {
								className: "rounded-2xl border border-border bg-card p-4 shadow-sm text-center",
								children: [
									jsx("p", { className: "text-2xl sm:text-3xl font-black text-primary font-display", children: val }),
									jsx("p", { className: "mt-1 text-xs font-bold text-muted-foreground uppercase tracking-wider", children: label })
								]
							}, label))
						})
					]
				})
			}),

			/* Mission & Vision Section */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 py-14 sm:py-20",
				children: jsxs("div", {
					className: "grid gap-12 lg:grid-cols-2 items-center",
					children: [
						jsxs("div", {
							className: "space-y-6 text-base sm:text-lg text-slate-600 leading-relaxed font-sans",
							children: [
								jsx("span", {
									className: "font-display inline-block text-xs font-black uppercase tracking-widest text-[#0d9488]",
									children: "OUR MISSION"
								}),
								jsx("h2", {
									className: "font-display text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight",
									children: "Fair, Fast, and Dignified Financial Peace of Mind"
								}),
								jsx("p", {
									children: "We founded Friendly Salary with a single purpose: to give working professionals access to legitimate short-term emergency liquidity without awkward borrowing from friends, extortionate informal lenders, or endless bank branch visits."
								}),
								jsx("p", {
									children: "Our platform partners exclusively with RBI-registered Non-Banking Financial Companies (NBFCs). Every loan offer comes with an upfront Key Fact Statement (KFS) detailing the fixed 1% daily ROI, processing fee, and final repayment schedule with zero hidden charges."
								}),
								jsxs("ul", {
									className: "space-y-3 pt-2 text-sm font-medium text-slate-800 font-sans",
									children: [
										jsxs("li", { className: "flex items-center gap-3", children: [jsx("svg", { className: "h-5 w-5 text-emerald-600 shrink-0", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2.5", d: "M5 13l4 4L19 7" }) }), "Instant Aadhaar e-KYC and digital bank verification"] }),
										jsxs("li", { className: "flex items-center gap-3", children: [jsx("svg", { className: "h-5 w-5 text-emerald-600 shrink-0", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2.5", d: "M5 13l4 4L19 7" }) }), "Fixed 1% daily ROI with flexible tenures from 7 to 45 days"] }),
										jsxs("li", { className: "flex items-center gap-3", children: [jsx("svg", { className: "h-5 w-5 text-emerald-600 shrink-0", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2.5", d: "M5 13l4 4L19 7" }) }), "Direct bank disbursal via IMPS/NEFT within minutes"] }),
										jsxs("li", { className: "flex items-center gap-3", children: [jsx("svg", { className: "h-5 w-5 text-emerald-600 shrink-0", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2.5", d: "M5 13l4 4L19 7" }) }), "Dedicated Nodal & Grievance Redressal Officers for consumer protection"] })
									]
								})
							]
						}),

						/* 4 Core Value Cards */
						jsx("div", {
							className: "grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5",
							children: [
								["Transparency First", "Every rupee is disclosed upfront in your KFS. No prepayment penalties, no mystery costs.", jsx("svg", { className: "h-6 w-6 text-teal-700", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" }) })],
								["100% Digital Speed", "From application to bank account credit in minutes with automated Aadhaar & PAN verification.", jsx("svg", { className: "h-6 w-6 text-amber-600", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M13 10V3L4 14h7v7l9-11h-7z" }) })],
								["Bank-Grade Security", "Your data is protected with 256-bit SSL encryption strictly compliant with RBI guidelines.", jsx("svg", { className: "h-6 w-6 text-teal-700", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" }) })],
								["Customer Respect", "Empathetic communication and strict adherence to the RBI Fair Practice Code.", jsx("svg", { className: "h-6 w-6 text-indigo-600", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" }) })]
							].map(([title, desc, icon]) => jsxs("div", {
								className: "rounded-2xl border border-border bg-card p-6 shadow-sm hover:border-primary/40 hover:shadow-md transition-all",
								children: [
									jsx("div", { className: "flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 border border-teal-100", children: icon }),
									jsx("h3", { className: "font-display mt-4 text-lg font-bold text-slate-900", children: title }),
									jsx("p", { className: "font-sans mt-2 text-xs sm:text-sm text-slate-500 leading-relaxed", children: desc })
								]
							}, title))
						})
					]
				})
			}),

			/* CTA Banner */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 pb-20",
				children: jsxs("div", {
					className: "fintech-cta-banner overflow-hidden rounded-3xl p-8 sm:p-12 text-center text-white shadow-xl", style: { background: "linear-gradient(135deg, #042f2e 0%, #064e43 50%, #042f2e 100%)", backgroundColor: "#042f2e", color: "#ffffff" },
					children: [
						jsx("h2", {
							className: "text-2xl sm:text-4xl font-extrabold text-white", style: { color: "#ffffff" },
							children: "Ready to Experience Friendly Credit?"
						}),
						jsx("p", {
							className: "mx-auto mt-3 max-w-xl text-sm sm:text-base text-white/90 leading-relaxed", style: { color: "rgba(255, 255, 255, 0.9)" },
							children: "Join thousands of salaried Indians who rely on Friendly Salary for urgent personal funds."
						}),
						jsxs("div", {
							className: "mt-7 flex flex-wrap items-center justify-center gap-4",
							children: [
								jsx("a", {
									href: "/apply",
									className: "btn-saffron rounded-full px-8 py-3.5 text-sm font-bold shadow-lg transition-transform hover:-translate-y-0.5",
									children: "Apply for Loan Now →"
								}),
								jsx("a", {
									href: "/calculator",
									className: "btn-secondary-cta", style: { background: "linear-gradient(135deg, #059669 0%, #047857 100%)", backgroundColor: "#059669", color: "#ffffff", border: "2px solid #34d399" },
									children: "Try Loan Calculator"
								})
							]
						})
					]
				})
			})
		]
	});

}

export { About as component };
