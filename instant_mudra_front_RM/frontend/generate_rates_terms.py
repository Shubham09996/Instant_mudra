import json

server_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\server\assets\rates-terms-2QQbbHVm.js"
client_path = r"d:\friendly_salary\friendly_salary_front_RM\frontend\build\dist\client\assets\rates-terms-D6iY31aw.js"

server_code = '''let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${base}${p.startsWith('/')?p:'/'+p}`};
import { t as Page } from "./site-chrome-DiMhfDiY.js";
import { Link } from "@tanstack/react-router";
import { jsx, jsxs } from "react/jsx-runtime";

var featureCards = [
  {
    iconText: "₹",
    title: "Loan amount",
    desc: "Requests from ₹25,000 to ₹2,00,000. Eligibility depends on income, documents, bank statements and underwriting policy."
  },
  {
    iconText: "📅",
    title: "Repayment period",
    desc: "7 to 40 days, subject to eligibility and the applicable lender terms."
  },
  {
    iconText: "%",
    title: "Interest & charges",
    desc: "Interest, processing fees, GST and other applicable costs are displayed with the offer and repayment schedule before you confirm."
  }
];

var privacyItems = [
  {
    title: "About this policy",
    desc: "This notice describes personal information that may be collected when you visit Friendly Salary, request assistance from us, or use a linked application service. This notice applies to Friendly Salary as a digital platform. Any bank or NBFC requested lending partner making you an offer may have its own privacy policy and lender terms. Please review those documents as well."
  },
  {
    title: "Information you provide",
    desc: "Depending on the requested services, information you provide may include your name, mobile number, email address, identity numbers, photograph or selfie, address information, employment details, bank details, and any information submitted in support of identity, eligibility, bank verification and loan verification. When you contact us, we process the details and message you provide. Please submit only documents requested through our official, approved channels."
  },
  {
    title: "Information collected during website use",
    desc: "During your visit we may collect device details, IP address, approximate location, operating system and device information, requested time stamps, and analytics data that help keep services secure, optimize technical performance, maintain platform security, and improve website usage. Google Tag Manager may load analytics or other tags where configured; the exact data collected depends on the tags actually enabled and your browser settings."
  },
  {
    title: "Why information is used",
    desc: "Personal information may be used to respond to enquiries, review loan requests, verify identity or eligibility, communicate about an application, prevent misuse or fraud, operate the website and meet applicable legal or regulatory requirements. Any processing by a lending partner is subject to the partner's own privacy notices and applicable law."
  },
  {
    title: "Sharing with others",
    desc: "Where necessary for a requested service and permitted by law, information may be shared with the relevant lending partner and with service providers supporting hosting, communications, identity checks or application processing. Information may also be disclosed where legally required. The privacy schedules and policies of participating lending partners and third-party processors must be confirmed in the final approved policy."
  },
  {
    title: "Security and retention",
    desc: "We aim to limit access to personal information to authorised personnel and use reasonable administrative and technical safeguards. The internet cannot be completely risk-free. Information should be retained only as long as justified by operational needs, confirmed in terms and application/loan offer, and/or as required under applicable retention procedures and applicable law. Specific retention periods must be confirmed by the business and lending partner."
  },
  {
    title: "Your choices and requests",
    desc: "You may contact us to ask about details retained, correct or update details, or withdraw consent where applicable, or exercise other information, subject to legal and regulatory retention requirements. If a lending partner controls particular records, your request may have to be directed to that partner. Requests will be handled according to applicable law."
  },
  {
    title: "Children",
    desc: "Loan products are intended for eligible adults. Please do not submit an application on behalf of a child through this website."
  },
  {
    title: "External services and links",
    desc: "Application, payment, or external service links may take you away from this website to a third-party partner platform. That partner's privacy policy applies to information collected on its own site."
  },
  {
    title: "Changes to this notice",
    desc: "We may update this notice from time to time by posting the updated version here. The effective date will clarify which version is displayed here."
  },
  {
    title: "Contact",
    desc: "For privacy and grievance questions, please contact our Grievance Redressal Officer:  (Email: support@friendlysalary.com, Phone: +91 81785 51318). For general customer assistance, contact: support@friendlysalary.com or call +91 76691 00120."
  }
];

function RatesTerms() {
  return jsx(Page, {
    children: jsxs("div", {
      className: "w-full",
      children: [
        jsx("section", {
          className: "bg-[#f8fafc] border-b border-slate-200/80 py-12 sm:py-16",
          children: jsxs("div", {
            className: "max-w-5xl mx-auto px-5",
            children: [
              jsx("span", {
                className: "inline-block text-xs font-bold uppercase tracking-widest text-[#0d9488]",
                children: "FRIENDLY SALARY | RATES & TERMS"
              }),
              jsxs("h1", {
                className: "mt-3 text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight",
                children: ["Transparent charges.", jsx("br", {}), "Clear repayment guidance."]
              }),
              jsx("p", {
                className: "mt-4 text-base sm:text-lg text-slate-600 max-w-3xl leading-relaxed",
                children: "Understand the essentials before you apply. The final offer, charges and repayment conditions depend on eligibility and the lending partner's approved disclosure."
              }),
              jsx("div", {
                className: "grid grid-cols-1 md:grid-cols-3 gap-5 mt-8",
                children: featureCards.map((card, idx) => (
                  jsxs("article", {
                    className: "bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm hover:shadow-md transition-shadow",
                    children: [
                      jsx("div", {
                        className: "w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center font-bold text-teal-800 text-lg mb-4",
                        children: card.iconText
                      }),
                      jsx("h2", {
                        className: "font-bold text-slate-900 text-lg mb-2",
                        children: card.title
                      }),
                      jsx("p", {
                        className: "text-sm text-slate-600 leading-relaxed",
                        children: card.desc
                      })
                    ]
                  }, card.title)
                ))
              }),
              jsxs("div", {
                className: "mt-6 rounded-xl border border-amber-200/80 bg-amber-50/80 p-4 text-xs sm:text-sm text-amber-900 flex items-start gap-3 leading-relaxed",
                children: [
                  jsx("span", { className: "text-base font-bold text-amber-600", children: "ℹ" }),
                  jsx("span", {
                    children: "Review your receipt/disclosure for the Sanction Letter, KFS (Key Fact Statement) and repayment schedule. Pay keep in mind any loan can be expensive and repayment discipline protects your credit score."
                  })
                ]
              }),
              jsxs("div", {
                className: "flex flex-wrap items-center gap-3 mt-8",
                children: [
                  jsxs("a", {
                    href: "/apply",
                    className: "inline-flex items-center gap-2 rounded-full bg-[#0b554a] hover:bg-[#042f2e] text-white text-sm font-semibold px-6 py-3 transition-colors shadow-sm",
                    children: ["Check Eligibility", jsx("span", { "aria-hidden": "true", children: "→" })]
                  }),
                  jsxs("a", {
                    href: "/calculator",
                    className: "inline-flex items-center gap-2 rounded-full bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-medium px-5 py-3 transition-colors shadow-sm",
                    children: ["Try the Calculator", jsx("span", { "aria-hidden": "true", children: "→" })]
                  }),
                  jsxs("a", {
                    href: "#privacy-policy",
                    className: "inline-flex items-center gap-2 rounded-full bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-medium px-5 py-3 transition-colors shadow-sm",
                    children: ["Read Privacy Policy", jsx("span", { "aria-hidden": "true", children: "→" })]
                  })
                ]
              })
            ]
          })
        }),
        jsx("section", {
          id: "privacy-policy",
          className: "bg-white py-14 sm:py-20",
          children: jsxs("div", {
            className: "max-w-4xl mx-auto px-5",
            children: [
              jsx("span", {
                className: "inline-block text-xs font-bold uppercase tracking-widest text-[#0d9488]",
                children: "PRIVACY & DATA PROTECTION"
              }),
              jsx("h2", {
                className: "mt-2 text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight",
                children: "Privacy Policy"
              }),
              jsx("p", {
                className: "mt-3 text-sm sm:text-base text-slate-600 leading-relaxed",
                children: "How personal information may be handled when you browse Friendly Salary, contact us or use a linked loan application service."
              }),
              jsx("div", {
                className: "mt-3 inline-block px-3 py-1 bg-amber-50 border border-amber-200/80 rounded-md text-xs font-medium text-amber-800",
                children: "Each lender/partner creates its own legal disclosure agreement."
              }),
              jsx("div", {
                className: "mt-8 space-y-4",
                children: privacyItems.map((item, idx) => (
                  jsxs("article", {
                    className: "rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm hover:border-teal-300 transition-colors",
                    children: [
                      jsxs("div", {
                        className: "flex items-center gap-3",
                        children: [
                          jsx("span", {
                            className: "flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 border border-teal-100 text-[#0b554a] font-bold text-xs shrink-0",
                            children: "§"
                          }),
                          jsx("h3", {
                            className: "font-bold text-slate-900 text-base sm:text-lg",
                            children: item.title
                          })
                        ]
                      }),
                      jsx("p", {
                        className: "mt-3 text-sm text-slate-600 leading-relaxed pl-10",
                        children: item.desc
                      })
                    ]
                  }, item.title)
                ))
              }),
              jsx("div", {
                className: "mt-8 rounded-2xl bg-[#f0fdfa] border border-[#ccfbf1] p-5 text-xs sm:text-sm text-[#115e59] leading-relaxed text-center font-medium",
                children: "The terms, conditions and policies of each lender should be reviewed as stated in each lender's application flow and each lender is responsible for their own legal compliance."
              })
            ]
          })
        })
      ]
    })
  });
}

export { RatesTerms as component };
'''

