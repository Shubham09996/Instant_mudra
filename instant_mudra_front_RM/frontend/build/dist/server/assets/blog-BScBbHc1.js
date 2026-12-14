let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { t as heroImg_default } from "./heroImg-glnWPqN-.js";
import { Link } from "@tanstack/react-router";
import { jsx, jsxs } from "react/jsx-runtime";
import { ArrowRight, BookOpen, CalendarDays } from "lucide-react";
//#endregion
//#region src/routes/blog.tsx?tsr-split=component
var posts = [
	{
		category: "Borrowing basics",
		date: "25 August 2026",
		title: "How to plan a short-term loan around your salary date",
		excerpt: "A short-term loan is easiest to manage when the repayment date fits your income cycle. Here is a practical way to compare need, cost and timing before you apply.",
		image: "/assets/hero-india-BHVsfPro.jpg",
		alt: "Family at an Indian market"
	},
	{
		category: "Credit health",
		date: "18 August 2026",
		title: "What salaried borrowers should check before applying online",
		excerpt: "From your monthly obligations to your KYC documents, a five-minute preparation checklist can make an online application clearer and more accurate.",
		image: heroImg_default,
		alt: "Salaried borrower using a mobile phone"
	},
	{
		category: "Repayment guide",
		date: "11 August 2026",
		title: "EMI, due date and total repayment: the numbers that matter",
		excerpt: "The interest rate is only one part of a loan offer. Learn how to read the complete repayment picture before accepting a lender's terms.",
		image: "/assets/bannersec-DTg_4TAr.jpg",
		alt: "Wallet and Indian currency"
	},
	{
		category: "Digital safety",
		date: "04 August 2026",
		title: "How to recognise a genuine loan communication",
		excerpt: "Never share an OTP, UPI PIN or card PIN. These simple checks help you identify suspicious messages and protect your personal information.",
		image: heroImg_default,
		alt: "Borrower checking a phone"
	}
];
function Blog() {
	return /* @__PURE__ */ jsxs(Page, { children: [/* @__PURE__ */ jsx("section", {
		className: "page-hero",
		children: /* @__PURE__ */ jsxs("div", {
			className: "relative z-10 mx-auto max-w-6xl px-5 py-16 sm:py-24",
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "section-kicker",
					children: "Friendly Salary Journal"
				}),
				/* @__PURE__ */ jsx("h1", {
					className: "mt-4 max-w-4xl text-4xl font-bold leading-tight sm:text-6xl",
					children: "Useful money guidance for everyday decisions."
				}),
				/* @__PURE__ */ jsx("p", {
					className: "mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground",
					children: "Straightforward reading on short-term borrowing, salary planning, repayments, digital safety and the questions worth asking before you accept a loan."
				})
			]
		})
	}), /* @__PURE__ */ jsxs("section", {
		className: "mx-auto max-w-6xl px-5 py-16 sm:py-24",
		children: [/* @__PURE__ */ jsxs("div", {
			className: "flex items-end justify-between gap-5",
			children: [/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", {
				className: "section-kicker",
				children: "Latest articles"
			}), /* @__PURE__ */ jsx("h2", {
				className: "mt-4 text-3xl font-bold sm:text-5xl",
				children: "Read before you borrow."
			})] }), /* @__PURE__ */ jsx(BookOpen, { className: "hidden h-10 w-10 text-primary sm:block" })]
		}), /* @__PURE__ */ jsx("div", {
			className: "mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3",
			children: posts.map((post) => /* @__PURE__ */ jsxs("article", {
				className: "card-lift overflow-hidden rounded-2xl border border-border bg-card",
				children: [/* @__PURE__ */ jsx("img", {
					src: post.image,
					alt: post.alt,
					className: "h-52 w-full object-cover"
				}), /* @__PURE__ */ jsxs("div", {
					className: "p-6 sm:p-7",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "flex flex-wrap items-center justify-between gap-3 text-xs font-bold uppercase tracking-[0.1em] text-primary",
							children: [/* @__PURE__ */ jsx("span", { children: post.category }), /* @__PURE__ */ jsxs("span", {
								className: "inline-flex items-center gap-1 text-muted-foreground",
								children: [/* @__PURE__ */ jsx(CalendarDays, { className: "h-3.5 w-3.5" }), post.date]
							})]
						}),
						/* @__PURE__ */ jsx("h3", {
							className: "mt-5 text-2xl font-bold text-ink",
							children: post.title
						}),
						/* @__PURE__ */ jsx("p", {
							className: "mt-3 leading-relaxed text-muted-foreground",
							children: post.excerpt
						}),
						/* @__PURE__ */ jsxs(Link, {
							to: "/rates-terms",
							className: "mt-6 inline-flex items-center gap-2 text-sm font-bold text-primary",
							children: ["Read article ", /* @__PURE__ */ jsx(ArrowRight, { className: "h-4 w-4" })]
						})
					]
				})]
			}, post.title))
		})]
	})] });
}
//#endregion
export { Blog as component };
