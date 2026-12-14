let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as LegalPage, t as LegalList } from "./legal-page-BH6xge3Z.js";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/routes/privacy.tsx?tsr-split=component
function Privacy() {
	return /* @__PURE__ */ jsx(LegalPage, {
		eyebrow: "Data Security Commitment",
		title: "Privacy Policy",
		intro: "We are committed to securing your financial data. Learn how we collect, process, and protect your information.",
		sections: [
			{
				title: "1. Information We Collect",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "We collect the information required to deliver our lending services and verify your eligibility." }),
						jsx(LegalList, { items: ["Personal details like name, mobile number, email, PAN, Aadhaar, address, and date of birth.", "Financial details like monthly salary, employment record, bank account details, and requested loan size.", "Device data: IP address, device model, operating system, and website cookies for security."] })
					]
				})
			},
			{
				title: "2. How We Use Your Data",
				children: jsx(LegalList, { items: ["To verify your identity, evaluate loan eligibility, and process payday credit requests.", "To disburse loan amounts safely and communicate monthly payment schedules.", "To improve website systems, prevent fraud, and run security scans."] })
			},
			{
				title: "3. Data Sharing",
				children: jsx(LegalList, { items: ["We do not sell your personal data to advertising firms under any circumstances.", "Information is shared strictly with RBI-registered NBFC partners, credit bureaus, and payment gateways for loan servicing.", "Only essential details required to complete your transactions are shared."] })
			},
			{
				title: "4. Data Security",
				children: jsx(LegalList, { items: ["We use industry-standard 256-bit SSL encryption to protect user data transfer.", "Information is stored securely with access control safeguards.", "While no platform is 100% secure, we continuously monitor systems to reduce risk."] })
			},
			{
				title: "5. Cookies & Tracking",
				children: jsx(LegalList, { items: ["We use cookies to save user settings and track website usage trends.", "You can configure your browser settings to block or manage cookies."] })
			},
			{
				title: "6. Your Rights",
				children: jsx(LegalList, { items: ["You can request corrections or updates to your registered information.", "You have the right to withdraw your consent, subject to outstanding loan repayments."] })
			},
			{
				title: "7. Grievance Redressal & Support",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "For questions, data concerns, or grievance escalations, contact our official support and grievance channels:" }),
						jsx(LegalList, { items: ["Grievance Officer", "Grievance Email: grievance@friendlysalary.com", "Grievance Phone: +91 81785 51318", "Customer Support Helpline: +91 76691 00120", "Customer Support Email: support@friendlysalary.com", "Operating Location: Delhi NCR, India"] })
					]
				})
			}
		]
	});
}
//#endregion
export { Privacy as component };
