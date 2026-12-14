let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
//#region \0tanstack-start-manifest:v
var tsrStartManifest = () => ({ routes: {
	__root__: {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/__root.tsx",
		children: [
			"/",
			"/about",
			"/apply",
			"/blog",
			"/calculator",
			"/contact",
			"/coverage",
			"/disclaimer",
			"/fair-practice-code",
			"/faq",
			"/grievance-redressal",
			"/loans",
			"/privacy",
			"/rates-terms",
			"/refund-policy",
			"/repay",
			"/responsible-lending",
			"/reviews",
			"/terms"
		],
		preloads: ["/assets/index-Dx0hAz04.js"],
		scripts: [{ attrs: {
			type: "module",
			async: !0,
			src: "/assets/index-Dx0hAz04.js"
		} }]
	},
	"/": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/index.tsx",
		children: void 0,
		preloads: [
			"/assets/routes-CN_vWDNZ.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/accordion-Buf9rHxA.js",
			"/assets/heroImg-Cp3gGFwL.js",
			"/assets/emi-calculator-TYGnddPr.js"
		]
	},
	"/about": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/about.tsx",
		children: void 0,
		preloads: [
			"/assets/about-QR8E8MQO.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/arrow-right-o1bh5efY.js"
		]
	},
	"/apply": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/apply.tsx",
		children: void 0,
		preloads: [
			"/assets/apply-BXsrlXBN.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/calendar-days-D0e5BOLb.js",
			"/assets/file-check-corner-D9hUmJ28.js"
		]
	},
	"/blog": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/blog.tsx",
		children: void 0,
		preloads: [
			"/assets/blog-CEdqfKxl.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/arrow-right-o1bh5efY.js",
			"/assets/calendar-days-D0e5BOLb.js",
			"/assets/heroImg-Cp3gGFwL.js"
		]
	},
	"/calculator": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/calculator.tsx",
		children: void 0,
		preloads: [
			"/assets/calculator-C1N4D9K-.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/emi-calculator-TYGnddPr.js"
		]
	},
	"/contact": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/contact.tsx",
		children: void 0,
		preloads: ["/assets/contact-D3uZWe28.js", "/assets/site-chrome-BOdvynTU.js"]
	},
	"/coverage": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/coverage.tsx",
		children: void 0,
		preloads: [
			"/assets/coverage-CeFBr_w3.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/arrow-right-o1bh5efY.js"
		]
	},
	"/disclaimer": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/disclaimer.tsx",
		children: void 0,
		preloads: ["/assets/disclaimer-DtAXxpEw.js", "/assets/legal-page-ZYxyygIU.js"]
	},
	"/fair-practice-code": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/fair-practice-code.tsx",
		children: void 0,
		preloads: ["/assets/fair-practice-code-B5svq1Ls.js", "/assets/legal-page-ZYxyygIU.js"]
	},
	"/faq": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/faq.tsx",
		children: void 0,
		preloads: [
			"/assets/faq-CbpZVBON.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/accordion-Buf9rHxA.js"
		]
	},
	"/grievance-redressal": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/grievance-redressal.tsx",
		children: void 0,
		preloads: ["/assets/grievance-redressal-Dh2rkWxY.js", "/assets/legal-page-ZYxyygIU.js"]
	},
	"/loans": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/loans.tsx",
		children: void 0,
		preloads: [
			"/assets/loans-C_zkSzHO.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/emi-calculator-TYGnddPr.js"
		]
	},
	"/privacy": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/privacy.tsx",
		children: void 0,
		preloads: ["/assets/privacy-D06I4P3s.js", "/assets/legal-page-ZYxyygIU.js"]
	},
	"/rates-terms": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/rates-terms.tsx",
		children: void 0,
		preloads: [
			"/assets/rates-terms-D6iY31aw.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/percent-DX2aWSdn.js",
			"/assets/file-check-corner-D9hUmJ28.js"
		]
	},
	"/refund-policy": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/refund-policy.tsx",
		children: void 0,
		preloads: ["/assets/refund-policy-CFmg6Z62.js", "/assets/legal-page-ZYxyygIU.js"]
	},
	"/repay": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/repay.tsx",
		children: void 0,
		preloads: [
			"/assets/repay-BEA__gck.js",
			"/assets/site-chrome-BOdvynTU.js",
			"/assets/arrow-right-o1bh5efY.js"
		]
	},
	"/responsible-lending": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/responsible-lending.tsx",
		children: void 0,
		preloads: ["/assets/responsible-lending-BJ5rwiza.js", "/assets/legal-page-ZYxyygIU.js"]
	},
	"/reviews": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/reviews.tsx",
		children: void 0,
		preloads: ["/assets/reviews-DZ_bl4Ol.js", "/assets/site-chrome-BOdvynTU.js"]
	},
	"/terms": {
		filePath: "C:/Users/Technosys Future/Videos/FUND LELO/src/routes/terms.tsx",
		children: void 0,
		preloads: ["/assets/terms-CrPKTYmd.js", "/assets/legal-page-ZYxyygIU.js"]
	}
} });
//#endregion
export { tsrStartManifest };
