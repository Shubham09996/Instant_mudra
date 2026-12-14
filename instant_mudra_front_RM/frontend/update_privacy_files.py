import json

server_privacy_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\privacy-BZyy2qHA.js"
client_privacy_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\privacy-D06I4P3s.js"

privacy_items = [
  [
    "About this policy",
    "This notice describes personal information that may be collected when you visit Friendly Salary, request assistance from us, or use a linked application service. This notice applies to Friendly Salary as a digital platform. Any bank or NBFC requested lending partner making you an offer may have its own privacy policy and lender terms. Please review those documents as well."
  ],
  [
    "Information you provide",
    "Depending on the requested services, information you provide may include your name, mobile number, email address, identity numbers, photograph or selfie, address information, employment details, bank details, and any information submitted in support of identity, eligibility, bank verification and loan verification. When you contact us, we process the details and message you provide. Please submit only documents requested through our official, approved channels."
  ],
  [
    "Information collected during website use",
    "During your visit we may collect device details, IP address, approximate location, operating system and device information, requested time stamps, and analytics data that help keep services secure, optimize technical performance, maintain platform security, and improve website usage. Google Tag Manager may load analytics or other tags where configured; the exact data collected depends on the tags actually enabled and your browser settings."
  ],
  [
    "Why information is used",
    "Personal information may be used to respond to enquiries, review loan requests, verify identity or eligibility, communicate about an application, prevent misuse or fraud, operate the website and meet applicable legal or regulatory requirements. Any processing by a lending partner is subject to the partner's own privacy notices and applicable law."
  ],
  [
    "Sharing with others",
    "Where necessary for a requested service and permitted by law, information may be shared with the relevant lending partner and with service providers supporting hosting, communications, identity checks or application processing. Information may also be disclosed where legally required. The privacy schedules and policies of participating lending partners and third-party processors must be confirmed in the final approved policy."
  ],
  [
    "Security and retention",
    "We aim to limit access to personal information to authorised personnel and use reasonable administrative and technical safeguards. The internet cannot be completely risk-free. Information should be retained only as long as justified by operational needs, confirmed in terms and application/loan offer, and/or as required under applicable retention procedures and applicable law. Specific retention periods must be confirmed by the business and lending partner."
  ],
  [
    "Your choices and requests",
    "You may contact us to ask about details retained, correct or update details, or withdraw consent where applicable, or exercise other information, subject to legal and regulatory retention requirements. If a lending partner controls particular records, your request may have to be directed to that partner. Requests will be handled according to applicable law."
  ],
  [
    "Children",
    "Loan products are intended for eligible adults. Please do not submit an application on behalf of a child through this website."
  ],
  [
    "External services and links",
    "Application, payment, or external service links may take you away from this website to a third-party partner platform. That partner's privacy policy applies to information collected on its own site."
  ],
  [
    "Changes to this notice",
    "We may update this notice from time to time by posting the updated version here. The effective date will clarify which version is displayed here."
  ],
  [
    "Grievance Redressal & Contact Officer",
    "In accordance with Information Technology Act, 2000 and the RBI Digital Lending Guidelines, the details of the Grievance Redressal Officer are as follows: Name:  | Email: support@friendlysalary.com | Phone: +91 81785 51318 | Address: Delhi NCR, India. For general customer support, privacy queries, and assistance, contact support@friendlysalary.com or call +91 76691 00120 (Monday to Sunday, 10:00 AM to 07:00 PM IST)."
  ]
]

server_sections_js = "[
" + ",
".join([f'  { title: {json.dumps(t)}, children: jsx("p", {{ children: {json.dumps(d)} }}) }' for t, d in privacy_items]) + "
]"

