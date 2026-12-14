let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { Link } from "@tanstack/react-router";
import { jsx, jsxs } from "react/jsx-runtime";
import { ArrowRight, MapPin } from "lucide-react";
//#region src/routes/coverage.tsx?tsr-split=component
var points = [
	[
		250,
		58,
		"Jammu & Kashmir"
	],
	[
		218,
		132,
		"Punjab"
	],
	[
		137,
		210,
		"Rajasthan"
	],
	[
		304,
		190,
		"Uttar Pradesh"
	],
	[
		88,
		291,
		"Gujarat"
	],
	[
		250,
		286,
		"Madhya Pradesh"
	],
	[
		373,
		288,
		"West Bengal"
	],
	[
		474,
		198,
		"Assam"
	],
	[
		169,
		380,
		"Maharashtra"
	],
	[
		303,
		418,
		"Telangana"
	],
	[
		185,
		483,
		"Karnataka"
	],
	[
		207,
		570,
		"Kerala"
	],
	[
		312,
		559,
		"Tamil Nadu"
	]
];
function IndiaMap() {
	return /* @__PURE__ */ jsxs("svg", {
		viewBox: "0 0 560 640",
		className: "coverage-svg",
		role: "img",
		"aria-label": "Illustrated map of India showing Friendly Salary coverage",
		children: [
			/* @__PURE__ */ jsxs("defs", { children: [/* @__PURE__ */ jsxs("linearGradient", {
				id: "coverage-india-fill",
				x1: "0",
				y1: "0",
				x2: "1",
				y2: "1",
				children: [/* @__PURE__ */ jsx("stop", {
					offset: "0",
					stopColor: "#ffe7c2"
				}), /* @__PURE__ */ jsx("stop", {
					offset: "1",
					stopColor: "#ffc671"
				})]
			}), /* @__PURE__ */ jsx("filter", {
				id: "coverage-map-shadow",
				x: "-30%",
				y: "-20%",
				width: "160%",
				height: "160%",
				children: /* @__PURE__ */ jsx("feDropShadow", {
					dx: "0",
					dy: "9",
					stdDeviation: "6",
					floodColor: "#a45d1f",
					floodOpacity: ".28"
				})
			})] }),
			/* @__PURE__ */ jsx("path", {
				className: "india-outline",
				filter: "url(#coverage-map-shadow)",
				d: "M239 17 276 37 292 67 328 75 348 101 342 127 365 151 394 178 430 181 458 198 490 218 480 245 449 249 434 274 416 282 421 313 407 342 388 353 375 385 353 408 338 443 321 484 305 522 286 557 270 601 249 621 229 602 215 567 201 534 185 505 170 476 153 445 137 412 120 384 107 350 88 327 67 307 50 285 60 263 80 244 93 218 109 194 126 164 143 136 158 108 178 89 190 62 215 52Z"
			}),
			/* @__PURE__ */ jsx("path", {
				className: "india-border-detail",
				d: "M190 63 224 94 213 132 242 161 282 170 315 207 347 224 339 260 313 280 301 320 276 340 254 373 234 405 211 440 203 478 M143 137 179 154 158 192 181 226 160 269 128 292 118 335 M365 152 347 188 376 216 388 251 361 284 377 322 350 352 332 387 M201 534 229 526 250 498 277 486 305 522"
			}),
			/* @__PURE__ */ jsx("path", {
				className: "island-detail",
				d: "M77 508 66 526 60 547 M87 516 79 539 74 558"
			}),
			points.map(([x, y, label]) => /* @__PURE__ */ jsxs("g", {
				className: "coverage-pin",
				transform: `translate(${x} ${y})`,
				children: [
					/* @__PURE__ */ jsx("path", { d: "M0 18C-16 0-16-16 0-16S16 0 0 18Z" }),
					/* @__PURE__ */ jsx("circle", {
						cy: "-4",
						r: "6"
					}),
					/* @__PURE__ */ jsx("text", {
						x: "19",
						y: "1",
						children: label
					})
				]
			}, label))
		]
	});
}
function Coverage() {
	return /* @__PURE__ */ jsxs(Page, { children: [/* @__PURE__ */ jsx("section", {
		className: "coverage-page-hero",
		children: /* @__PURE__ */ jsxs("div", {
			className: "mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24",
			children: [
				/* @__PURE__ */ jsx("span", {
					className: "section-kicker text-[#9b4e16] before:bg-[#9b4e16]",
					children: "India coverage"
				}),
				/* @__PURE__ */ jsx("h1", {
					className: "mt-4 max-w-4xl text-4xl font-bold leading-tight text-[#271d17] sm:text-6xl",
					children: "Financial support, wherever life takes you."
				}),
				/* @__PURE__ */ jsx("p", {
					className: "mt-6 max-w-2xl text-lg leading-relaxed text-[#654d3c]",
					children: "Friendly Salary helps eligible borrowers connect with regulated lending partners across 320+ cities and towns in India."
				})
			]
		})
	}), /* @__PURE__ */ jsx("section", {
		className: "coverage-page-surface",
		children: /* @__PURE__ */ jsxs("div", {
			className: "mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.75fr_1.25fr] lg:gap-4 lg:py-24",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "max-w-md",
				children: [
					/* @__PURE__ */ jsx("div", {
						className: "flex h-12 w-12 items-center justify-center rounded-full bg-[#ff8618] text-white shadow-[0_9px_20px_-8px_#a45d1f]",
						children: /* @__PURE__ */ jsx(MapPin, {
							className: "h-6 w-6",
							fill: "currentColor"
						})
					}),
					/* @__PURE__ */ jsx("h2", {
						className: "mt-7 text-3xl font-bold leading-tight text-ink sm:text-5xl",
						children: "Closer to your city. Clearer when it matters."
					}),
					/* @__PURE__ */ jsx("p", {
						className: "mt-5 text-base leading-relaxed text-muted-foreground",
						children: "Our digital application is available from anywhere in India. Enter your details online, check the available offer and review the repayment terms before you accept."
					}),
					/* @__PURE__ */ jsxs("a", { href: "/apply",
						className: "btn-saffron focus-ring mt-7",
						children: ["Apply now ", /* @__PURE__ */ jsx(ArrowRight, { className: "h-4 w-4" })]
					})
				]
			}), /* @__PURE__ */ jsx("div", {
				className: "coverage-map-wrap",
				children: /* @__PURE__ */ jsx(IndiaMap, {})
			})]
		})
	})] });
}
//#endregion
export { Coverage as component };
