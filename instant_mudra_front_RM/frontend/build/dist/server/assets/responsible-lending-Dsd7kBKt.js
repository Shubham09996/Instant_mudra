let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as LegalPage, t as LegalList } from "./legal-page-BH6xge3Z.js";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/routes/responsible-lending.tsx?tsr-split=component
function ResponsibleLending() {
	return /* @__PURE__ */ jsx(LegalPage, {
		eyebrow: "Ethical Credit Code",
		title: "Responsible Lending Practices",
		intro: "At Friendly Salary, we strictly follow responsible lending practices in partnership with RBI-regulated NBFCs to ensure fair, transparent and respectful credit facilitation.",
		sections: [
			{
				title: "1. Full Transparency on Rates & Fees",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "We believe in complete transparency. Before you sign your loan agreement, we provide a clear breakdown of all costs." }),
						jsx(LegalList, { items: ["Annual Percentage Rate (APR) including interest and processing fees.", "Processing fees charged by the lender, with no hidden pre-payment demands.", "Late payment charges specified clearly in the loan agreement."] })
					]
				})
			},
			{
				title: "2. Eligibility-Based Lending",
				children: jsx("p", { children: "We conduct financial checks to avoid over-extending credit. Your income stability, debt ratio, and credit history are reviewed before sanction." })
			},
			{
				title: "3. Fair Collection Practices",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "Borrowers are treated with dignity. Recoveries follow a strict code of conduct and are handled professionally." }),
						jsx(LegalList, { items: ["No threats, harassment, physical coercion, or abusive language.", "Recoveries only during standard hours: 9:00 AM to 6:00 PM.", "Repayment reminders are sent politely through verified digital channels."] })
					]
				})
			},
			{
				title: "4. Customer Grievance Escalation",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "If you encounter any unfair practices during recovery or repayment, report it immediately to our Grievance Officer:" }),
						jsx(LegalList, { items: ["Grievance Officer", "Email: grievance@friendlysalary.com", "Phone: +91 81785 51318", "Customer Helpline: +91 76691 00120 | support@friendlysalary.com"] })
					]
				})
			},
			{
				title: "5. Credit Score Reporting",
				children: jsx("p", { children: "Active loans and repayments are reported to major credit bureaus. Timely repayment helps build your score; defaults may negatively affect future credit eligibility." })
			}
		]
	});
}
//#endregion
export { ResponsibleLending as component };
