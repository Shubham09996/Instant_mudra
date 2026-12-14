let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { t as EmiCalculator } from "./emi-calculator-BSEuRXxO.js";
import { Link } from "@tanstack/react-router";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/routes/loans.tsx?tsr-split=component
var products = [
	{
		t: "Tyohaar Loan",
		range: "₹10,000 – ₹1,00,000",
		tenure: "7 – 45 days",
		rate: "from 15% p.a.",
		d: "For Diwali, Eid, Onam, Durga Pujo, Pongal and Christmas — gifts, sweets, new clothes and pandal contributions."
	},
	{
		t: "Shaadi Loan",
		range: "₹50,000 – ₹2,00,000",
		tenure: "15 – 45 days",
		rate: "from 16% p.a.",
		d: "Shagun, catering advance, mandap booking and jewellery making charges for the wedding season."
	},
	{
		t: "Ilaaj Loan",
		range: "₹15,000 – ₹2,00,000",
		tenure: "7 – 45 days",
		rate: "from 15% p.a.",
		d: "Hospital admission deposits, surgery and post-operative care when insurance does not cover everything."
	},
	{
		t: "Padhai Loan",
		range: "₹10,000 – ₹2,00,000",
		tenure: "7 – 45 days",
		rate: "from 15.5% p.a.",
		d: "Semester fees, coaching for JEE/NEET/UPSC, hostel deposit and laptop for college."
	},
	{
		t: "Dukaan Loan",
		range: "₹25,000 – ₹2,00,000",
		tenure: "7 – 45 days",
		rate: "from 17% p.a.",
		d: "Seasonal stock, equipment, or working capital for kirana stores, salons, tailors and food carts."
	},
	{
		t: "Yatra Loan",
		range: "₹10,000 – ₹1,50,000",
		tenure: "7 – 45 days",
		rate: "from 16.5% p.a.",
		d: "Char Dham, Vaishno Devi, Ajmer Sharif or a family holiday — pay in easy monthly instalments."
	}
];
function Loans() {
	return /* @__PURE__ */ jsxs(Page, { children: [
		/* @__PURE__ */ jsx("section", {
			className: "page-hero",
			children: /* @__PURE__ */ jsxs("div", {
				className: "relative z-10 mx-auto max-w-6xl px-5 py-16",
				children: [
					/* @__PURE__ */ jsx("span", {
						className: "section-kicker",
						children: "One simple application"
					}),
					/* @__PURE__ */ jsx("h1", {
						className: "mt-4 text-4xl font-semibold sm:text-5xl",
						children: "Loans for every Indian moment"
					}),
					/* @__PURE__ */ jsx("p", {
						className: "mt-4 max-w-2xl text-lg text-muted-foreground",
						children: "One application, six purposes. Same transparent pricing, same day disbursal."
					})
				]
			})
		}),
		/* @__PURE__ */ jsx("section", {
			className: "mx-auto max-w-6xl px-5 py-16",
			children: /* @__PURE__ */ jsx("div", {
				className: "grid gap-6 md:grid-cols-2 lg:grid-cols-3",
				children: products.map((p) => /* @__PURE__ */ jsxs("article", {
					className: "card-lift rounded-2xl border border-border bg-card p-7",
					children: [
						/* @__PURE__ */ jsx("h2", {
							className: "font-display text-xl font-semibold",
							children: p.t
						}),
						/* @__PURE__ */ jsx("p", {
							className: "mt-2 text-sm text-muted-foreground",
							children: p.d
						}),
						/* @__PURE__ */ jsxs("dl", {
							className: "mt-5 space-y-1 text-sm",
							children: [
								/* @__PURE__ */ jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ jsx("dt", {
										className: "text-muted-foreground",
										children: "Amount"
									}), /* @__PURE__ */ jsx("dd", { children: p.range })]
								}),
								/* @__PURE__ */ jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ jsx("dt", {
										className: "text-muted-foreground",
										children: "Tenure"
									}), /* @__PURE__ */ jsx("dd", { children: p.tenure })]
								}),
								/* @__PURE__ */ jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ jsx("dt", {
										className: "text-muted-foreground",
										children: "Interest"
									}), /* @__PURE__ */ jsx("dd", {
										className: "font-semibold text-primary",
										children: p.rate
									})]
								})
							]
						})
					]
				}, p.t))
			})
		}),
		/* @__PURE__ */ jsx("section", {
			className: "bg-sand py-16",
			children: /* @__PURE__ */ jsx("div", {
				className: "mx-auto max-w-3xl px-5",
				children: /* @__PURE__ */ jsx(EmiCalculator, {})
			})
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "mx-auto max-w-3xl px-5 py-16 text-center",
			children: [/* @__PURE__ */ jsx("h2", {
				className: "text-3xl font-semibold",
				children: "Ready when you are"
			}), /* @__PURE__ */ jsxs("a", { href: "/apply",
				className: "btn-saffron focus-ring mt-6",
				children: "Apply now"
			})]
		})
	] });
}
//#endregion
export { Loans as component };
