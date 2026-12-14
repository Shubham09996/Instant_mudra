let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as LegalPage, t as LegalList } from "./legal-page-BH6xge3Z.js";
import { jsx, jsxs } from "react/jsx-runtime";
//#region src/routes/grievance-redressal.tsx?tsr-split=component
function GrievanceRedressal() {
	return /* @__PURE__ */ jsx(LegalPage, {
		eyebrow: "Customer Protection",
		title: "Grievance Redressal Policy",
		intro: "Fast, transparent customer complaint resolution for loan facilitation, repayments, and service issues.",
		sections: [
			{
				title: "Level 1 \u2013 Customer Support",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "For general queries, loan updates, or minor discrepancies, please contact our customer support team. Most issues are successfully resolved at this stage." }),
						jsx(LegalList, { items: ["Support Email: support@friendlysalary.com", "Customer Helpline: +91 76691 00120", "Operational Hours: 9:00 AM to 6:00 PM (Monday to Saturday, excluding public holidays)", "Expected Resolution Time: 24 to 48 business hours"] })
					]
				})
			},
			{
				title: "Level 2 \u2013 Grievance Redressal Officer",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "If your complaint is not resolved within 7 business days at Level 1, or if you are not satisfied with the resolution, you may escalate the issue to our dedicated Grievance Officer." }),
						jsx(LegalList, { items: ["Designation: Grievance Redressal Officer", "Contact Email: grievance@friendlysalary.com", "Contact Phone: +91 81785 51318", "Address: Friendly Salary, Delhi NCR, India", "Expected Resolution Time: Within 7 working days"] })
					]
				})
			},
			{
				title: "Tracking Complaints",
				children: jsx("p", { children: "A unique Complaint Ticket ID will be shared with you via email when registering a complaint. Please quote this ticket number in all future correspondence." })
			},
			{
				title: "Official Contact Details",
				children: jsxs("div", {
					className: "space-y-4",
					children: [
						jsx("p", { children: "You can reach Friendly Salary through our verified communication channels:" }),
						jsx(LegalList, { items: ["Customer Helpline: +91 76691 00120", "Support Email: support@friendlysalary.com", "Grievance Desk: grievance@friendlysalary.com | +91 81785 51318", "Operating Location: Delhi NCR, India"] })
					]
				})
			}
		]
	});
}
//#endregion
export { GrievanceRedressal as component };
