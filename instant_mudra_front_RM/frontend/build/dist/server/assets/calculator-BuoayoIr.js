let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { t as EmiCalculator } from "./emi-calculator-BSEuRXxO.js";
import { jsx, jsxs } from "react/jsx-runtime";

function CalculatorPage() {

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
								"Instant Loan & Repayment Estimator"
							]
						}),
						jsx("h1", {
							className: "mt-5 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-6xl",
							children: "Calculate Your Loan & Repayment"
						}),
						jsx("p", {
							className: "mx-auto mt-4 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed",
							children: "See your exact daily ROI, 10% processing fee, net disbursal amount and total payable before starting your paperless application."
						})
					]
				})
			}),

			/* Main Content */
			jsxs("main", {
				className: "mx-auto max-w-6xl px-5 py-12 sm:py-16",
				children: [
					/* Top 3 Metric Cards */
					jsx("div", {
						className: "mb-10 grid gap-5 sm:grid-cols-3",
						children: [
							["Daily ROI", "Fixed 1% per day", "Simple, predictable daily calculation"],
							["Loan Range", "₹10,000 to ₹2,00,000", "Instant credit based on monthly salary"],
							["Flexible Tenure", "7 to 45 days", "Aligned to your salary schedule"]
						].map(([label, val, sub]) => jsxs("div", {
							className: "rounded-2xl border border-border bg-card p-6 shadow-sm hover:border-primary/40 hover:shadow-md transition-all",
							children: [
								jsx("p", { className: "text-xs font-bold uppercase tracking-[0.14em] text-primary", children: label }),
								jsx("p", { className: "mt-2 font-display text-2xl font-extrabold text-ink", children: val }),
								jsx("p", { className: "mt-1 text-xs text-muted-foreground", children: sub })
							]
						}, label))
					}),

					/* Interactive Calculator */
					jsx(EmiCalculator, {}),

					/* Illustrative Repayment Table */
					jsx("section", {
						className: "mt-14 overflow-hidden rounded-3xl border border-border bg-card shadow-sm",
						children: jsxs("div", {
							className: "p-6 sm:p-8",
							children: [
								jsx("h3", {
									className: "text-xl sm:text-2xl font-bold text-ink",
									children: "Illustrative Repayment Table"
								}),
								jsx("p", {
									className: "mt-1 text-xs sm:text-sm text-muted-foreground",
									children: "Calculated at fixed 1% daily interest and 10% processing fee (+18% GST on fee)."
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
														jsx("th", { className: "px-4 py-3.5", children: "Loan Amount" }),
														jsx("th", { className: "px-4 py-3.5", children: "Tenure" }),
														jsx("th", { className: "px-4 py-3.5", children: "Fee & GST" }),
														jsx("th", { className: "px-4 py-3.5", children: "Net Disbursal" }),
														jsx("th", { className: "px-4 py-3.5", children: "Interest (1%/d)" }),
														jsx("th", { className: "px-4 py-3.5 text-right font-black text-primary", children: "Total Payable" })
													]
												})
											}),
											jsx("tbody", {
												className: "divide-y divide-border/60",
												children: [
													["₹25,000", "15 days", "₹2,950", "₹22,050", "₹3,750", "₹28,750"],
													["₹25,000", "30 days", "₹2,950", "₹22,050", "₹7,500", "₹32,500"],
													["₹50,000", "15 days", "₹5,900", "₹44,100", "₹7,500", "₹57,500"],
													["₹50,000", "30 days", "₹5,900", "₹44,100", "₹15,000", "₹65,000"],
													["₹1,00,000", "30 days", "₹11,800", "₹88,200", "₹30,000", "₹1,30,000"],
													["₹1,00,000", "45 days", "₹11,800", "₹88,200", "₹45,000", "₹1,45,000"]
												].map(([amt, ten, fee, disb, int, tot], idx) => jsxs("tr", {
													className: idx % 2 === 0 ? "bg-white" : "bg-slate-50/40",
													children: [
														jsx("td", { className: "px-4 py-3 font-bold text-ink", children: amt }),
														jsx("td", { className: "px-4 py-3 text-muted-foreground", children: ten }),
														jsx("td", { className: "px-4 py-3 text-muted-foreground", children: fee }),
														jsx("td", { className: "px-4 py-3 font-semibold text-emerald-700", children: disb }),
														jsx("td", { className: "px-4 py-3 text-muted-foreground", children: int }),
														jsx("td", { className: "px-4 py-3 text-right font-extrabold text-primary", children: tot })
													]
												}, idx))
											})
										]
									})
								})
							]
						})
					}),

					/* Regulatory & Transparency Notes */
					jsx("section", {
						className: "mt-10 grid gap-5 rounded-3xl bg-teal-50/40 border border-teal-200/60 p-7 sm:p-9 sm:grid-cols-3",
						children: [
							"Interest is calculated at 1% of the principal for each active borrowing day.",
							"A 10% processing fee plus 18% GST on that fee is deducted before bank account credit.",
							"Every offer includes an approved Key Fact Statement (KFS) from our RBI-registered NBFC partner."
						].map((note, idx) => jsxs("div", {
							className: "flex gap-3 text-sm leading-relaxed text-slate-700",
							children: [
								jsx("span", { className: "text-primary font-bold shrink-0", children: "✓" }),
								note
							]
						}, idx))
					})
				]
			})
		]
	});

}

export { CalculatorPage as component };
