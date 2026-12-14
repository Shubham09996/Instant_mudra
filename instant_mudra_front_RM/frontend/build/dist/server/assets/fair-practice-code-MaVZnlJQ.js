let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as LegalPage, t as LegalList } from "./legal-page-BH6xge3Z.js";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/routes/fair-practice-code.tsx?tsr-split=component
function FairPractice() {
	return /* @__PURE__ */ jsx(LegalPage, {
		eyebrow: "RBI Compliance & Borrower Rights Guidelines",
		title: "Fair Practices Code",
		intro: "At Friendly Salary, we follow a strict Fair Practices Code to ensure transparency, honesty and ethical lending across loan evaluation, sanction, repayment and collection.",
		sections: [
			{
				title: "1. Transparent Loan Assessment",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "All loan applications submitted online are assessed digitally. We ensure that loan details and terms are explained clearly before you accept a credit facility." }),
						jsx(LegalList, { items: ["All interest rates, administrative processing fees, and terms are explained upfront.", "Official sanction letters are issued by our partner NBFC, outlining credit facility details.", "No changes in loan conditions are applied retroactively without prior notice."] })
					]
				})
			},
			{
				title: "2. Fair Recovery & Collection Practices",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "In alignment with RBI guidelines, recoveries are conducted respectfully and professionally." }),
						jsx(LegalList, { items: ["No physical threats, intimidation, or privacy violations are used during loan recovery.", "Recoveries are handled strictly by trained professionals between 9:00 AM and 6:00 PM.", "Reminders and notifications regarding payment delays are communicated respectfully."] })
					]
				})
			},
			{
				title: "3. Equal Opportunity & Fair Valuation",
				children: jsx("p", { children: "We do not discriminate against applicants based on gender, race, caste, religion, or community. All applications are evaluated on financial stability, salary parameters, credit health, and eligibility scores." })
			},
			{
				title: "4. Grievances and Escalation",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "For concerns relating to compliance with the Fair Practices Code, please escalate directly to our Grievance Officer:" }),
						jsx(LegalList, { items: ["Grievance Officer", "Email: grievance@friendlysalary.com", "Phone: +91 81785 51318", "Customer Helpline: +91 76691 00120 | support@friendlysalary.com", "Address: Friendly Salary, Delhi NCR, India"] })
					]
				})
			}
		]
	});
}
//#endregion
export { FairPractice as component };
