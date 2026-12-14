let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { r as reviews } from "./router-BWZpS8FB.js";
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/routes/reviews.tsx?tsr-split=component
var breakdown = [
	{
		s: 5,
		p: 74
	},
	{
		s: 4,
		p: 18
	},
	{
		s: 3,
		p: 5
	},
	{
		s: 2,
		p: 2
	},
	{
		s: 1,
		p: 1
	}
];
function Reviews() {
	return /* @__PURE__ */ jsxs(Page, { children: [/* @__PURE__ */ jsx("section", {
		className: "page-hero",
		children: /* @__PURE__ */ jsxs("div", {
			className: "relative z-10 mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[.8fr_1.2fr]",
			children: [/* @__PURE__ */ jsxs("div", { children: [
				/* @__PURE__ */ jsx("span", {
					className: "section-kicker",
					children: "Real borrower stories"
				}),
				/* @__PURE__ */ jsx("h1", {
					className: "text-4xl font-semibold sm:text-5xl",
					children: "What borrowers say"
				}),
				/* @__PURE__ */ jsx("p", {
					className: "mt-4 text-lg text-muted-foreground",
					children: "4.6 out of 5, based on 4,812 borrower reviews from salaried customers across India."
				})
			] }), /* @__PURE__ */ jsx("div", {
				className: "rounded-2xl border border-border bg-card p-6",
				children: breakdown.map((b) => /* @__PURE__ */ jsxs("div", {
					className: "flex items-center gap-3 py-1.5 text-sm",
					children: [
						/* @__PURE__ */ jsxs("span", {
							className: "w-10 text-muted-foreground",
							children: [b.s, " ★"]
						}),
						/* @__PURE__ */ jsx("div", {
							className: "h-2 flex-1 rounded-full bg-sand",
							children: /* @__PURE__ */ jsx("div", {
								className: "bg-saffron h-2 rounded-full",
								style: { width: `${b.p}%` }
							})
						}),
						/* @__PURE__ */ jsxs("span", {
							className: "w-10 text-right text-muted-foreground",
							children: [b.p, "%"]
						})
					]
				}, b.s))
			})]
		})
	}), /* @__PURE__ */ jsx("section", {
		className: "mx-auto max-w-6xl px-5 py-16",
		children: /* @__PURE__ */ jsx("div", {
			className: "grid gap-6 md:grid-cols-2",
			children: reviews.map((r) => /* @__PURE__ */ jsxs("figure", {
				className: "card-lift rounded-2xl border border-border bg-card p-7",
				children: [
					/* @__PURE__ */ jsxs("div", {
						className: "flex items-center justify-between",
						children: [/* @__PURE__ */ jsxs("span", {
							className: "text-marigold",
							children: ["★".repeat(r.rating), /* @__PURE__ */ jsx("span", {
								className: "text-border",
								children: "★".repeat(5 - r.rating)
							})]
						}), /* @__PURE__ */ jsx("span", {
							className: "rounded-full bg-sand px-3 py-1 text-xs text-muted-foreground",
							children: r.tag
						})]
					}),
					/* @__PURE__ */ jsx("blockquote", {
						className: "mt-4 leading-relaxed",
						children: r.text
					}),
					/* @__PURE__ */ jsxs("figcaption", {
						className: "mt-5 text-sm font-semibold",
						children: [r.name, /* @__PURE__ */ jsx("span", {
							className: "block text-xs font-normal text-muted-foreground",
							children: r.city
						})]
					})
				]
			}, r.name))
		})
	})] });
}
//#endregion
export { Reviews as component };