server_privacy_code = f'''let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { n as LegalPage } from "./legal-page-BH6xge3Z.js";
import { jsx } from "react/jsx-runtime";
//#region src/routes/privacy.tsx?tsr-split=component
function Privacy() {
	return jsx(LegalPage, {
		eyebrow: "PRIVACY & DATA PROTECTION",
		title: "Privacy Policy",
		intro: "How personal information may be handled when you browse Friendly Salary, contact us or use a linked loan application service.",
		sections: [
  { title: "About this policy", children: jsx("p", { children: "This notice describes personal information that may be collected when you visit Friendly Salary, request assistance from us, or use a linked application service. This notice applies to Friendly Salary as a digital platform. Any bank or NBFC requested lending partner making you an offer may have its own privacy policy and lender terms. Please review those documents as well." }) },
  { title: "Information you provide", children: jsx("p", { children: "Depending on the requested services, information you provide may include your name, mobile number, email address, identity numbers, photograph or selfie, address information, employment details, bank details, and any information submitted in support of identity, eligibility, bank verification and loan verification. When you contact us, we process the details and message you provide. Please submit only documents requested through our official, approved channels." }) },
  { title: "Information collected during website use", children: jsx("p", { children: "During your visit we may collect device details, IP address, approximate location, operating system and device information, requested time stamps, and analytics data that help keep services secure, optimize technical performance, maintain platform security, and improve website usage. Google Tag Manager may load analytics or other tags where configured; the exact data collected depends on the tags actually enabled and your browser settings." }) },
  { title: "Why information is used", children: jsx("p", { children: "Personal information may be used to respond to enquiries, review loan requests, verify identity or eligibility, communicate about an application, prevent misuse or fraud, operate the website and meet applicable legal or regulatory requirements. Any processing by a lending partner is subject to the partner's own privacy notices and applicable law." }) },
  { title: "Sharing with others", children: jsx("p", { children: "Where necessary for a requested service and permitted by law, information may be shared with the relevant lending partner and with service providers supporting hosting, communications, identity checks or application processing. Information may also be disclosed where legally required. The privacy schedules and policies of participating lending partners and third-party processors must be confirmed in the final approved policy." }) },
  { title: "Security and retention", children: jsx("p", { children: "We aim to limit access to personal information to authorised personnel and use reasonable administrative and technical safeguards. The internet cannot be completely risk-free. Information should be retained only as long as justified by operational needs, confirmed in terms and application/loan offer, and/or as required under applicable retention procedures and applicable law. Specific retention periods must be confirmed by the business and lending partner." }) },
  { title: "Your choices and requests", children: jsx("p", { children: "You may contact us to ask about details retained, correct or update details, or withdraw consent where applicable, or exercise other information, subject to legal and regulatory retention requirements. If a lending partner controls particular records, your request may have to be directed to that partner. Requests will be handled according to applicable law." }) },
  { title: "Children", children: jsx("p", { children: "Loan products are intended for eligible adults. Please do not submit an application on behalf of a child through this website." }) },
  { title: "External services and links", children: jsx("p", { children: "Application, payment, or external service links may take you away from this website to a third-party partner platform. That partner's privacy policy applies to information collected on its own site." }) },
  { title: "Changes to this notice", children: jsx("p", { children: "We may update this notice from time to time by posting the updated version here. The effective date will clarify which version is displayed here." }) },
  { title: "Grievance Redressal & Contact Officer", children: jsx("p", { children: "In accordance with Information Technology Act, 2000 and the RBI Digital Lending Guidelines, the details of the Grievance Redressal Officer are as follows: Name:  | Email: support@friendlysalary.com | Phone: +91 81785 51318 | Address: Delhi NCR, India. For general customer support, privacy queries, and assistance, contact support@friendlysalary.com or call +91 76691 00120 (Monday to Sunday, 10:00 AM to 07:00 PM IST)." }) }
]
	});
}
//#endregion
export { Privacy as component };
'''

with open(server_privacy_path, 'w', encoding='utf-8') as f:
    f.write(server_privacy_code)

client_sections_js = "[
" + ",
".join([f'  { title: {json.dumps(t)}, children: (0, r.jsx)("p", {{ children: {json.dumps(d)} }}) }' for t, d in privacy_items]) + "
]"

