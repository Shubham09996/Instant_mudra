let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as __exportAll } from "./rolldown-runtime-D7D4PA-g.js";
import { useEffect } from "react";
import { HeadContent, Link, Outlet, Scripts, createFileRoute, createRootRouteWithContext, createRouter, lazyRouteComponent, useRouter } from "@tanstack/react-router";
import { jsx, jsxs } from "react/jsx-runtime";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
//#region src/styles.css?url
var styles_default = "/assets/styles-BXUek3EF.css";
//#endregion
//#region src/lib/lovable-error-reporting.ts
function reportLovableError(error, context = {}) {
	if (typeof window === "undefined") return;
	window.__lovableEvents?.captureException?.(error, {
		source: "react_error_boundary",
		route: window.location.pathname,
		...context
	}, {
		mechanism: "react_error_boundary",
		handled: false,
		severity: "error"
	});
	const message = error instanceof Response ? `Response ${error.status}${error.url ? ` at ${error.url}` : ""}` : error instanceof Error ? error.message : String(error);
	const stack = error instanceof Error ? error.stack : void 0;
	window.__lovableReportRuntimeError?.({
		message,
		...stack !== void 0 && { stack },
		filename: window.location.pathname
	});
}
//#endregion
//#region src/routes/__root.tsx
function NotFoundComponent() {
	return /* @__PURE__ */ jsx("div", {
		className: "flex min-h-screen items-center justify-center bg-background px-4",
		children: /* @__PURE__ */ jsxs("div", {
			className: "max-w-md text-center",
			children: [
				/* @__PURE__ */ jsx("h1", {
					className: "text-7xl font-bold text-foreground",
					children: "404"
				}),
				/* @__PURE__ */ jsx("h2", {
					className: "mt-4 text-xl font-semibold text-foreground",
					children: "Page not found"
				}),
				/* @__PURE__ */ jsx("p", {
					className: "mt-2 text-sm text-muted-foreground",
					children: "The page you're looking for doesn't exist or has been moved."
				}),
				/* @__PURE__ */ jsx("div", {
					className: "mt-6",
					children: /* @__PURE__ */ jsx(Link, {
						to: "/",
						className: "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90",
						children: "Go home"
					})
				})
			]
		})
	});
}
function ErrorComponent({ error, reset }) {
	console.error(error);
	const router = useRouter();
	useEffect(() => {
		reportLovableError(error, { boundary: "tanstack_root_error_component" });
	}, [error]);
	return /* @__PURE__ */ jsx("div", {
		className: "flex min-h-screen items-center justify-center bg-background px-4",
		children: /* @__PURE__ */ jsxs("div", {
			className: "max-w-md text-center",
			children: [
				/* @__PURE__ */ jsx("h1", {
					className: "text-xl font-semibold tracking-tight text-foreground",
					children: "This page didn't load"
				}),
				/* @__PURE__ */ jsx("p", {
					className: "mt-2 text-sm text-muted-foreground",
					children: "Something went wrong on our end. You can try refreshing or head back home."
				}),
				/* @__PURE__ */ jsxs("div", {
					className: "mt-6 flex flex-wrap justify-center gap-2",
					children: [/* @__PURE__ */ jsx("button", {
						onClick: () => {
							router.invalidate();
							reset();
						},
						className: "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90",
						children: "Try again"
					}), /* @__PURE__ */ jsx("a", {
						href: "/",
						className: "inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent",
						children: "Go home"
					})]
				})
			]
		})
	});
}
var Route$19 = createRootRouteWithContext()({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1, maximum-scale=5"
			},
			{ title: "Friendly Salary — Short Term Personal Loans in India from ₹10,000" },
			{
				name: "description",
				content: "Instant short term personal loans for Indian salaried professionals: ₹10,000 to ₹2,00,000 with 100% digital Aadhaar e-KYC and fast bank disbursal in 10 minutes."
			},
			{
				name: "keywords",
				content: "friendly salary, salary advance loan, instant personal loan online, short term loans india, emergency loan app, quick cash loan, bad cibil personal loan, same day disbursal loan, payday advance"
			},
			{
				name: "author",
				content: "Friendly Salary"
			},
			{
				name: "robots",
				content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
			},
			{
				name: "theme-color",
				content: "#042f2e"
			},
			{
				name: "apple-mobile-web-app-capable",
				content: "yes"
			},
			{
				name: "apple-mobile-web-app-status-bar-style",
				content: "black-translucent"
			},
			{
				name: "apple-mobile-web-app-title",
				content: "Friendly Salary"
			},
			{
				name: "application-name",
				content: "Friendly Salary"
			},
			{
				name: "format-detection",
				content: "telephone=no"
			},
			{
				property: "og:site_name",
				content: "Friendly Salary"
			},
			{
				property: "og:type",
				content: "website"
			},
			{
				property: "og:url",
				content: "https://friendlysalary.com/"
			},
			{
				property: "og:title",
				content: "Friendly Salary — Short Term Personal Loans in India from ₹10,000"
			},
			{
				property: "og:description",
				content: "Get instant salary advances & personal loans from ₹10,000 to ₹2,00,000. 100% digital e-KYC, direct bank disbursal within 10 minutes by RBI-registered NBFC partners."
			},
			{
				property: "og:image",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				property: "og:image:secure_url",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				property: "og:image:type",
				content: "image/png"
			},
			{
				property: "og:image:width",
				content: "1200"
			},
			{
				property: "og:image:height",
				content: "630"
			},
			{
				property: "og:image:alt",
				content: "Friendly Salary — Instant Short Term Personal Loans"
			},
			{
				property: "og:locale",
				content: "en_IN"
			},
			{
				name: "twitter:card",
				content: "summary_large_image"
			},
			{
				name: "twitter:site",
				content: "@friendlysalary"
			},
			{
				name: "twitter:title",
				content: "Friendly Salary — Short Term Personal Loans in India"
			},
			{
				name: "twitter:description",
				content: "Instant short term personal loans & salary advance from ₹10,000 to ₹2,00,000 with 100% digital e-KYC and 10-minute disbursal."
			},
			{
				name: "twitter:image",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				name: "twitter:image:alt",
				content: "Friendly Salary Instant Personal Loans"
			}
		],
		links: [
			{
				rel: "canonical",
				href: "https://friendlysalary.com/"
			},
			{
				rel: "stylesheet",
				href: styles_default
			},
			{
				rel: "preconnect",
				href: "https://fonts.googleapis.com"
			},
			{
				rel: "preconnect",
				href: "https://fonts.gstatic.com",
				crossOrigin: "anonymous"
			},
			{
				rel: "stylesheet",
				href: "https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
			},
			{
				rel: "icon",
				href: "/favicon.svg",
				type: "image/svg+xml"
			},
			{
				rel: "icon",
				href: "/favicon.ico",
				type: "image/x-icon",
				sizes: "any"
			},
			{
				rel: "icon",
				href: "/favicon-32x32.png",
				type: "image/png",
				sizes: "32x32"
			},
			{
				rel: "icon",
				href: "/favicon-16x16.png",
				type: "image/png",
				sizes: "16x16"
			},
			{
				rel: "apple-touch-icon",
				href: "/apple-touch-icon.png",
				sizes: "180x180"
			},
			{
				rel: "manifest",
				href: "/site.webmanifest"
			}
		]
	}),
	shellComponent: RootShell,
	component: RootComponent,
	notFoundComponent: NotFoundComponent,
	errorComponent: ErrorComponent
});
function RootShell({ children }) {
	return /* @__PURE__ */ jsxs("html", {
		lang: "en",
		suppressHydrationWarning: true,
		children: [/* @__PURE__ */ jsx("head", { children: /* @__PURE__ */ jsx(HeadContent, {}) }), /* @__PURE__ */ jsxs("body", { suppressHydrationWarning: true, children: [children, /* @__PURE__ */ jsx(Scripts, {})] })]
	});
}
function RootComponent() {
	const { queryClient } = Route$19.useRouteContext();
	return /* @__PURE__ */ jsx(QueryClientProvider, {
		client: queryClient,
		children: /* @__PURE__ */ jsx(Outlet, {})
	});
}
//#endregion
//#region src/data/site.ts
var reviews = [
	{
		name: "Ritika Sharma",
		city: "Jaipur, Rajasthan",
		rating: 5,
		text: "I am a salaried employee and needed ₹60,000 before payday for an urgent family expense. Friendly Salary's online process was quick, clear and easy to complete.",
		tag: "Salaried borrower"
	},
	{
		name: "Mohammed Irfan",
		city: "Hyderabad, Telangana",
		rating: 5,
		text: "As a salaried professional, I used Friendly Salary for a short-term cash gap. The repayment amount and due date were shown upfront, with no agent calls or confusion.",
		tag: "Short-term cash need"
	},
	{
		name: "Anitha Rajan",
		city: "Kochi, Kerala",
		rating: 4,
		text: "The EMI calculator helped me plan a short-term personal loan around my salary date. I could see the repayment clearly before submitting my application.",
		tag: "Repayment planning"
	},
	{
		name: "Gurpreet Singh",
		city: "Ludhiana, Punjab",
		rating: 5,
		text: "My salary slip and Aadhaar made the digital verification straightforward. Friendly Salary kept me updated and the funds reached my account after approval.",
		tag: "Digital application"
	},
	{
		name: "Sudipta Ghosh",
		city: "Kolkata, West Bengal",
		rating: 5,
		text: "I needed a little support before my next salary credit. Friendly Salary explained the terms and helped me choose a repayment period I could manage.",
		tag: "Salary-day planning"
	},
	{
		name: "Vikram Patil",
		city: "Pune, Maharashtra",
		rating: 4,
		text: "The application was completely online and the loan terms were easy to review. I repaid early and appreciated seeing the charges clearly from the start.",
		tag: "Transparent terms"
	}
];
var faqs = [
	{
		q: "Who can apply for a short term personal loan?",
		a: "Any Indian citizen with valid PAN, Aadhaar, and a bank account. Friendly Salary has no age limit, but requires a minimum monthly net salary of ₹70,000. Strictly only salaried individuals can apply."
	},
	{
		q: "How much can I borrow and for how long?",
		a: "From ₹10,000 to ₹2,00,000 for repayment periods of 1 to 45 days. First-time borrowers usually start at up to ₹75,000 and the limit grows with every repaid loan."
	},
	{
		q: "What documents do I need?",
		a: "PAN card, Aadhaar for e-KYC, last 3 months' bank statement, and salary slips. Everything is uploaded securely from your phone — no photocopies, no notary, no agent visit."
	},
	{
		q: "How fast is the disbursal?",
		a: "Approval is usually within 10 minutes. Money reaches your bank account via IMPS in 30 minutes to 4 working hours, including on most Saturdays."
	},
	{
		q: "What are the interest rates and charges?",
		a: "Interest starts at 1.25% per month (15% p.a. reducing balance) and depends on your credit profile. A one-time processing fee of 2% + GST is deducted at disbursal. No hidden charges, ever."
	},
	{
		q: "Can I repay early or foreclose the loan?",
		a: "Yes. After the first EMI you can foreclose any time with zero foreclosure charges. Part-payments are allowed and instantly reduce your interest outgo."
	},
	{
		q: "Will this affect my CIBIL score?",
		a: "A soft check at application does not affect your score. Once disbursed, we report repayment behaviour to CIBIL and Experian — timely repayment helps build a stronger credit history."
	},
	{
		q: "Do you fund festival and wedding expenses?",
		a: "Absolutely. Diwali, Eid, Onam, Durga Pujo, Pongal and shaadi season are our busiest periods. Choose the tenure so your last EMI lands well before the next festival."
	},
	{
		q: "What if I miss an EMI?",
		a: "A late fee of ₹500 plus 2% per month on the overdue amount applies. Call us before the due date and our team can shift the date once per loan, free of cost."
	},
	{
		q: "Are you RBI regulated?",
		a: "Loans are disbursed by our RBI-registered NBFC partners. All pricing follows RBI's Digital Lending Guidelines, and you receive a Key Fact Statement in your language before you accept."
	}
];
//#endregion
//#region src/routes/index.tsx
var $$splitComponentImporter$18 = () => import("./routes-D0dT-HMj.js");
var title$6 = "Friendly Salary — Short Term Personal Loans in India from ₹10,000";
var description$6 = "Instant short term personal loans for Indian families: ₹10,000 to ₹2,00,000 for up to 45 days, fixed 1% daily ROI, Aadhaar e-KYC and fast disbursal.";
var Route$18 = createFileRoute("/")({
	head: () => ({
		meta: [
			{ title: title$6 },
			{
				name: "description",
				content: description$6
			},
			{
				property: "og:title",
				content: title$6
			},
			{
				property: "og:description",
				content: description$6
			},
			{
				property: "og:image",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				property: "og:image:secure_url",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				property: "og:image:type",
				content: "image/png"
			},
			{
				property: "og:image:width",
				content: "1200"
			},
			{
				property: "og:image:height",
				content: "630"
			},
			{
				property: "og:image:alt",
				content: "Friendly Salary — Short Term Personal Loans in India"
			},
			{
				name: "twitter:image",
				content: "https://friendlysalary.com/og-image.png"
			},
			{
				name: "twitter:image:alt",
				content: "Friendly Salary — Short Term Personal Loans in India"
			}
		],
		scripts: [{
			type: "application/ld+json",
			children: JSON.stringify({
				"@context": "https://schema.org",
				"@type": "FAQPage",
				mainEntity: faqs.map((f) => ({
					"@type": "Question",
					name: f.q,
					acceptedAnswer: {
						"@type": "Answer",
						text: f.a
					}
				}))
			})
		}]
	}),
	component: lazyRouteComponent($$splitComponentImporter$18, "component")
});
//#endregion
//#region src/routes/about.tsx
var $$splitComponentImporter$17 = () => import("./about-hnkYSDe8.js");
var Route$17 = createFileRoute("/about")({
	head: () => ({ meta: [{ title: "About Friendly Salary | Digital Loan Facilitation Platform" }, {
		name: "description",
		content: "Learn how Friendly Salary helps salaried borrowers connect with regulated lending partners through a simple, transparent digital journey."
	}] }),
	component: lazyRouteComponent($$splitComponentImporter$17, "component")
});
//#endregion
//#region src/routes/apply.tsx
var $$splitComponentImporter$16 = () => import("./apply-Bm5g3Vv6.js");
var title$5 = "Apply for a Short Term Personal Loan Online | Friendly Salary";
var description$5 = "Check your eligibility in 2 minutes with PAN and Aadhaar. Borrow ₹10,000–₹2,00,000 for up to 45 days at a fixed 1% daily ROI. Soft check only.";
var Route$16 = createFileRoute("/apply")({
	head: () => ({ meta: [
		{ title: title$5 },
		{
			name: "description",
			content: description$5
		},
		{
			property: "og:title",
			content: title$5
		},
		{
			property: "og:description",
			content: description$5
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$16, "component")
});
//#endregion
//#region src/routes/blog.tsx
var $$splitComponentImporter$15 = () => import("./blog-BScBbHc1.js");
var Route$15 = createFileRoute("/blog")({
	head: () => ({ meta: [{ title: "Friendly Salary Journal | Borrowing, Repayment and Money Guides" }, {
		name: "description",
		content: "Practical guides for salaried borrowers on short-term personal loans, repayment planning, KYC, credit scores and responsible borrowing."
	}] }),
	component: lazyRouteComponent($$splitComponentImporter$15, "component")
});
//#endregion
//#region src/routes/calculator.tsx
var $$splitComponentImporter$14 = () => import("./calculator-BuoayoIr.js");
var Route$14 = createFileRoute("/calculator")({
	head: () => ({ meta: [{ title: "Loan Calculator | Friendly Salary" }, {
		name: "description",
		content: "Calculate Friendly Salary loan interest, 10% processing fee and total repayment for up to ₹2,00,000 over a maximum of 45 days."
	}] }),
	component: lazyRouteComponent($$splitComponentImporter$14, "component")
});
//#endregion
//#region src/routes/contact.tsx
var $$splitComponentImporter$13 = () => import("./contact-CND32klH.js");
var title$4 = "Contact Friendly Salary — Loan Support in 6 Indian Languages";
var description$4 = "Talk to Friendly Salary about your short term personal loan: +91 76691 00120, support@friendlysalary.com, Delhi NCR, India.";
var Route$13 = createFileRoute("/contact")({
	head: () => ({ meta: [
		{ title: title$4 },
		{
			name: "description",
			content: description$4
		},
		{
			property: "og:title",
			content: title$4
		},
		{
			property: "og:description",
			content: description$4
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$13, "component")
});
//#endregion
//#region src/routes/coverage.tsx
var $$splitComponentImporter$12 = () => import("./coverage-BtCO7Njg.js");
var Route$12 = createFileRoute("/coverage")({
	head: () => ({ meta: [{ title: "India Coverage | Friendly Salary" }, {
		name: "description",
		content: "Explore the cities and states where Friendly Salary supports borrowers across India."
	}] }),
	component: lazyRouteComponent($$splitComponentImporter$12, "component")
});
//#endregion
//#region src/routes/disclaimer.tsx
var $$splitComponentImporter$11 = () => import("./disclaimer-Lqlcxh2R.js");
var Route$11 = createFileRoute("/disclaimer")({ component: lazyRouteComponent($$splitComponentImporter$11, "component") });
//#endregion
//#region src/routes/fair-practice-code.tsx
var $$splitComponentImporter$10 = () => import("./fair-practice-code-MaVZnlJQ.js");
var Route$10 = createFileRoute("/fair-practice-code")({ component: lazyRouteComponent($$splitComponentImporter$10, "component") });
//#endregion
//#region src/routes/faq.tsx
var $$splitComponentImporter$9 = () => import("./faq-BFLE8vHS.js");
var title$3 = "Personal Loan FAQ — Eligibility, Documents & Charges | Friendly Salary";
var description$3 = "Answers on eligibility, Aadhaar e-KYC documents, interest rates, disbursal time, CIBIL impact, foreclosure and missed EMIs for Friendly Salary short term personal loans.";
var Route$9 = createFileRoute("/faq")({
	head: () => ({
		meta: [
			{ title: title$3 },
			{
				name: "description",
				content: description$3
			},
			{
				property: "og:title",
				content: title$3
			},
			{
				property: "og:description",
				content: description$3
			}
		],
		scripts: [{
			type: "application/ld+json",
			children: JSON.stringify({
				"@context": "https://schema.org",
				"@type": "FAQPage",
				mainEntity: faqs.map((f) => ({
					"@type": "Question",
					name: f.q,
					acceptedAnswer: {
						"@type": "Answer",
						text: f.a
					}
				}))
			})
		}]
	}),
	component: lazyRouteComponent($$splitComponentImporter$9, "component")
});
//#endregion
//#region src/routes/grievance-redressal.tsx
var $$splitComponentImporter$8 = () => import("./grievance-redressal-WyP8X8N8.js");
var Route$8 = createFileRoute("/grievance-redressal")({ component: lazyRouteComponent($$splitComponentImporter$8, "component") });
//#endregion
//#region src/routes/loans.tsx
var $$splitComponentImporter$7 = () => import("./loans-BQIjzKmA.js");
var title$2 = "Loan Types, Interest Rates & Charges | Friendly Salary India";
var description$2 = "Compare Friendly Salary short term personal loans: festival, medical, education, business and travel loans from ₹10,000 to ₹2,00,000 for up to 45 days at a fixed 1% daily ROI.";
var Route$7 = createFileRoute("/loans")({
	head: () => ({ meta: [
		{ title: title$2 },
		{
			name: "description",
			content: description$2
		},
		{
			property: "og:title",
			content: title$2
		},
		{
			property: "og:description",
			content: description$2
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$7, "component")
});
//#endregion
//#region src/routes/privacy.tsx
var $$splitComponentImporter$6 = () => import("./privacy-BZyy2qHA.js");
var Route$6 = createFileRoute("/privacy")({ component: lazyRouteComponent($$splitComponentImporter$6, "component") });
//#endregion
//#region src/routes/rates-terms.tsx
var $$splitComponentImporter$5 = () => import("./rates-terms-2QQbbHVm.js");
var title$1 = "Rates & Terms | Friendly Salary Short Term Personal Loans";
var description$1 = "Understand Friendly Salary loan eligibility, documents, fixed 1% daily ROI, repayment period and illustrative repayment amount before applying.";
var Route$5 = createFileRoute("/rates-terms")({
	head: () => ({ meta: [
		{ title: title$1 },
		{
			name: "description",
			content: description$1
		},
		{
			property: "og:title",
			content: title$1
		},
		{
			property: "og:description",
			content: description$1
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$5, "component")
});
//#endregion
//#region src/routes/refund-policy.tsx
var $$splitComponentImporter$4 = () => import("./refund-policy-BAJSM03T.js");
var Route$4 = createFileRoute("/refund-policy")({ component: lazyRouteComponent($$splitComponentImporter$4, "component") });
//#endregion
//#region src/routes/repay.tsx
var $$splitComponentImporter$3 = () => import("./repay-A5x5MSGb.js");
var Route$3 = createFileRoute("/repay")({
	head: () => ({ meta: [{ title: "Repay Your Loan | Friendly Salary" }, {
		name: "description",
		content: "Make a secure Friendly Salary loan repayment using your loan ID and registered mobile number."
	}] }),
	component: lazyRouteComponent($$splitComponentImporter$3, "component")
});
//#endregion
//#region src/routes/responsible-lending.tsx
var $$splitComponentImporter$2 = () => import("./responsible-lending-Dsd7kBKt.js");
var Route$2 = createFileRoute("/responsible-lending")({ component: lazyRouteComponent($$splitComponentImporter$2, "component") });
//#endregion
//#region src/routes/reviews.tsx
var $$splitComponentImporter$1 = () => import("./reviews-CvJli-F_.js");
var title = "Customer Reviews & Ratings — Friendly Salary Personal Loans";
var description = "Reviews from salaried borrowers in Jaipur, Hyderabad, Kochi, Ludhiana, Kolkata and Pune about Friendly Salary short term personal loans — 4.6/5 from 4,800+ customers.";
var Route$1 = createFileRoute("/reviews")({
	head: () => ({ meta: [
		{ title },
		{
			name: "description",
			content: description
		},
		{
			property: "og:title",
			content: title
		},
		{
			property: "og:description",
			content: description
		}
	] }),
	component: lazyRouteComponent($$splitComponentImporter$1, "component")
});
//#endregion
//#region src/routes/terms.tsx
var $$splitComponentImporter = () => import("./terms-inb3_o-X.js");
var Route = createFileRoute("/terms")({ component: lazyRouteComponent($$splitComponentImporter, "component") });
//#endregion
//#region src/routeTree.gen.ts
var rootRouteChildren = {
	IndexRoute: Route$18.update({
		id: "/",
		path: "/",
		getParentRoute: () => Route$19
	}),
	AboutRoute: Route$17.update({
		id: "/about",
		path: "/about",
		getParentRoute: () => Route$19
	}),
	ApplyRoute: Route$16.update({
		id: "/apply",
		path: "/apply",
		getParentRoute: () => Route$19
	}),
	BlogRoute: Route$15.update({
		id: "/blog",
		path: "/blog",
		getParentRoute: () => Route$19
	}),
	CalculatorRoute: Route$14.update({
		id: "/calculator",
		path: "/calculator",
		getParentRoute: () => Route$19
	}),
	ContactRoute: Route$13.update({
		id: "/contact",
		path: "/contact",
		getParentRoute: () => Route$19
	}),
	CoverageRoute: Route$12.update({
		id: "/coverage",
		path: "/coverage",
		getParentRoute: () => Route$19
	}),
	DisclaimerRoute: Route$11.update({
		id: "/disclaimer",
		path: "/disclaimer",
		getParentRoute: () => Route$19
	}),
	FairPracticeCodeRoute: Route$10.update({
		id: "/fair-practice-code",
		path: "/fair-practice-code",
		getParentRoute: () => Route$19
	}),
	FaqRoute: Route$9.update({
		id: "/faq",
		path: "/faq",
		getParentRoute: () => Route$19
	}),
	GrievanceRedressalRoute: Route$8.update({
		id: "/grievance-redressal",
		path: "/grievance-redressal",
		getParentRoute: () => Route$19
	}),
	LoansRoute: Route$7.update({
		id: "/loans",
		path: "/loans",
		getParentRoute: () => Route$19
	}),
	PrivacyRoute: Route$6.update({
		id: "/privacy",
		path: "/privacy",
		getParentRoute: () => Route$19
	}),
	RatesTermsRoute: Route$5.update({
		id: "/rates-terms",
		path: "/rates-terms",
		getParentRoute: () => Route$19
	}),
	RefundPolicyRoute: Route$4.update({
		id: "/refund-policy",
		path: "/refund-policy",
		getParentRoute: () => Route$19
	}),
	RepayRoute: Route$3.update({
		id: "/repay",
		path: "/repay",
		getParentRoute: () => Route$19
	}),
	ResponsibleLendingRoute: Route$2.update({
		id: "/responsible-lending",
		path: "/responsible-lending",
		getParentRoute: () => Route$19
	}),
	ReviewsRoute: Route$1.update({
		id: "/reviews",
		path: "/reviews",
		getParentRoute: () => Route$19
	}),
	TermsRoute: Route.update({
		id: "/terms",
		path: "/terms",
		getParentRoute: () => Route$19
	})
};
var routeTree = Route$19._addFileChildren(rootRouteChildren)._addFileTypes();
//#endregion
//#region src/router.tsx
var router_exports = /* @__PURE__ */ __exportAll({ getRouter: () => getRouter });
var getRouter = () => {
	const queryClient = new QueryClient();
	return createRouter({
		routeTree,
		context: { queryClient },
		scrollRestoration: true,
		defaultPreloadStaleTime: 0
	});
};
//#endregion
export { getRouter, faqs as n, reviews as r, router_exports as t };
