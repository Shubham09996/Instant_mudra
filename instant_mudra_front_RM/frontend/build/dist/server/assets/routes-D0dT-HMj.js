let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as faqs, r as reviews } from "./router-BWZpS8FB.js";
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { t as heroImg_default } from "./heroImg-glnWPqN-.js";
import { t as EmiCalculator } from "./emi-calculator-BSEuRXxO.js";
import { i as AccordionTrigger, n as AccordionContent, r as AccordionItem, t as Accordion } from "./accordion-CbnZNSNs.js";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { jsx, jsxs } from "react/jsx-runtime";
import { FileText, Smartphone, Upload, WalletCards } from "lucide-react";
//#region src/components/reveal.tsx
/** Fades + lifts children into view on scroll. Respects reduced-motion. */
function Reveal({ children, delay = 0, className = "" }) {
	const ref = useRef(null);
	const [shown, setShown] = useState(false);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			setShown(true);
			return;
		}
		const io = new IntersectionObserver((entries) => {
			for (const e of entries) if (e.isIntersecting) {
				setShown(true);
				io.disconnect();
			}
		}, {
			rootMargin: "0px 0px -10% 0px",
			threshold: .05
		});
		io.observe(el);
		return () => io.disconnect();
	}, []);
	return /* @__PURE__ */ jsx("div", {
		ref,
		style: { transitionDelay: `${delay}ms` },
		className: `reveal ${shown ? "reveal-in" : ""} ${className}`,
		children
	});
}
//#endregion
//#region src/routes/index.tsx?tsr-split=component
var stats = [
	{
		v: "₹80 Cr+",
		l: "disbursed since 2019"
	},
	{
		v: "4.6 / 5",
		l: "average borrower rating"
	},
	{
		v: "60 mins",
		l: "median approval time"
	},
	{
		v: "320+",
		l: "cities and towns served"
	}
];
var steps = [
	{
		n: "01",
		icon: Smartphone,
		t: "Sign up on mobile",
		d: "Start online in minutes with your basic details and mobile number."
	},
	{
		n: "02",
		icon: FileText,
		t: "Choose your loan",
		d: "Select your amount, repayment days and share your application details."
	},
	{
		n: "03",
		icon: Upload,
		t: "Upload documents",
		d: "Complete Aadhaar e-KYC and securely upload the required documents."
	},
	{
		n: "04",
		icon: WalletCards,
		t: "Money to your account",
		d: "Accept the Key Fact Statement and receive funds in your bank account."
	}
];
var uses = [
	{
		icon: "🪔",
		t: "Festival & shaadi",
		d: "Diwali, Eid, Pujo, Onam, Pongal and shaadi ke shagun."
	},
	{
		icon: "🏥",
		t: "Medical emergency",
		d: "Hospital deposits and surgeries when insurance falls short."
	},
	{
		icon: "📚",
		t: "Education fees",
		d: "Semester fees, coaching classes, hostel deposits."
	},
	{
		icon: "🛺",
		t: "Business & dukaan",
		d: "Stock for the season, a new freezer, a delivery vehicle."
	},
	{
		icon: "🏠",
		t: "Ghar ka kaam",
		d: "Repairs, painting, rent deposit before you shift."
	},
	{
		icon: "✈️",
		t: "Travel & yatra",
		d: "Char Dham, Vaishno Devi or that long-pending family trip."
	}
];
function Stars({ n }) {
	return /* @__PURE__ */ jsxs("span", {
		"aria-label": `${n} out of 5 stars`,
		className: "text-marigold",
		children: ["★".repeat(n), /* @__PURE__ */ jsx("span", {
			className: "text-border",
			children: "★".repeat(5 - n)
		})]
	});
}
function Initials({ name }) {
	const i = name.split(" ").map((w) => w[0]).slice(0, 2).join("");
	return /* @__PURE__ */ jsx("span", {
		className: "bg-saffron flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-primary-foreground",
		children: i
	});
}
function Home() {
	return /* @__PURE__ */ jsxs(Page, { children: [
		/* @__PURE__ */ jsx("section", {
			className: "hero-mint relative overflow-hidden",
			children: /* @__PURE__ */ jsxs("div", {
				className: "relative mx-auto grid min-h-[34rem] max-w-[1560px] items-center gap-5 px-5 pb-8 pt-12 sm:px-8 sm:pb-12 sm:pt-16 min-[700px]:min-h-0 min-[700px]:grid-cols-[1.1fr_0.9fr] min-[700px]:px-8 min-[700px]:pb-8 min-[700px]:pt-8 lg:px-14",
				children: [/* @__PURE__ */ jsxs(Reveal, { children: [
					/* @__PURE__ */ jsx("span", {
						className: "section-kicker text-peacock before:bg-peacock",
						children: "Fast financial support"
					}),
					/* @__PURE__ */ jsxs("h1", {
						className: "mt-4 max-w-2xl text-5xl leading-[0.98] font-bold text-ink sm:text-6xl min-[700px]:text-5xl xl:text-7xl",
						children: ["Need funds ", /* @__PURE__ */ jsx("span", {
							className: "text-primary",
							children: "right away?"
						})]
					}),
					/* @__PURE__ */ jsx("p", {
						className: "mt-5 max-w-xl text-lg font-medium leading-relaxed text-ink/75",
						children: "Quick financial support up to ₹2 lakh, without collateral or hidden charges. Apply online from anywhere with a 100% paperless process."
					}),
					/* @__PURE__ */ jsxs("a", { href: "/apply",
						className: "btn-saffron focus-ring mt-6 text-base font-bold sm:text-lg",
						children: [
							"Get an instant loan in ",
							/* @__PURE__ */ jsx("span", {
								className: "text-white font-extrabold",
								children: "10 minutes"
							}),
							" ⚡"
						]
					}),
					/* @__PURE__ */ jsx("p", {
						className: "mt-4 text-xs font-semibold uppercase tracking-[0.12em] text-peacock/65",
						children: "Secure application · RBI-registered NBFC partners"
					})
				] }), /* @__PURE__ */ jsx(Reveal, {
					delay: 120,
					children: /* @__PURE__ */ jsx("div", {
						className: "hero-image-wrap relative mx-auto h-[22rem] w-full max-w-[34rem] min-[700px]:h-[25rem] lg:h-[30rem]",
						children: /* @__PURE__ */ jsx("img", {
							src: heroImg_default,
							width: 832,
							height: 800,
							alt: "Smiling man using a mobile phone",
							className: "absolute bottom-[-2rem] right-[-1rem] h-[25rem] w-auto max-w-none object-contain min-[700px]:h-[28rem] lg:bottom-[-4rem] lg:h-[34rem] xl:h-[38rem]"
						})
					})
				})]
			})
		}),
		/* @__PURE__ */ jsx("section", {
			className: "stats-band border-y border-border",
			children: /* @__PURE__ */ jsxs("div", {
				className: "mx-auto grid max-w-6xl grid-cols-2 gap-x-5 gap-y-7 px-5 py-8 sm:grid-cols-[0.8fr_1fr_1fr] sm:gap-0 sm:px-8 sm:py-9 lg:grid-cols-[0.78fr_repeat(4,1fr)]",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "stats-intro col-span-2 sm:col-span-3 lg:col-span-1 pb-3 sm:pb-0",
					children: [/* @__PURE__ */ jsx("span", {
						className: "section-kicker text-primary before:bg-primary",
						children: "Trusted across India"
					}), /* @__PURE__ */ jsx("p", {
						className: "mt-2 max-w-[15rem] text-sm leading-relaxed text-muted-foreground",
						children: "Clear terms, quick decisions and support when you need it."
					})]
				}), stats.map((s) => /* @__PURE__ */ jsxs("div", {
					className: "stats-item",
					children: [/* @__PURE__ */ jsx("p", {
						className: "font-display text-3xl font-bold tracking-tight text-ink sm:text-[2.15rem]",
						children: s.v
					}), /* @__PURE__ */ jsx("p", {
						className: "mt-1 text-xs font-medium leading-relaxed text-muted-foreground sm:text-sm",
						children: s.l
					})]
				}, s.l))]
			})
		}),
		/* @__PURE__ */ jsx("section", {
			className: "bg-secondary py-20",
			children: /* @__PURE__ */ jsxs("div", {
				className: "mx-auto grid max-w-[1320px] gap-8 px-5 sm:px-8 lg:grid-cols-[0.62fr_1.38fr] lg:items-center lg:gap-10 lg:px-10",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "lg:max-w-sm lg:pl-2",
					children: [
						/* @__PURE__ */ jsx("span", {
							className: "section-kicker",
							children: "Your quick estimate"
						}),
						/* @__PURE__ */ jsx("h2", {
							className: "mt-4 text-3xl font-semibold leading-tight sm:text-4xl",
							children: "Know your repayment before you apply."
						}),
						/* @__PURE__ */ jsx("p", {
							className: "mt-4 max-w-sm leading-relaxed text-muted-foreground",
							children: "Move the sliders to see exactly how much interest you pay at a fixed 1% per day."
						})
					]
				}), /* @__PURE__ */ jsx(Reveal, {
					className: "w-full",
					children: /* @__PURE__ */ jsx(EmiCalculator, {})
				})]
			})
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "mx-auto max-w-6xl px-5 py-20",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "flex flex-wrap items-end justify-between gap-6",
				children: [/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", {
					className: "section-kicker",
					children: "Made for real life"
				}), /* @__PURE__ */ jsx("h2", {
					className: "mt-4 max-w-xl text-3xl font-semibold sm:text-4xl",
					children: "One loan. Many ways forward."
				})] }), /* @__PURE__ */ jsx("p", {
					className: "max-w-sm text-sm leading-relaxed text-muted-foreground",
					children: "From an urgent hospital deposit to a season of new stock, choose a repayment plan that fits your month."
				})]
			}), /* @__PURE__ */ jsx("div", {
				className: "mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4",
				children: uses.map((u, i) => /* @__PURE__ */ jsx(Reveal, {
					delay: i * 70,
					className: i === 0 ? "lg:col-span-2" : "",
					children: /* @__PURE__ */ jsxs("div", {
						className: `card-lift h-full rounded-2xl border border-border p-6 ${i === 0 ? "bg-ink text-background" : "bg-sand"}`,
						children: [
							/* @__PURE__ */ jsx("span", {
								className: "text-3xl",
								children: u.icon
							}),
							/* @__PURE__ */ jsx("h3", {
								className: "mt-8 text-lg font-semibold",
								children: u.t
							}),
							/* @__PURE__ */ jsx("p", {
								className: `mt-2 text-sm ${i === 0 ? "text-background/65" : "text-muted-foreground"}`,
								children: u.d
							})
						]
					})
				}, u.t))
			})]
		}),
		/* @__PURE__ */ jsx("section", {
			className: "bg-sand py-20",
			children: /* @__PURE__ */ jsxs("div", {
				className: "mx-auto max-w-6xl px-5",
				children: [
					/* @__PURE__ */ jsxs("div", {
						className: "mx-auto max-w-3xl text-center",
						children: [
							/* @__PURE__ */ jsx("span", {
								className: "section-kicker",
								children: "Simple by design"
							}),
							/* @__PURE__ */ jsx("h2", {
								className: "mt-4 text-3xl font-semibold sm:text-5xl",
								children: "Resolve your money needs in four simple steps."
							}),
							/* @__PURE__ */ jsx("p", {
								className: "mt-4 text-muted-foreground",
								children: "From a quick sign-up to money in your account, everything happens online."
							})
						]
					}),
					/* @__PURE__ */ jsx("div", {
						className: "process-grid mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5",
						children: steps.map((s, i) => {
							const Icon = s.icon;
							return /* @__PURE__ */ jsxs(Reveal, {
								delay: i * 90,
								className: "process-step relative text-center",
								children: [
									/* @__PURE__ */ jsxs("div", {
										className: "relative mx-auto flex h-36 w-36 items-center justify-center rounded-[2.25rem] border border-primary/10 bg-card shadow-[0_20px_40px_-26px_oklch(0.2_0.075_280_/_0.45)]",
										children: [/* @__PURE__ */ jsx("div", {
											className: "flex h-20 w-20 items-center justify-center rounded-full bg-secondary text-primary",
											children: /* @__PURE__ */ jsx(Icon, {
												className: "h-9 w-9",
												strokeWidth: 1.7
											})
										}), /* @__PURE__ */ jsx("span", {
											className: "absolute -bottom-4 flex h-11 w-11 items-center justify-center rounded-full bg-primary font-display text-lg font-bold text-primary-foreground shadow-warm",
											children: s.n
										})]
									}),
									/* @__PURE__ */ jsx("h3", {
										className: "mx-auto mt-8 max-w-44 text-lg font-bold leading-snug",
										children: s.t
									}),
									/* @__PURE__ */ jsx("p", {
										className: "mx-auto mt-2 max-w-52 text-sm leading-relaxed text-muted-foreground",
										children: s.d
									})
								]
							}, s.n);
						})
					}),
					/* @__PURE__ */ jsx("div", {
						className: "mt-10 text-center",
						children: /* @__PURE__ */ jsxs("a", { href: "/apply",
							className: "btn-saffron focus-ring",
							children: "Start your application ↗"
						})
					})
				]
			})
		}),
		/* @__PURE__ */ jsxs("section", {
			className: "mx-auto max-w-6xl px-5 py-20",
			children: [/* @__PURE__ */ jsxs("div", {
				className: "flex flex-wrap items-end justify-between gap-4",
				children: [/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", {
					className: "section-kicker",
					children: "Borrower notes"
				}), /* @__PURE__ */ jsx("h2", {
					className: "mt-4 text-3xl font-semibold sm:text-4xl",
					children: "Trusted when it counts."
				})] }), /* @__PURE__ */ jsx(Link, {
					to: "/reviews",
					className: "link-underline focus-ring rounded text-sm font-semibold text-primary",
					children: "See all reviews ↗"
				})]
			}), /* @__PURE__ */ jsxs("div", {
				className: "review-marquee mt-10",
				children: [/* @__PURE__ */ jsx("div", {
					className: "review-track review-track-forward",
					children: [...reviews.slice(0, 3), ...reviews.slice(0, 3)].map((r, i) => /* @__PURE__ */ jsxs("figure", {
						className: "w-[18rem] shrink-0 rounded-2xl border border-border bg-card p-6 sm:w-[22rem]",
						children: [
							/* @__PURE__ */ jsx(Stars, { n: r.rating }),
							/* @__PURE__ */ jsxs("blockquote", {
								className: "mt-4 text-sm leading-relaxed",
								children: [
									"“",
									r.text,
									"”"
								]
							}),
							/* @__PURE__ */ jsxs("figcaption", {
								className: "mt-6 flex items-center gap-3 text-sm font-semibold",
								children: [/* @__PURE__ */ jsx(Initials, { name: r.name }), /* @__PURE__ */ jsxs("span", { children: [r.name, /* @__PURE__ */ jsx("span", {
									className: "block text-xs font-normal text-muted-foreground",
									children: r.city
								})] })]
							})
						]
					}, `${r.name}-forward-${i}`))
				}), /* @__PURE__ */ jsx("div", {
					className: "review-track review-track-reverse mt-4",
					children: [...reviews.slice(3), ...reviews.slice(3)].map((r, i) => /* @__PURE__ */ jsxs("figure", {
						className: "w-[18rem] shrink-0 rounded-2xl border border-border bg-sand p-6 sm:w-[22rem]",
						children: [
							/* @__PURE__ */ jsx(Stars, { n: r.rating }),
							/* @__PURE__ */ jsxs("blockquote", {
								className: "mt-4 text-sm leading-relaxed",
								children: [
									"“",
									r.text,
									"”"
								]
							}),
							/* @__PURE__ */ jsxs("figcaption", {
								className: "mt-6 flex items-center gap-3 text-sm font-semibold",
								children: [/* @__PURE__ */ jsx(Initials, { name: r.name }), /* @__PURE__ */ jsxs("span", { children: [r.name, /* @__PURE__ */ jsx("span", {
									className: "block text-xs font-normal text-muted-foreground",
									children: r.city
								})] })]
							})
						]
					}, `${r.name}-reverse-${i}`))
				})]
			})]
		}),
		/* @__PURE__ */ jsx("section", {
			className: "faq-surface py-20",
			children: /* @__PURE__ */ jsxs("div", {
				className: "mx-auto max-w-6xl px-5",
				children: [/* @__PURE__ */ jsxs("div", {
					className: "flex flex-wrap items-end justify-between gap-5",
					children: [/* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("span", {
						className: "section-kicker",
						children: "Clear answers"
					}), /* @__PURE__ */ jsx("h2", {
						className: "mt-4 text-3xl font-semibold sm:text-4xl",
						children: "Questions before you apply?"
					})] }), /* @__PURE__ */ jsx(Link, {
						to: "/faq",
						className: "link-underline focus-ring rounded text-sm font-semibold text-primary",
						children: "View all FAQs ↗"
					})]
				}), /* @__PURE__ */ jsx("div", {
					className: "mt-10 grid gap-4 lg:grid-cols-2 lg:gap-6",
					children: [faqs.slice(0, 3), faqs.slice(3, 6)].map((group, index) => /* @__PURE__ */ jsx(Accordion, {
						type: "single",
						collapsible: true,
						className: "space-y-3",
						children: group.map((f) => /* @__PURE__ */ jsxs(AccordionItem, {
							value: f.q,
							className: "rounded-xl border border-primary/15 bg-card px-5 shadow-sm",
							children: [/* @__PURE__ */ jsx(AccordionTrigger, {
								className: "text-left text-sm font-semibold hover:text-primary sm:text-base",
								children: f.q
							}), /* @__PURE__ */ jsx(AccordionContent, {
								className: "text-sm leading-relaxed text-muted-foreground",
								children: f.a
							})]
						}, f.q))
					}, index))
				})]
			})
		})
	] });
}
//#endregion
export { Home as component };
