let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as LegalPage, t as LegalList } from "./legal-page-BH6xge3Z.js";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/routes/refund-policy.tsx?tsr-split=component
function RefundPolicy() {
	return /* @__PURE__ */ jsx(LegalPage, {
		eyebrow: "Company Guidelines",
		title: "Refund & Cancellation Policy",
		intro: "We value transparency and trust. This policy explains loan application cancellations and refund guidelines.",
		sections: [
			{
				title: "1. Loan Application Cancellations",
				children: jsx("p", { children: "Borrowers may cancel their loan request any time before e-signing the final Loan Agreement and receiving the Sanction Letter. Once e-signed and disbursal begins, the application cannot be cancelled." })
			},
			{
				title: "2. Processing Fees Terms",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "Standard processing fees are charged by our lending partners for administration, verification and KYC. No upfront charges are demanded before loan approval." }),
						jsx(LegalList, { items: ["Processing fees are deducted directly from the disbursed loan amount.", "No fees are charged before loan approval.", "If the loan application is rejected during verification, no fees are charged to the applicant."] })
					]
				})
			},
			{
				title: "3. Duplicate or Erroneous Transactions",
				children: jsx("p", { children: "If you make a duplicate payment or excess payment due to a technical glitch, contact us immediately. Verified excess amounts will be refunded within 5\u20137 working days." })
			},
			{
				title: "4. Contact Support",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "For refund status or related queries, email us with your transaction details and Loan Application ID:" }),
						jsx(LegalList, { items: ["Support Email: support@friendlysalary.com", "Customer Helpline: +91 76691 00120", "Grievance Officer | grievance@friendlysalary.com | +91 81785 51318"] })
					]
				})
			}
		]
	});
}
//#endregion
export { RefundPolicy as component };