client_privacy_code = f'''let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${base}${p.startsWith('/')?p:'/'+p}`};
import{i as e}from"./index-Dx0hAz04.js";import{n as t}from"./legal-page-ZYxyygIU.js";var r=e();function i(){return(0,r.jsx)(t,{eyebrow:`PRIVACY & DATA PROTECTION`,title:`Privacy Policy`,intro:`How personal information may be handled when you browse Friendly Salary, contact us or use a linked loan application service.`,sections:[
  { title: "About this policy", children: (0, r.jsx)("p", { children: "This notice describes personal information that may be collected when you visit Friendly Salary, request assistance from us, or use a linked application service. This notice applies to Friendly Salary as a digital platform. Any bank or NBFC requested lending partner making you an offer may have its own privacy policy and lender terms. Please review those documents as well." }) },
  { title: "Information you provide", children: (0, r.jsx)("p", { children: "Depending on the requested services, information you provide may include your name, mobile number, email address, identity numbers, photograph or selfie, address information, employment details, bank details, and any information submitted in support of identity, eligibility, bank verification and loan verification. When you contact us, we process the details and message you provide. Please submit only documents requested through our official, approved channels." }) },
  { title: "Information collected during website use", children: (0, r.jsx)("p", { children: "During your visit we may collect device details, IP address, approximate location, operating system and device information, requested time stamps, and analytics data that help keep services secure, optimize technical performance, maintain platform security, and improve website usage. Google Tag Manager may load analytics or other tags where configured; the exact data collected depends on the tags actually enabled and your browser settings." }) },
  { title: "Why information is used", children: (0, r.jsx)("p", { children: "Personal information may be used to respond to enquiries, review loan requests, verify identity or eligibility, communicate about an application, prevent misuse or fraud, operate the website and meet applicable legal or regulatory requirements. Any processing by a lending partner is subject to the partner's own privacy notices and applicable law." }) },
  { title: "Sharing with others", children: (0, r.jsx)("p", { children: "Where necessary for a requested service and permitted by law, information may be shared with the relevant lending partner and with service providers supporting hosting, communications, identity checks or application processing. Information may also be disclosed where legally required. The privacy schedules and policies of participating lending partners and third-party processors must be confirmed in the final approved policy." }) },
  { title: "Security and retention", children: (0, r.jsx)("p", { children: "We aim to limit access to personal information to authorised personnel and use reasonable administrative and technical safeguards. The internet cannot be completely risk-free. Information should be retained only as long as justified by operational needs, confirmed in terms and application/loan offer, and/or as required under applicable retention procedures and applicable law. Specific retention periods must be confirmed by the business and lending partner." }) },
  { title: "Your choices and requests", children: (0, r.jsx)("p", { children: "You may contact us to ask about details retained, correct or update details, or withdraw consent where applicable, or exercise other information, subject to legal and regulatory retention requirements. If a lending partner controls particular records, your request may have to be directed to that partner. Requests will be handled according to applicable law." }) },
  { title: "Children", children: (0, r.jsx)("p", { children: "Loan products are intended for eligible adults. Please do not submit an application on behalf of a child through this website." }) },
  { title: "External services and links", children: (0, r.jsx)("p", { children: "Application, payment, or external service links may take you away from this website to a third-party partner platform. That partner's privacy policy applies to information collected on its own site." }) },
  { title: "Changes to this notice", children: (0, r.jsx)("p", { children: "We may update this notice from time to time by posting the updated version here. The effective date will clarify which version is displayed here." }) },
  { title: "Grievance Redressal & Contact Officer", children: (0, r.jsx)("p", { children: "In accordance with Information Technology Act, 2000 and the RBI Digital Lending Guidelines, the details of the Grievance Redressal Officer are as follows: Name:  | Email: support@friendlysalary.com | Phone: +91 81785 51318 | Address: Delhi NCR, India. For general customer support, privacy queries, and assistance, contact support@friendlysalary.com or call +91 76691 00120 (Monday to Sunday, 10:00 AM to 07:00 PM IST)." }) }
]})}export{i as component};
'''

with open(client_privacy_path, 'w', encoding='utf-8') as f:
    f.write(client_privacy_code)

print("Updated /privacy server and client files!")
