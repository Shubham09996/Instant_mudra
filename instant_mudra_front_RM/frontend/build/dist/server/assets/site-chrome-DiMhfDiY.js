let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import * as React from "react";
import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { jsx, jsxs } from "react/jsx-runtime";
import { AlertTriangle, Zap, ShoppingBag, RotateCcw, Users, ArrowRight, ChevronRight, LayoutDashboard, LogOut, BookOpen, BriefcaseBusiness, Calculator, CheckCircle2, CircleHelp, FileText, House, Info, LockKeyhole, Mail, MapPinned, Menu, Phone, ShieldCheck, X } from "lucide-react";
import * as SheetPrimitive from "@radix-ui/react-dialog";
import { cva } from "class-variance-authority";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
//#region src/lib/utils.ts
function cn(...inputs) {
	return twMerge(clsx(inputs));
}
//#endregion
//#region src/components/ui/sheet.tsx
var Sheet = SheetPrimitive.Root;
var SheetTrigger = SheetPrimitive.Trigger;
var SheetPortal = SheetPrimitive.Portal;
var SheetOverlay = React.forwardRef(({ className, ...props }, ref) => /* @__PURE__ */ jsx(SheetPrimitive.Overlay, {
	className: cn("fixed inset-0 z-[99] bg-slate-950/70 backdrop-blur-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0", className),
	style: { backgroundColor: "rgba(15, 23, 42, 0.7)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", zIndex: 99 },
	...props,
	ref
}));
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName;
var sheetVariants = cva("fixed z-50 gap-4 bg-background p-6 shadow-lg transition ease-in-out data-[state=closed]:duration-300 data-[state=open]:duration-500 data-[state=open]:animate-in data-[state=closed]:animate-out", {
	variants: { side: {
		top: "inset-x-0 top-0 border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
		bottom: "inset-x-0 bottom-0 border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
		left: "inset-y-0 left-0 h-full w-3/4 border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm",
		right: "inset-y-0 right-0 h-full w-3/4 border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-sm"
	} },
	defaultVariants: { side: "right" }
});
var SheetContent = React.forwardRef(({ side = "bottom", className, children, ...props }, ref) => /* @__PURE__ */ jsxs(SheetPortal, { children: [/* @__PURE__ */ jsx(SheetOverlay, {}), /* @__PURE__ */ jsxs(SheetPrimitive.Content, {
	ref,
	className: cn("fixed inset-x-0 bottom-0 z-[100] max-h-[85vh] rounded-t-[32px] bg-white p-6 pb-10 border-t border-slate-200 shadow-[0_-16px_50px_rgba(0,0,0,0.35)] overflow-y-auto outline-none transition ease-in-out data-[state=closed]:duration-300 data-[state=open]:duration-500 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom", className),
	style: { backgroundColor: "#ffffff", background: "#ffffff", opacity: 1, zIndex: 100, color: "#0f172a", ...(props.style || {}) },
	...props,
	children: [/* @__PURE__ */ jsxs(SheetPrimitive.Close, {
		className: "absolute right-5 top-5 h-9 w-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200 cursor-pointer transition-colors focus:outline-none z-10",
		children: [/* @__PURE__ */ jsx(X, { className: "h-5 w-5 text-slate-700" }), /* @__PURE__ */ jsx("span", {
			className: "sr-only",
			children: "Close"
		})]
	}), children]
})] }));
SheetContent.displayName = SheetPrimitive.Content.displayName;
var SheetHeader = ({ className, ...props }) => /* @__PURE__ */ jsx("div", {
	className: cn("flex flex-col space-y-2 text-center sm:text-left", className),
	...props
});
SheetHeader.displayName = "SheetHeader";
var SheetFooter = ({ className, ...props }) => /* @__PURE__ */ jsx("div", {
	className: cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className),
	...props
});
SheetFooter.displayName = "SheetFooter";
var SheetTitle = React.forwardRef(({ className, ...props }, ref) => /* @__PURE__ */ jsx(SheetPrimitive.Title, {
	ref,
	className: cn("text-lg font-semibold text-foreground", className),
	...props
}));
SheetTitle.displayName = SheetPrimitive.Title.displayName;
var SheetDescription = React.forwardRef(({ className, ...props }, ref) => /* @__PURE__ */ jsx(SheetPrimitive.Description, {
	ref,
	className: cn("text-sm text-muted-foreground", className),
	...props
}));
SheetDescription.displayName = SheetPrimitive.Description.displayName;
//#endregion
//#region src/assets/friendly-salary-logo.png?v=20261116
var brand_logo_default = "/assets/friendly-salary-logo.png?v=20261116";
//#endregion
//#region src/components/site-chrome.tsx
var nav = [
	{ to: "/", label: "Home", icon: House },
	{ to: "/about", label: "About Us", icon: Info },
	{ to: "/calculator", label: "Calculator", icon: Calculator },
	{ to: "/rates-terms", label: "Rates & Terms", icon: FileText },
	{ to: "/faq", label: "FAQ", icon: CircleHelp },
	{ to: "/repay", label: "Repay Loan", icon: CircleHelp },
	{ to: "/contact", label: "Contact", icon: Mail }
];
var mobileNav = [
	{ to: "/", label: "Home", icon: House },
	{ to: "/about", label: "About Us", icon: Info },
	{ to: "/loans", label: "Our Services", icon: BriefcaseBusiness },
	{ to: "/calculator", label: "Loan Calculator", icon: Calculator },
	{ to: "/rates-terms", label: "Rates & Terms", icon: FileText },
	{ to: "/blog", label: "Blog", icon: BookOpen },
	{ href: "/repay", label: "Repay Loan", icon: CircleHelp },
	{ to: "/faq", label: "FAQ", icon: CircleHelp },
	{ to: "/coverage", label: "India Coverage", icon: MapPinned },
	{ to: "/contact", label: "Contact Us", icon: Mail }
];
function Header() {
	const [menuOpen, setMenuOpen] = useState(false);
	const [isClosing, setIsClosing] = useState(false);
	const [isAuth, setIsAuth] = useState(false);
	useEffect(() => {
		if (typeof window !== "undefined") {
			const token = localStorage.getItem("appToken") || localStorage.getItem("token");
			const userId = localStorage.getItem("appUserId") || localStorage.getItem("userId");
			setIsAuth(Boolean(token && userId));
		}
	}, []);
	useEffect(() => {
		if (menuOpen) {
			document.body.style.overflow = "hidden";
		} else {
			document.body.style.overflow = "";
		}
		return () => { document.body.style.overflow = ""; };
	}, [menuOpen]);
	const closeMenuSmoothly = () => {
		setIsClosing(true);
		setTimeout(() => {
			setMenuOpen(false);
			setIsClosing(false);
		}, 280);
	};
	const openMenuSmoothly = () => {
		setIsClosing(false);
		setMenuOpen(true);
	};
	const handleLogout = () => {
		if (typeof window !== "undefined") {
			localStorage.removeItem("appToken");
			localStorage.removeItem("appUserId");
			localStorage.removeItem("token");
			localStorage.removeItem("userId");
			localStorage.removeItem("userName");
			localStorage.removeItem("fullName");
			window.location.href = "/login";
		}
	};
	const menuItems = [
		{ title: "How it works", href: "/loans", icon: Zap, iconColor: "#0d9488" },
		{ title: "Eligibility", href: "/rates-terms", icon: ShoppingBag, iconColor: "#0d9488" },
		{ title: "Calculator", href: "/calculator", icon: Calculator, iconColor: "#0d9488" },
		{ title: "FAQ", href: "/faq", icon: CircleHelp, iconColor: "#0d9488" },
		{ title: "Repayment", href: "/repay", icon: RotateCcw, iconColor: "#10b981" }
	];
	const dynamicNav = isAuth ? [
		{ to: "/loan-dashboard", label: "Dashboard" },
		{ to: "/calculator", label: "Calculator" },
		{ to: "/faq", label: "Support & FAQs" },
		{ to: "/contact", label: "Contact" }
	] : nav;
	return /* @__PURE__ */ jsxs(React.Fragment, {
		children: [
			/* @__PURE__ */ jsx("header", {
				className: "relative z-40 px-3 pt-3 sm:px-6 sm:pt-6",
				children: /* @__PURE__ */ jsxs("div", {
					className: "mx-auto flex max-w-[1560px] items-center justify-between gap-3 lg:gap-5 rounded-[1.35rem] border border-white/70 bg-card px-4 py-3 shadow-[0_12px_28px_-18px_oklch(0.2_0.075_280_/_0.5)] sm:px-6 lg:px-8",
					children: [
						isAuth ? /* @__PURE__ */ jsx("a", {
							href: "/loan-dashboard",
							className: "focus-ring flex items-center gap-2 rounded-lg shrink-0",
							children: /* @__PURE__ */ jsx("img", {
								src: brand_logo_default,
								width: 200,
								height: 53,
								alt: "Friendly Salary",
								className: "h-10 sm:h-11 md:h-12 lg:h-[3.25rem] w-auto object-contain"
							})
						}) : /* @__PURE__ */ jsx(Link, {
							to: "/",
							className: "focus-ring flex items-center gap-2 rounded-lg shrink-0",
							children: /* @__PURE__ */ jsx("img", {
								src: brand_logo_default,
								width: 200,
								height: 53,
								alt: "Friendly Salary",
								className: "h-10 sm:h-11 md:h-12 lg:h-[3.25rem] w-auto object-contain"
							})
						}),
						/* @__PURE__ */ jsx("nav", {
							className: "hidden items-center gap-4 lg:gap-5 xl:flex 2xl:gap-7 text-sm flex-nowrap shrink",
							children: dynamicNav.map((n) => (n.to === "/loan-dashboard" || n.to === "/repay" || n.to === "/login" || n.to === "/apply") ? /* @__PURE__ */ jsx("a", {
								href: n.to,
								className: "link-underline focus-ring rounded whitespace-nowrap font-bold text-[#080808] transition-colors hover:text-primary shrink-0",
								children: n.label
							}, n.to) : /* @__PURE__ */ jsx(Link, {
								to: n.to,
								activeOptions: { exact: n.to === "/" },
								activeProps: { className: "text-[#0d9488] font-black link-underline-active" },
								className: "link-underline focus-ring rounded whitespace-nowrap font-bold text-[#080808] transition-colors hover:text-primary shrink-0",
								children: n.label
							}, n.to))
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "flex items-center gap-2 lg:gap-2.5 shrink-0 flex-nowrap",
							children: [
								isAuth ? /* @__PURE__ */ jsxs("div", {
									className: "hidden items-center gap-2 xl:flex shrink-0 flex-nowrap",
									children: [
										/* @__PURE__ */ jsx("a", {
											href: "/loan-dashboard",
											className: "btn-dashboard",
											children: "Dashboard"
										}),
										/* @__PURE__ */ jsxs("button", {
											type: "button",
											onClick: handleLogout,
											className: "btn-signout whitespace-nowrap shrink-0",
											children: [
												/* @__PURE__ */ jsx(LogOut, { className: "h-4 w-4" }),
												"Sign Out"
											]
										})
									]
								}) : /* @__PURE__ */ jsxs("div", {
									className: "hidden items-center gap-2 xl:flex shrink-0 flex-nowrap",
									children: [
										/* @__PURE__ */ jsx("a", {
											href: "/login",
											className: "nav-btn-signin",
											children: "Sign In"
										}),
										/* @__PURE__ */ jsx("a", {
											href: "/apply",
											className: "nav-btn-apply",
											children: "Apply Now"
										}),
										/* @__PURE__ */ jsx("a", {
											href: "/repay",
											className: "nav-btn-repay",
											children: "Repay"
										})
									]
								}),
								/* @__PURE__ */ jsx("button", {
									type: "button",
									"aria-label": "Toggle Navigation Menu",
									onClick: () => (menuOpen ? closeMenuSmoothly() : openMenuSmoothly()),
									className: "xl:hidden flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 transition-all cursor-pointer shrink-0",
									children: /* @__PURE__ */ jsx(Menu, { className: "h-5 w-5 text-slate-700" })
								})
							]
						})
					]
				})
			}),
			menuOpen ? /* @__PURE__ */ jsxs("div", {
				className: "fl-drawer-wrapper",
				children: [
					/* @__PURE__ */ jsx("div", {
						className: "fl-drawer-backdrop",
						style: { opacity: isClosing ? 0 : 1 },
						onClick: closeMenuSmoothly
					}),
					/* @__PURE__ */ jsxs("div", {
						className: "fl-drawer-container",
						style: isClosing ? { transform: "translateY(100%)", transition: "transform 0.28s ease" } : {},
						children: [
							/* @__PURE__ */ jsx("div", { className: "fl-drawer-handle" }),
							/* @__PURE__ */ jsxs("div", {
								className: "fl-drawer-close-row",
								children: [
									/* @__PURE__ */ jsx("span", {
										style: { fontSize: "11px", fontWeight: "900", textTransform: "uppercase", letterSpacing: "0.06em", color: "#94a3b8" },
										children: isAuth ? "Customer Menu" : "Friendly Salary Menu"
									}),
									/* @__PURE__ */ jsx("button", {
										type: "button",
										onClick: closeMenuSmoothly,
										className: "fl-drawer-close-btn",
										"aria-label": "Close menu",
										children: /* @__PURE__ */ jsx(X, { style: { width: "15px", height: "15px" } })
									})
								]
							}),
							/* @__PURE__ */ jsx("div", {
								className: "fl-menu-list",
								children: menuItems.map((item) => /* @__PURE__ */ jsxs("a", {
									href: item.href,
									onClick: closeMenuSmoothly,
									className: "fl-menu-card",
									children: [
										/* @__PURE__ */ jsxs("div", {
											className: "fl-menu-card-left",
											children: [
												/* @__PURE__ */ jsx("div", {
													className: "fl-menu-card-icon",
													children: /* @__PURE__ */ jsx(item.icon, { style: { width: "20px", height: "20px", color: item.iconColor }, strokeWidth: 2 })
												}),
												/* @__PURE__ */ jsx("span", {
													className: "fl-menu-card-title",
													children: item.title
												})
											]
										}),
										/* @__PURE__ */ jsx(ChevronRight, { className: "fl-menu-chevron" })
									]
								}, item.title))
							}),
							/* @__PURE__ */ jsx("div", {
								className: "fl-bottom-actions",
								children: isAuth ? /* @__PURE__ */ jsxs(React.Fragment, {
									children: [
										/* @__PURE__ */ jsxs("a", {
											href: "/loan-dashboard",
											onClick: closeMenuSmoothly,
											className: "fl-btn-dashboard",
											children: [
												/* @__PURE__ */ jsx(LayoutDashboard, { style: { width: "16px", height: "16px" } }),
												/* @__PURE__ */ jsx("span", { children: "Dashboard" })
											]
										}),
										/* @__PURE__ */ jsxs("button", {
											type: "button",
											onClick: () => { closeMenuSmoothly(); handleLogout(); },
											className: "fl-btn-signout",
											children: [
												/* @__PURE__ */ jsx(LogOut, { style: { width: "16px", height: "16px" } }),
												/* @__PURE__ */ jsx("span", { children: "Sign Out" })
											]
										})
									]
								}) : /* @__PURE__ */ jsxs(React.Fragment, {
									children: [
										/* @__PURE__ */ jsx("a", {
											href: "/login",
											onClick: closeMenuSmoothly,
											className: "fl-btn-signin",
											children: "Sign In"
										}),
										/* @__PURE__ */ jsxs("a", {
											href: "/apply",
											onClick: closeMenuSmoothly,
											className: "fl-btn-apply",
											children: [
												/* @__PURE__ */ jsx("span", { children: "Apply Now" }),
												/* @__PURE__ */ jsx(ArrowRight, { style: { width: "16px", height: "16px" } })
											]
										})
									]
								})
							})
						]
					})
				]
			}) : null
		]
	});
}
function Footer() {
	return /* @__PURE__ */ jsxs("footer", {
		className: "mt-24 overflow-hidden bg-[#042f2e] text-background",
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: "mx-auto max-w-6xl px-5 py-12 sm:py-14",
				children: [/* @__PURE__ */ jsx("div", {
					className: "flex justify-center",
					children: /* @__PURE__ */ jsx("a", {
						href: "tel:+917669100120",
						className: "focus-ring inline-flex min-h-11 items-center rounded-full bg-primary px-7 py-3 text-sm font-bold tracking-wide text-primary-foreground transition-transform hover:-translate-y-0.5",
						children: "TALK TO A HUMAN"
					})
				}), /* @__PURE__ */ jsxs("div", {
					className: "mt-12 grid gap-12 md:grid-cols-[0.7fr_1.8fr] md:gap-14 lg:grid-cols-[0.72fr_2fr] lg:gap-20",
					children: [/* @__PURE__ */ jsxs("div", {
						className: "text-sm md:pt-1",
						children: [
							/* @__PURE__ */ jsx("a", {
								href: "/",
								className: "inline-flex items-center bg-white px-3.5 py-1.5 rounded-xl shadow-md",
								children: /* @__PURE__ */ jsx("img", {
									src: brand_logo_default,
									width: 200,
									height: 53,
									alt: "Friendly Salary",
									className: "h-10 sm:h-11 w-auto object-contain"
								})
							}),
							/* @__PURE__ */ jsx("p", {
								className: "mt-4 text-xs font-semibold text-background/90",
								children: "© 2026 friendlysalary.com all rights reserved. NBFC Partner: Waqt Finance Pvt Ltd - RBI LICENCE NO.: B.10.00143"
							}),
							/* @__PURE__ */ jsxs("p", {
								className: "mt-2 max-w-xs text-xs leading-relaxed text-background/65",
								children: [
									"Short term personal loans from ₹10,000 to ₹2,00,000, repayable in up to 45 days.",
									/* @__PURE__ */ jsx("br", {}),
									"📍 K-388A Gali No. 8C, Mahipalpur, New Delhi - 110037"
								]
							}),
							/* @__PURE__ */ jsxs("div", {
								className: "mt-4 flex items-center gap-3",
								children: [
									/* @__PURE__ */ jsx("a", {
										href: "https://www.instagram.com/friendlysalary3570/",
										target: "_blank",
										rel: "noopener noreferrer",
										"aria-label": "Follow Friendly Salary on Instagram",
										className: "flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/90 hover:bg-gradient-to-tr hover:from-amber-500 hover:via-rose-500 hover:to-purple-600 hover:text-white transition-all shadow-sm hover:scale-110",
										children: /* @__PURE__ */ jsx("svg", {
											className: "h-4 w-4 fill-current",
											viewBox: "0 0 24 24",
											children: /* @__PURE__ */ jsx("path", {
												d: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"
											})
										})
									}),
									/* @__PURE__ */ jsx("a", {
										href: "https://www.facebook.com/FriendlySalary",
										target: "_blank",
										rel: "noopener noreferrer",
										"aria-label": "Follow Friendly Salary on Facebook",
										className: "flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/90 hover:bg-[#1877F2] hover:text-white transition-all shadow-sm hover:scale-110",
										children: /* @__PURE__ */ jsx("svg", {
											className: "h-4 w-4 fill-current",
											viewBox: "0 0 24 24",
											children: /* @__PURE__ */ jsx("path", {
												d: "M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"
											})
										})
									})
								]
							})
						]
					}), /* @__PURE__ */ jsx("nav", {
						"aria-label": "Footer policies",
						className: "grid grid-cols-2 items-start gap-x-6 gap-y-5 text-left sm:grid-cols-3 lg:grid-cols-4",
						children: [
							{
								to: "/loans",
								label: "Loans"
							},
							{
								to: "/",
								label: "How It Works"
							},
							{
								to: "/reviews",
								label: "Stories"
							},
							{
								to: "/calculator",
								label: "Loan Calculator"
							},
							{
								to: "/privacy",
								label: "Privacy Policy"
							},
							{
								to: "/terms",
								label: "Terms & Conditions"
							},
							{
								to: "/fair-practice-code",
								label: "Fair Practice Code"
							},
							{
								to: "/grievance-redressal",
								label: "Grievance Redressal"
							},
							{
								to: "/responsible-lending",
								label: "Responsible Lending"
							},
							{
								to: "/refund-policy",
								label: "Refund Policy"
							},
							{
								to: "/disclaimer",
								label: "Disclaimer"
							}
						].map((link) => link.external ? /* @__PURE__ */ jsxs("a", {
							href: link.to,
							className: "focus-ring inline-flex items-center rounded text-sm text-background/85 transition-colors hover:text-white group",
							children: [
								/* @__PURE__ */ jsx("span", { className: "text-emerald-400 font-bold mr-2 text-base leading-none select-none group-hover:text-emerald-300", children: "•" }),
								link.label
							]
						}, link.label) : /* @__PURE__ */ jsxs(Link, {
							to: link.to,
							className: "focus-ring inline-flex items-center rounded text-sm text-background/85 transition-colors hover:text-white group",
							children: [
								/* @__PURE__ */ jsx("span", { className: "text-emerald-400 font-bold mr-2 text-base leading-none select-none group-hover:text-emerald-300", children: "•" }),
								link.label
							]
						}, link.label))
					})]
				})]
			}),
			/* @__PURE__ */ jsx("div", {
				className: "border-t border-background/15",
				children: /* @__PURE__ */ jsx("div", {
					className: "mx-auto max-w-6xl px-5 py-5",
					children: /* @__PURE__ */ jsxs("div", {
						className: "footer-disclaimer rounded-2xl border border-background/10 bg-background/5 px-5 py-4 text-sm leading-relaxed text-background/65",
						children: [/* @__PURE__ */ jsx("strong", {
							className: "text-background/85",
							children: "Disclaimer:"
						}), " Friendly Salary is a digital lending service platform that connects eligible borrowers with RBI-registered lending partners. Loan approval is subject to credit assessment and verification. Interest rates, applicable fees and repayment terms may vary by offer. Please read the Key Fact Statement and Loan Agreement carefully before accepting any loan."]
					})
				})
			}),
			/* @__PURE__ */ jsx("div", {
				className: "border-t border-background/15",
				children: /* @__PURE__ */ jsxs("div", {
					className: "mx-auto grid max-w-6xl gap-0 px-5 py-0 text-sm sm:grid-cols-3",
					children: [
						/* @__PURE__ */ jsxs("div", {
							className: "min-h-32 border-b border-background/15 py-7 sm:border-r sm:border-b-0 sm:pr-8",
							children: [
								/* @__PURE__ */ jsx("p", {
									className: "font-bold text-background",
									children: "Customer Care"
								}),
								/* @__PURE__ */ jsx("a", {
									href: "tel:+917669100120",
									className: "mt-1 block text-background/75 hover:text-primary",
									children: "Phone: +91 76691 00120"
								}),
								/* @__PURE__ */ jsx("a", {
									href: "mailto:support@friendlysalary.com",
									className: "block text-background/75 hover:text-primary",
									children: "Mail: support@friendlysalary.com"
								}),
								/* @__PURE__ */ jsx("p", {
									className: "mt-1.5 block text-xs text-background/70 font-medium",
									children: "Working Hours: Monday to Sunday, 10:00 AM to 07:00 PM"
								})
							]
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "min-h-32 border-b border-background/15 py-7 sm:border-r sm:border-b-0 sm:px-8",
							children: [
								/* @__PURE__ */ jsx("p", {
									className: "font-bold text-background",
									children: "Nodal Officer"
								}),
								/* @__PURE__ */ jsx("a", {
									href: "mailto:support@friendlysalary.com",
									className: "block text-background/75 hover:text-primary",
									children: "Mail: support@friendlysalary.com"
								}),
								/* @__PURE__ */ jsx("p", {
									className: "mt-1.5 block text-xs text-background/70 font-medium",
									children: "Working Hours: Monday to Sunday, 10:00 AM to 07:00 PM"
								})
							]
						}),
						/* @__PURE__ */ jsxs("div", {
							className: "min-h-32 py-7 sm:pl-8",
							children: [
								/* @__PURE__ */ jsx("p", {
									className: "font-bold text-background",
									children: "Grievance Officer"
								}),
								/* @__PURE__ */ jsx("a", {
									href: "mailto:grievance@friendlysalary.com",
									className: "block text-background/75 hover:text-primary",
									children: "Mail: grievance@friendlysalary.com (Tel: +91 81785 51318)"
								})
							]
						})
					]
				})
			})
		]
	});
}
function SecurityNotice() {
	return /* @__PURE__ */ jsx("section", {
		className: "mx-auto mt-20 max-w-6xl px-5",
		"aria-labelledby": "security-notice-title",
		children: /* @__PURE__ */ jsx("div", {
			className: "overflow-hidden rounded-[1.75rem] bg-ink p-6 text-background shadow-lift sm:p-10",
			children: /* @__PURE__ */ jsxs("div", {
				className: "grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14",
				children: [/* @__PURE__ */ jsxs("div", { children: [
					/* @__PURE__ */ jsxs("div", {
						className: "flex items-start gap-4",
						children: [/* @__PURE__ */ jsx("span", {
							className: "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-peacock/30 bg-peacock/10 text-peacock",
							children: /* @__PURE__ */ jsx(AlertTriangle, { className: "h-6 w-6" })
						}), /* @__PURE__ */ jsxs("div", { children: [/* @__PURE__ */ jsx("p", {
							className: "text-xs font-bold uppercase tracking-[0.14em] text-peacock",
							children: "Fraud alert · all domains"
						}), /* @__PURE__ */ jsx("h2", {
							id: "security-notice-title",
							className: "mt-2 text-2xl font-bold sm:text-3xl",
							children: "Security notice"
						})] })]
					}),
					/* @__PURE__ */ jsxs("p", {
						className: "mt-7 border-l-2 border-peacock pl-4 text-sm font-semibold leading-relaxed text-background/80 sm:text-base",
						children: [/* @__PURE__ */ jsx("span", {
							className: "text-peacock",
							children: "Attention:"
						}), " Fraudsters may impersonate our employees via calls and social media to collect advance payments. Stay vigilant and protect yourself."]
					}),
					/* @__PURE__ */ jsx("div", {
						className: "mt-7 grid gap-3 sm:grid-cols-2",
						children: [
							"Do not click unknown links or reply to suspicious messages",
							"Verify email IDs and domains before engaging",
							"Be cautious of calls claiming to be from us",
							"Check for HTTPS before submitting any data"
						].map((check) => /* @__PURE__ */ jsxs("div", {
							className: "flex items-start gap-3 rounded-xl border border-background/10 bg-background/5 p-4 text-sm font-semibold leading-snug text-background/80",
							children: [/* @__PURE__ */ jsx(CheckCircle2, { className: "mt-0.5 h-4 w-4 shrink-0 text-peacock" }), check]
						}, check))
					})
				] }), /* @__PURE__ */ jsxs("div", {
					className: "grid gap-4",
					children: [/* @__PURE__ */ jsxs("div", {
						className: "rounded-2xl border border-background/10 bg-background/5 p-6",
						children: [
							/* @__PURE__ */ jsxs("div", {
								className: "flex items-center gap-3 text-peacock",
								children: [/* @__PURE__ */ jsx(LockKeyhole, { className: "h-5 w-5" }), /* @__PURE__ */ jsx("span", {
									className: "text-xs font-bold uppercase tracking-[0.14em]",
									children: "Safe payment protocol"
								})]
							}),
							/* @__PURE__ */ jsx("p", {
								className: "mt-7 text-lg font-bold leading-relaxed",
								children: "Pay only through our official website or authorised secure payment links."
							}),
							/* @__PURE__ */ jsx("p", {
								className: "mt-5 border-t border-background/10 pt-4 text-sm italic text-background/60",
								children: "भुगतान केवल आधिकारिक वेबसाइट से करें। किसी अज्ञात लिंक पर भरोसा न करें।"
							})
						]
					}), /* @__PURE__ */ jsxs("div", {
						className: "grid gap-4 sm:grid-cols-2",
						children: [/* @__PURE__ */ jsxs("div", {
							className: "rounded-2xl border border-background/10 bg-background/5 p-5",
							children: [
								/* @__PURE__ */ jsx(ShieldCheck, { className: "h-5 w-5 text-peacock" }),
								/* @__PURE__ */ jsx("p", {
									className: "mt-5 font-bold",
									children: "RBI registered"
								}),
								/* @__PURE__ */ jsx("p", {
									className: "mt-1 text-sm text-background/55",
									children: "Licensed NBFC partners"
								})
							]
						}), /* @__PURE__ */ jsxs("div", {
							className: "rounded-2xl border border-background/10 bg-background/5 p-5",
							children: [
								/* @__PURE__ */ jsx(LockKeyhole, { className: "h-5 w-5 text-peacock" }),
								/* @__PURE__ */ jsx("p", {
									className: "mt-5 font-bold",
									children: "Secure by design"
								}),
								/* @__PURE__ */ jsx("p", {
									className: "mt-1 text-sm text-background/55",
									children: "Encrypted data handling"
								})
							]
						})]
					})]
				})]
			})
		})
	});
}
function LendingPartners() {
	return null;
}
function MobileCta() {
	return /* @__PURE__ */ jsx("div", {
		className: "pointer-events-auto fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 p-3 backdrop-blur-md sm:hidden",
		children: /* @__PURE__ */ jsxs("div", {
			className: "flex items-center gap-3",
			children: [/* @__PURE__ */ jsx("a", {
				href: "tel:+917669100120",
				"aria-label": "Call Friendly Salary",
				className: "focus-ring flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border p-3",
				children: /* @__PURE__ */ jsx(Phone, { className: "h-5 w-5" })
			}), /* @__PURE__ */ jsxs("a", { href: "/apply",
				className: "btn-saffron flex min-h-11 flex-1 justify-center",
				children: "Apply now"
			})]
		})
	});
}
function Page({ children }) {
	const isAuthPage = typeof window !== "undefined" && (window.location.pathname === "/apply" || window.location.pathname === "/login" || window.location.pathname.startsWith("/apply"));
	return /* @__PURE__ */ jsxs("div", {
		className: "flex min-h-screen flex-col",
		children: [
			/* @__PURE__ */ jsx("a", {
				href: "#main",
				className: "skip-link",
				children: "Skip to content"
			}),
			/* @__PURE__ */ jsx(Header, {}),
			/* @__PURE__ */ jsx("main", {
				id: "main",
				className: "flex-1 pb-16 sm:pb-0",
				children
			}),
			!isAuthPage && /* @__PURE__ */ jsx(SecurityNotice, {}),
			/* LendingPartners removed */ null,
			!isAuthPage && /* @__PURE__ */ jsx(Footer, {}),
			!isAuthPage && /* @__PURE__ */ jsx(MobileCta, {})
		]
	});
}
//#endregion
export { cn as n, Page as t };