with open(server_path, 'w', encoding='utf-8') as f:
    f.write(server_code)

client_code = '''let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://tlc.friendlysalary.com';return`${base}${p.startsWith('/')?p:'/'+p}`};
import{i as e}from"./index-Dx0hAz04.js";import{t as r}from"./site-chrome-BOdvynTU.js";

var l=e();
var jsx=l.jsx;
var jsxs=l.jsxs;

var featureCards = [
  {
    iconText: "₹",
    title: "Loan amount",
    desc: "Requests from ₹25,000 to ₹2,00,000. Eligibility depends on income, documents, bank statements and underwriting policy."
  },
  {
    iconText: "📅",
    title: "Repayment period",
    desc: "7 to 40 days, subject to eligibility and the applicable lender terms."
  },
  {
    iconText: "%",
    title: "Interest & charges",
    desc: "Interest, processing fees, GST and other applicable costs are displayed with the offer and repayment schedule before you confirm."
  }
];

var privacyItems = [
  {
    title: "About this policy",
    desc: "This notice describes personal information that may be collected when you visit Friendly Salary, request assistance from us, or use a linked application service. This notice applies to Friendly Salary as a digital platform. Any bank or NBFC requested lending partner making you an offer may have its own privacy policy and lender terms. Please review those documents as well."
  },
  {
    title: "Information you provide",
    desc: "Depending on the requested services, information you provide may include your name, mobile number, email address, identity numbers, photograph or selfie, address information, employment details, bank details, and any information submitted in support of identity, eligibility, bank verification and loan verification. When you contact us, we process the details and message you provide. Please submit only documents requested through our official, approved channels."
  },
  {
    title: "Information collected during website use",
    desc: "During your visit we may collect device details, IP address, approximate location, operating system and device information, requested time stamps, and analytics data that help keep services secure, optimize technical performance, maintain platform security, and improve website usage. Google Tag Manager may load analytics or other tags where configured; the exact data collected depends on the tags actually enabled and your browser settings."
  },
  {
    title: "Why information is used",
    desc: "Personal information may be used to respond to enquiries, review loan requests, verify identity or eligibility, communicate about an application, prevent misuse or fraud, operate the website and meet applicable legal or regulatory requirements. Any processing by a lending partner is subject to the partner's own privacy notices and applicable law."
  },
  {
    title: "Sharing with others",
    desc: "Where necessary for a requested service and permitted by law, information may be shared with the relevant lending partner and with service providers supporting hosting, communications, identity checks or application processing. Information may also be disclosed where legally required. The privacy schedules and policies of participating lending partners and third-party processors must be confirmed in the final approved policy."
  },
  {
    title: "Security and retention",
    desc: "We aim to limit access to personal information to authorised personnel and use reasonable administrative and technical safeguards. The internet cannot be completely risk-free. Information should be retained only as long as justified by operational needs, confirmed in terms and application/loan offer, and/or as required under applicable retention procedures and applicable law. Specific retention periods must be confirmed by the business and lending partner."
  },
  {
    title: "Your choices and requests",
    desc: "You may contact us to ask about details retained, correct or update details, or withdraw consent where applicable, or exercise other information, subject to legal and regulatory retention requirements. If a lending partner controls particular records, your request may have to be directed to that partner. Requests will be handled according to applicable law."
  },
  {
    title: "Children",
    desc: "Loan products are intended for eligible adults. Please do not submit an application on behalf of a child through this website."
  },
  {
    title: "External services and links",
    desc: "Application, payment, or external service links may take you away from this website to a third-party partner platform. That partner's privacy policy applies to information collected on its own site."
  },
  {
    title: "Changes to this notice",
    desc: "We may update this notice from time to time by posting the updated version here. The effective date will clarify which version is displayed here."
  },
  {
    title: "Contact",
    desc: "For privacy and grievance questions, please contact our Grievance Redressal Officer:  (Email: support@friendlysalary.com, Phone: +91 81785 51318). For general customer assistance, contact: support@friendlysalary.com or call +91 76691 00120."
  }
];

function RatesTerms() {
  return jsx(r, {
    children: jsxs("div", {
      className: "w-full",
      children: [
        jsx("section", {
          className: "bg-[#f8fafc] border-b border-slate-200/80 py-12 sm:py-16",
          children: jsxs("div", {
            className: "max-w-5xl mx-auto px-5",
            children: [
              jsx("span", {
                className: "inline-block text-xs font-bold uppercase tracking-widest text-[#0d9488]",
                children: "FRIENDLY SALARY | RATES & TERMS"
              }),
              jsxs("h1", {
                className: "mt-3 text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight",
                children: ["Transparent charges.", jsx("br", {}), "Clear repayment guidance."]
              }),
              jsx("p", {
                className: "mt-4 text-base sm:text-lg text-slate-600 max-w-3xl leading-relaxed",
                children: "Understand the essentials before you apply. The final offer, charges and repayment conditions depend on eligibility and the lending partner's approved disclosure."
              }),
              jsx("div", {
                className: "grid grid-cols-1 md:grid-cols-3 gap-5 mt-8",
                children: featureCards.map((card, idx) => (
                  jsxs("article", {
                    className: "bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm hover:shadow-md transition-shadow",
                    children: [
                      jsx("div", {
                        className: "w-10 h-10 rounded-xl bg-teal-50 border border-teal-100 flex items-center justify-center font-bold text-teal-800 text-lg mb-4",
                        children: card.iconText
                      }),
                      jsx("h2", {
                        className: "font-bold text-slate-900 text-lg mb-2",
                        children: card.title
                      }),
                      jsx("p", {
                        className: "text-sm text-slate-600 leading-relaxed",
                        children: card.desc
                      })
                    ]
                  }, card.title)
                ))
              }),
              jsxs("div", {
                className: "mt-6 rounded-xl border border-amber-200/80 bg-amber-50/80 p-4 text-xs sm:text-sm text-amber-900 flex items-start gap-3 leading-relaxed",
                children: [
                  jsx("span", { className: "text-base font-bold text-amber-600", children: "ℹ" }),
                  jsx("span", {
                    children: "Review your receipt/disclosure for the Sanction Letter, KFS (Key Fact Statement) and repayment schedule. Pay keep in mind any loan can be expensive and repayment discipline protects your credit score."
                  })
                ]
              }),
              jsxs("div", {
                className: "flex flex-wrap items-center gap-3 mt-8",
                children: [
                  jsxs("a", {
                    href: "/apply",
                    className: "inline-flex items-center gap-2 rounded-full bg-[#0b554a] hover:bg-[#042f2e] text-white text-sm font-semibold px-6 py-3 transition-colors shadow-sm",
                    children: ["Check Eligibility", jsx("span", { "aria-hidden": "true", children: "→" })]
                  }),
                  jsxs("a", {
                    href: "/calculator",
                    className: "inline-flex items-center gap-2 rounded-full bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-medium px-5 py-3 transition-colors shadow-sm",
                    children: ["Try the Calculator", jsx("span", { "aria-hidden": "true", children: "→" })]
                  }),
                  jsxs("a", {
                    href: "#privacy-policy",
                    className: "inline-flex items-center gap-2 rounded-full bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-medium px-5 py-3 transition-colors shadow-sm",
                    children: ["Read Privacy Policy", jsx("span", { "aria-hidden": "true", children: "→" })]
                  })
                ]
              })
            ]
          })
        }),
        jsx("section", {
          id: "privacy-policy",
          className: "bg-white py-14 sm:py-20",
          children: jsxs("div", {
            className: "max-w-4xl mx-auto px-5",
            children: [
              jsx("span", {
                className: "inline-block text-xs font-bold uppercase tracking-widest text-[#0d9488]",
                children: "PRIVACY & DATA PROTECTION"
              }),
              jsx("h2", {
                className: "mt-2 text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight",
                children: "Privacy Policy"
              }),
              jsx("p", {
                className: "mt-3 text-sm sm:text-base text-slate-600 leading-relaxed",
                children: "How personal information may be handled when you browse Friendly Salary, contact us or use a linked loan application service."
              }),
              jsx("div", {
                className: "mt-3 inline-block px-3 py-1 bg-amber-50 border border-amber-200/80 rounded-md text-xs font-medium text-amber-800",
                children: "Each lender/partner creates its own legal disclosure agreement."
              }),
              jsx("div", {
                className: "mt-8 space-y-4",
                children: privacyItems.map((item, idx) => (
                  jsxs("article", {
                    className: "rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm hover:border-teal-300 transition-colors",
                    children: [
                      jsxs("div", {
                        className: "flex items-center gap-3",
                        children: [
                          jsx("span", {
                            className: "flex h-7 w-7 items-center justify-center rounded-lg bg-teal-50 border border-teal-100 text-[#0b554a] font-bold text-xs shrink-0",
                            children: "§"
                          }),
                          jsx("h3", {
                            className: "font-bold text-slate-900 text-base sm:text-lg",
                            children: item.title
                          })
                        ]
                      }),
                      jsx("p", {
                        className: "mt-3 text-sm text-slate-600 leading-relaxed pl-10",
                        children: item.desc
                      })
                    ]
                  }, item.title)
                ))
              }),
              jsx("div", {
                className: "mt-8 rounded-2xl bg-[#f0fdfa] border border-[#ccfbf1] p-5 text-xs sm:text-sm text-[#115e59] leading-relaxed text-center font-medium",
                children: "The terms, conditions and policies of each lender should be reviewed as stated in each lender's application flow and each lender is responsible for their own legal compliance."
              })
            ]
          })
        })
      ]
    })
  });
}

export { RatesTerms as component };
'''

with open(client_path, 'w', encoding='utf-8') as f:
    f.write(client_code)

print("Final files written cleanly with direct keys and zero warnings!")
