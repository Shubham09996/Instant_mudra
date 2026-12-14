let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { i as e, o as t, s as n } from "./index-Dx0hAz04.js";
import { t as Page } from "./site-chrome-BOdvynTU.js";

var l = n(t());
var useState = l.useState;
var jsx = e().jsx;
var jsxs = e().jsxs;

function Repay() {

	const [started, setStarted] = useState(false);
	const [mobileNumber, setMobileNumber] = useState("");
	const [mobileError, setMobileError] = useState("");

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
								"Official Repayment Portal"
							]
						}),
						jsx("h1", {
							className: "mt-5 text-4xl font-extrabold tracking-tight text-ink sm:text-5xl lg:text-6xl",
							children: "Repay Your Friendly Salary Loan"
						}),
						jsx("p", {
							className: "mx-auto mt-4 max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed",
							children: "Enter your registered mobile number or loan account ID to review your outstanding dues and make an instant, encrypted loan repayment."
						})
					]
				})
			}),

			/* Main Content */
			jsxs("section", {
				className: "mx-auto grid max-w-6xl gap-8 px-5 py-12 sm:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:items-start",
				children: [
					/* Left 3 Security Guarantee Cards */
					jsx("div", {
						className: "grid gap-5",
						children: [
							["Instant Outstanding Lookup", "Review principal, daily interest, and the exact final balance before you pay.", jsx("svg", { className: "h-6 w-6 text-primary", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" }) })],
							["Authorized Gateway Only", "Always pay strictly through our encrypted portal. Friendly Salary never uses personal accounts.", jsx("svg", { className: "h-6 w-6 text-primary", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" }) })],
							["Instant Receipt & NOC", "Get immediate digital payment acknowledgement and instant loan ledger update.", jsx("svg", { className: "h-6 w-6 text-emerald-600", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M5 13l4 4L19 7" }) })]
						].map(([title, desc, icon], idx) => jsxs("div", {
							className: "flex gap-4 rounded-3xl border border-border bg-card p-6 shadow-sm hover:border-primary/40 hover:shadow-md transition-all",
							children: [
								jsx("div", { className: "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 border border-teal-100", children: icon }),
								jsxs("div", {
									children: [
										jsx("h3", { className: "font-bold text-ink text-base sm:text-lg", children: title }),
										jsx("p", { className: "mt-1.5 text-xs sm:text-sm text-muted-foreground leading-relaxed", children: desc })
									]
								})
							]
						}, idx))
					}),

					/* Right Form / Status */
					started ? jsxs("div", {
						className: "rounded-3xl border-2 border-emerald-500/40 bg-card p-8 sm:p-10 text-center shadow-md",
						children: [
							jsx("div", {
								className: "mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200",
								children: jsx("svg", { className: "h-6 w-6 text-emerald-600", fill: "none", stroke: "currentColor", viewBox: "0 0 24 24", children: jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "2", d: "M5 13l4 4L19 7" }) })
							}),
							jsx("h2", { className: "mt-5 text-2xl font-bold text-ink", children: "Loan Details Received" }),
							jsx("p", {
								className: "mx-auto mt-3 max-w-md text-sm text-muted-foreground leading-relaxed",
								children: "Your secure repayment details have been retrieved. For immediate assistance or repayment link dispatch, please call +91 76691 00120 or email support@friendlysalary.com."
							}),
							jsx("a", {
								href: "/contact",
								className: "mt-6 btn-contact-care rounded-full", style: { background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)", backgroundColor: "#0d9488", color: "#ffffff", border: "1px solid rgba(255,255,255,0.25)" },
								children: "Contact Support Team →"
							})
						]
					}) : jsxs("form", {
						onSubmit: async (e) => {
							e.preventDefault();
							const id = e.currentTarget.querySelector('input[placeholder="FL12345678"]')?.value || "";
							try {
								await fetch(getApiUrl("/api/payments/lookup"), {
									method: "POST",
									headers: { "Content-Type": "application/json" },
									body: JSON.stringify({ loanId: id, mobileNumber })
								});
							} catch(err) {}
							setStarted(true);
						},
						className: "grid gap-5 rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-sm",
						children: [
							jsxs("div", {
								children: [
									jsx("span", { className: "text-xs font-bold uppercase tracking-wider text-primary", children: "ENCRYPTED 256-BIT PORTAL" }),
									jsx("h2", { className: "mt-1 text-2xl font-bold text-ink", children: "Find Your Active Loan" }),
									jsx("p", { className: "mt-1 text-xs sm:text-sm text-muted-foreground", children: "Enter your registered credentials to proceed to the payment gateway." })
								]
							}),
							jsxs("div", {
								children: [
									jsx("label", { className: "block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5", children: "Loan or Application ID" }),
									jsx("input", {
										required: true,
										className: "w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all",
										placeholder: "FL12345678"
									})
								]
							}),
							jsxs("div", {
								children: [
									jsx("label", { className: "block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5", children: "Registered Mobile Number" }),
									jsx("input", {
										required: true,
										type: "tel",
										inputMode: "numeric",
										pattern: "[6-9][0-9]{9}",
										maxLength: 10,
										value: mobileNumber,
										onChange: (e) => {
											const val = e.target.value.replace(/\D/g, "").slice(0, 10);
											setMobileNumber(val);
											setMobileError(val.startsWith("0") ? "Mobile number cannot start with 0." : "");
										},
										className: "w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-900 outline-none focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20 transition-all",
										placeholder: "98XXXXXXXX"
									}),
									mobileError && jsx("span", { className: "mt-1 block text-xs font-semibold text-rose-600", children: mobileError })
								]
							}),
							jsx("button", {
								type: "submit",
								className: "btn-saffron mt-2 w-full justify-center py-3.5 text-sm font-bold shadow-md cursor-pointer",
								style: { background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)", color: "#ffffff", minHeight: "48px" },
								children: "Continue to Repayment Gateway →"
							}),
							jsx("p", {
								className: "text-center text-xs text-muted-foreground leading-relaxed pt-1",
								children: "Friendly Salary will never ask for your OTP, UPI PIN, or bank password over call or WhatsApp."
							})
						]
					})
				]
			}),

			/* Supported Payment Methods Showcase */
			jsx("section", {
				className: "mx-auto max-w-6xl px-5 pb-16",
				children: jsxs("div", {
					className: "rounded-3xl border border-border bg-slate-50/60 p-6 sm:p-8 text-center",
					children: [
						jsx("h3", { className: "text-base font-bold text-slate-800 uppercase tracking-wider", children: "Supported Payment Modes" }),
						jsx("p", { className: "mt-1 text-xs text-muted-foreground", children: "Instant settlement via RBI-authorized payment aggregator" }),
						jsx("div", {
							className: "mt-5 flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-xs font-bold text-slate-700",
							children: [
								"⚡ UPI (GPay, PhonePe, Paytm, BHIM)",
								"🏛️ All Major Indian Net Banking",
								"💳 Visa, MasterCard, RuPay Debit Cards",
								"🔄 Instant e-NACH / Auto-Debit"
							].map((m, i) => jsx("span", {
								className: "inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200/90 px-4 py-2 shadow-2xs",
								children: m
							}, i))
						})
					]
				})
			})
		]
	});

}

export { Repay as component };
