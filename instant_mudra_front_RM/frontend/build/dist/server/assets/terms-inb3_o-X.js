let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as LegalPage, t as LegalList } from "./legal-page-BH6xge3Z.js";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/routes/terms.tsx?tsr-split=component
function Terms() {
	return /* @__PURE__ */ jsx(LegalPage, {
		eyebrow: "User Mandates",
		title: "Terms & Conditions",
		intro: "Welcome to Friendly Salary, a digital platform providing fast and secure payday loan services. By accessing or using our website, mobile application, or services, you agree to comply with these Terms & Conditions.",
		sections: [
			{
				title: "1. Eligibility Criteria",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "To use our facilitation services, you must satisfy the following:" }),
						jsx(LegalList, { items: ["Must be a citizen and resident of India (No age limit).", "Only salaried individuals can apply for Friendly Salary credit facilities.", "Must have a minimum monthly net in-hand salary of ₹70,000 credited directly into your bank account.", "Must hold valid KYC documents: PAN Card and Aadhaar Card."] })
					]
				})
			},
			{
				title: "2. Facilitation & Sanctioning",
				children: jsx("p", { children: "Friendly Salary acts as a technology intermediary matching borrowers with RBI-registered NBFC partners. Loan approvals, principal amounts, interest rates, and disbursals are subject to verification outcomes. The final loan terms will be provided to you in the official Sanction Letter and Loan Agreement." })
			},
			{
				title: "3. User Responsibilities",
				children: jsx(LegalList, { items: ["Provide 100% accurate, complete, and truthful information during KYC and loan applications.", "Maintain full confidentiality of your OTPs, logins, and credentials.", "Use the credited loan amount strictly for lawful personal or business requirements.", "Repay the loan amount on or before the due date specified in the Loan Agreement."] })
			},
			{
				title: "4. Default & Late Repayments",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "Failure to repay your loan on time may lead to:" }),
						jsx(LegalList, { items: ["Deductions of late fee charges as outlined in the loan agreement.", "Negative reporting to credit bureaus (CIBIL, Experian), lowering your future loan eligibility.", "Legal recovery procedures as authorized by RBI guidelines and Indian financial laws."] })
					]
				})
			},
			{
				title: "5. Contact Us & Grievance Redressal",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "For legal inquiries, support, or clarifications regarding these terms, please contact us:" }),
						jsx(LegalList, { items: ["Customer Support Email: support@friendlysalary.com", "Customer Helpline: +91 76691 00120", "Grievance Officer | grievance@friendlysalary.com | +91 81785 51318", "Operating Location: Delhi NCR, India"] })
					]
				})
			}
		]
	});
}
//#endregion
export { Terms as component };
