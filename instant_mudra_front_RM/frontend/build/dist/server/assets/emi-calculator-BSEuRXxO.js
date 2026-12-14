let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as cn } from "./site-chrome-DiMhfDiY.js";
import * as React from "react";
import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { jsx, jsxs } from "react/jsx-runtime";
import { CalendarDays, CircleDollarSign, Percent } from "lucide-react";
import * as SliderPrimitive from "@radix-ui/react-slider";
//#region src/components/ui/slider.tsx
var Slider = React.forwardRef(({ className, ...props }, ref) => /* @__PURE__ */ jsxs(SliderPrimitive.Root, {
	ref,
	className: cn("relative flex w-full touch-none select-none items-center", className),
	...props,
	children: [/* @__PURE__ */ jsx(SliderPrimitive.Track, {
		className: "relative h-1.5 w-full grow overflow-hidden rounded-full bg-primary/20",
		children: /* @__PURE__ */ jsx(SliderPrimitive.Range, { className: "absolute h-full bg-primary" })
	}), /* @__PURE__ */ jsx(SliderPrimitive.Thumb, { className: "block h-4 w-4 rounded-full border border-primary/50 bg-background shadow transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50" })]
}));
Slider.displayName = SliderPrimitive.Root.displayName;
//#endregion
//#region src/components/emi-calculator.tsx
var inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
var quickAmounts = [
	1e4,
	25e3,
	5e4,
	1e5,
	2e5
];
var quickTenures = [
	7,
	15,
	30,
	45
];
function EmiCalculator() {
	const [amount, setAmount] = useState(5e4);
	const [days, setDays] = useState(30);
	const dailyRate = 1;
	const { interest, processingFee, processingGst, disbursementAmount, total } = useMemo(() => {
		const interest = amount * (dailyRate / 100) * days;
		const processingFee = amount * .1;
		const processingGst = processingFee * .18;
		return {
			interest,
			processingFee,
			processingGst,
			disbursementAmount: amount - processingFee - processingGst,
			total: amount + interest
		};
	}, [amount, days]);
	const chip = (active) => `focus-ring rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${active ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/50 hover:text-foreground"}`;
	return /* @__PURE__ */ jsxs("div", {
		className: "shadow-lift w-full rounded-[1.5rem] border border-border bg-card p-5 sm:p-7",
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: "grid gap-6 sm:grid-cols-[1fr_auto] sm:items-start",
				children: [/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("p", {
					className: "section-kicker",
					children: "Plan your repayment"
				}), /* @__PURE__ */ jsx("h3", {
					className: "mt-3 text-2xl font-bold",
					children: "The loan you deserve"
				})] }), /* @__PURE__ */ jsxs("div", {
					className: "flex items-center gap-2 rounded-full bg-secondary px-3 py-2 text-xs font-bold text-primary",
					children: [/* @__PURE__ */ jsx(Percent, { className: "h-4 w-4" }), " 1% fixed ROI / day"]
				})]
			}),
			/* @__PURE__ */ jsx("p", {
				className: "mt-1 text-sm text-muted-foreground",
				children: "Adjust the amount and days to see your complete loan summary."
			}),
			/* @__PURE__ */ jsxs("div", {
				className: "mt-7 grid gap-8 lg:grid-cols-[1.15fr_0.85fr]",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "space-y-8",
					children: [/* @__PURE__ */ jsxs("div", { children: [
						/* @__PURE__ */ jsxs("div", {
							className: "flex items-center justify-between gap-4",
							children: [/* @__PURE__ */ jsxs("label", {
								htmlFor: "loan-amount",
								className: "flex items-center gap-2 font-semibold",
								children: [/* @__PURE__ */ jsx(CircleDollarSign, { className: "h-5 w-5 text-primary" }), "Principal amount"]
							}), /* @__PURE__ */ jsx("span", {
								className: "rounded-lg border border-border px-3 py-2 font-display text-lg font-bold text-primary",
								children: inr(amount)
							})]
						}),
						/* @__PURE__ */ jsx(Slider, {
							id: "loan-amount",
							"aria-label": "Loan amount in rupees",
							className: "mt-3",
							value: [amount],
							min: 1e4,
							max: 2e5,
							step: 5e3,
							onValueChange: (v) => setAmount(v[0] ?? amount)
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "mt-1 flex justify-between text-xs text-muted-foreground",
							children: [/* @__PURE__ */ jsx("span", { children: "₹10,000" }), /* @__PURE__ */ jsx("span", { children: "₹2,00,000" })]
						}),
						/* @__PURE__ */ jsx("div", {
							className: "mt-3 flex flex-wrap gap-2",
							children: quickAmounts.map((a) => /* @__PURE__ */ jsx("button", {
								type: "button",
								onClick: () => setAmount(a),
								className: chip(amount === a),
								children: inr(a)
							}, a))
						})
					] }), /* @__PURE__ */ jsxs("div", { children: [
						/* @__PURE__ */ jsxs("div", {
							className: "flex items-center justify-between gap-4",
							children: [/* @__PURE__ */ jsxs("label", {
								htmlFor: "loan-tenure",
								className: "flex items-center gap-2 font-semibold",
								children: [/* @__PURE__ */ jsx(CalendarDays, { className: "h-5 w-5 text-primary" }), "Repayment period"]
							}), /* @__PURE__ */ jsxs("span", {
								className: "rounded-lg border border-border px-3 py-2 font-display text-lg font-bold text-primary",
								children: [days, " days"]
							})]
						}),
						/* @__PURE__ */ jsx(Slider, {
							id: "loan-tenure",
							"aria-label": "Repayment period in days",
							className: "mt-3",
							value: [days],
							min: 1,
							max: 45,
							step: 1,
							onValueChange: (v) => setDays(v[0] ?? days)
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "mt-1 flex justify-between text-xs text-muted-foreground",
							children: [/* @__PURE__ */ jsx("span", { children: "1 day" }), /* @__PURE__ */ jsx("span", { children: "45 days" })]
						}),
						/* @__PURE__ */ jsx("div", {
							className: "mt-3 flex flex-wrap gap-2",
							children: quickTenures.map((m) => /* @__PURE__ */ jsxs("button", {
								type: "button",
								onClick: () => setDays(m),
								className: chip(days === m),
								children: [m, " days"]
							}, m))
						})
					] })]
				}), /* @__PURE__ */ jsxs("div", {
					"aria-live": "polite",
					className: "rounded-2xl bg-ink p-5 text-background sm:p-6",
					children: [
						/* @__PURE__ */ jsx("div", {
							className: "mx-auto flex h-36 w-36 items-center justify-center rounded-full p-3",
							style: { background: `conic-gradient(var(--primary) ${interest / total * 360}deg, color-mix(in oklab, white 18%, transparent) 0deg)` },
							children: /* @__PURE__ */ jsxs("div", {
								className: "flex h-full w-full flex-col items-center justify-center rounded-full bg-ink text-center",
								children: [/* @__PURE__ */ jsx("span", {
									className: "text-xs text-background/60",
									children: "Total payable"
								}), /* @__PURE__ */ jsx("strong", {
									className: "mt-1 font-display text-2xl",
									children: inr(total)
								})]
							})
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "mt-6 space-y-3 text-sm",
							children: [
								/* @__PURE__ */ jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ jsx("span", {
										className: "text-background/60",
										children: "Principal amount"
									}), /* @__PURE__ */ jsx("strong", { children: inr(amount) })]
								}),
								/* @__PURE__ */ jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ jsx("span", {
										className: "text-background/60",
										children: "Interest amount"
									}), /* @__PURE__ */ jsx("strong", {
										className: "text-primary",
										children: inr(interest)
									})]
								}),
								/* @__PURE__ */ jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ jsx("span", {
										className: "text-background/60",
										children: "Processing fee (10%)"
									}), /* @__PURE__ */ jsx("strong", {
										className: "text-marigold",
										children: inr(processingFee)
									})]
								}),
								/* @__PURE__ */ jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ jsx("span", {
										className: "text-background/60",
										children: "GST on processing fee (18%)"
									}), /* @__PURE__ */ jsx("strong", { children: inr(processingGst) })]
								}),
								/* @__PURE__ */ jsxs("div", {
									className: "flex justify-between",
									children: [/* @__PURE__ */ jsx("span", {
										className: "text-background/60",
										children: "Disbursement amount"
									}), /* @__PURE__ */ jsx("strong", {
										className: "text-peacock",
										children: inr(disbursementAmount)
									})]
								}),
								/* @__PURE__ */ jsx("div", {
									className: "border-t border-background/15 pt-3",
									children: /* @__PURE__ */ jsxs("div", {
										className: "flex justify-between font-bold",
										children: [/* @__PURE__ */ jsx("span", { children: "Total payable" }), /* @__PURE__ */ jsx("span", { children: inr(total) })]
									})
								})
							]
						}),
						/* @__PURE__ */ jsxs("a", { href: "/apply",
							className: "btn-saffron mt-6 flex w-full justify-center text-sm font-bold shadow-lg transition-transform hover:-translate-y-0.5", style: { background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)", color: "#ffffff", minHeight: "48px" },
							children: "Apply for this loan ↗"
						})
					]
				})]
			}),
			/* @__PURE__ */ jsx("div", {
				className: "mt-4 h-2 w-full overflow-hidden rounded-full bg-sand",
				children: /* @__PURE__ */ jsx("div", {
					className: "bg-saffron h-full transition-all duration-500",
					style: { width: `${amount / total * 100}%` }
				})
			}),
			/* @__PURE__ */ jsxs("p", {
				className: "mt-2 text-xs text-muted-foreground",
				children: [
					"Disbursed ",
					inr(disbursementAmount),
					" after fee and GST · Repayment ",
					inr(total),
					" after ",
					days,
					" days"
				]
			})
		]
	});
}
//#endregion
export { EmiCalculator as t };
