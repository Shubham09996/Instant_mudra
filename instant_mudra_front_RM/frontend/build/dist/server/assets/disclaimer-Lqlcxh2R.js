let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as LegalPage, t as LegalList } from "./legal-page-BH6xge3Z.js";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/routes/disclaimer.tsx?tsr-split=component
function Disclaimer() {
	return /* @__PURE__ */ jsx(LegalPage, {
		eyebrow: "Legal Declarations",
		title: "Website Disclaimer",
		intro: "The information on this website is for informational purposes only and does not constitute a loan offer or financial advice.",
		sections: [
			{
				title: "1. Credit Facilitation Services",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "Friendly Salary operates as a technology facilitator and does not directly grant loans. Loan sanctions, credit limits, interest rates, and disbursals are approved solely by our RBI-registered NBFC partners." }),
						jsx(LegalList, { items: ["Platform Role: Technology intermediary and digital lending aggregator.", "Lending Partners: RBI-registered Non-Banking Financial Companies (NBFCs)."] })
					]
				})
			},
			{
				title: "2. Accuracy of Estimations",
				children: jsx("p", { children: "Any EMI calculations, APR charts, or estimates on the platform are illustrative. Actual loan terms, interest rates, processing fees, and payback dates are specified in the lender-issued Sanction Letter and Loan Agreement." })
			},
			{
				title: "3. Limitation of Liability",
				children: jsx("p", { children: "Friendly Salary and its lending partners are not liable for direct, indirect, incidental, or consequential losses arising from use of the platform or access issues, including server downtime, verification failures, or documentation mismatches." })
			},
			{
				title: "4. Contact Information",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "For questions or clarifications regarding our services, please reach out to us:" }),
						jsx(LegalList, { items: ["Email: support@friendlysalary.com", "Helpline: +91 76691 00120", "Grievance Officer | grievance@friendlysalary.com | +91 81785 51318", "Address: Friendly Salary, Delhi NCR, India"] })
					]
				})
			}
		]
	});
}
//#endregion
export { Disclaimer as component };
