let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { Link } from "@tanstack/react-router";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/components/legal-page.tsx
function LegalPage({ title, eyebrow, intro, sections }) {
	return /* @__PURE__ */ jsxs(Page, { children: [/* @__PURE__ */ jsx("section", {
		className: "page-hero",
		children: /* @__PURE__ */ jsxs("div", {
			className: "relative z-10 mx-auto max-w-4xl px-5 py-16 sm:py-20",
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "section-kicker",
					children: eyebrow
				}),
				/* @__PURE__ */ jsx("h1", {
					className: "mt-4 text-4xl font-bold sm:text-6xl",
					children: title
				}),
				/* @__PURE__ */ jsx("p", {
					className: "mt-5 max-w-3xl text-lg leading-relaxed text-muted-foreground",
					children: intro
				}),

			]
		})
	}), /* @__PURE__ */ jsxs("main", {
		className: "mx-auto grid max-w-6xl gap-8 px-5 py-14 lg:grid-cols-[0.7fr_1.3fr] lg:py-20",
		children: [/* @__PURE__ */ jsxs("aside", {
			className: "h-fit rounded-2xl border border-border bg-secondary p-6 lg:sticky lg:top-8",
			children: [/* @__PURE__ */ jsx("p", {
				className: "text-xs font-bold uppercase tracking-[0.14em] text-primary",
				children: "On this page"
			}), /* @__PURE__ */ jsx("nav", {
				className: "mt-4 grid gap-2",
				children: sections.map((section, index) => /* @__PURE__ */ jsx("a", {
					href: `#section-${index + 1}`,
					className: "rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-card hover:text-primary",
					children: section.title
				}, section.title))
			})]
		}), /* @__PURE__ */ jsxs("article", {
			className: "legal-copy rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-10",
			children: [
				sections.map((section, index) => /* @__PURE__ */ jsxs("section", {
					id: `section-${index + 1}`,
					className: "scroll-mt-8 border-b border-border pb-8 pt-2 first:pt-0 last:border-0 last:pb-0",
					children: [/* @__PURE__ */ jsx("h2", {
						className: "text-2xl font-bold text-ink",
						children: section.title
					}), /* @__PURE__ */ jsx("div", {
						className: "mt-4 text-sm leading-7 text-muted-foreground",
						children: section.children
					})]
				}, section.title)),
				/* @__PURE__ */ jsxs("div", {
					className: "mt-8 rounded-2xl bg-sand p-5 text-sm leading-relaxed text-ink/75",
					children: [
						"Questions about this policy? Contact ",
						/* @__PURE__ */ jsx("a", {
							className: "font-bold text-primary",
							href: "mailto:support@friendlysalary.com",
							children: "support@friendlysalary.com"
						}),
						" or call ",
						/* @__PURE__ */ jsx("a", {
							className: "font-bold text-primary",
							href: "tel:+917669100120",
							children: "+91 76691 00120"
						}),
						"."
					]
				}),
				/* @__PURE__ */ jsx("p", {
					className: "mt-8 text-sm text-muted-foreground",
					children: "For loan-specific terms, always refer to the lender-issued Sanction Letter, Loan Agreement and Key Fact Statement."
				}),
				/* @__PURE__ */ jsx(Link, {
					to: "/",
					className: "mt-5 inline-flex text-sm font-bold text-primary hover:underline",
					children: "Back to Friendly Salary home →"
				})
			]
		})]
	})] });
}
function LegalList({ items }) {
	return /* @__PURE__ */ jsx("ul", {
		className: "grid gap-3",
		children: items.map((item) => /* @__PURE__ */ jsxs("li", {
			className: "flex gap-3",
			children: [/* @__PURE__ */ jsx("span", { className: "mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" }), item]
		}, item))
	});
}
//#endregion
export { LegalPage as n, LegalList as t };
