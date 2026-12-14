let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.component = void 0;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
function ApplyWrapper() {
  (0, react_1.useEffect)(() => {
    if (typeof window !== 'undefined') {
      window.location.replace('/apply');
    }
  }, []);
  return (0, jsx_runtime_1.jsx)("div", {
    className: "min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center p-4",
    children: (0, jsx_runtime_1.jsxs)("div", {
      className: "flex flex-col items-center gap-3",
      children: [
        (0, jsx_runtime_1.jsx)("div", { className: "h-10 w-10 animate-spin rounded-full border-4 border-[#0d9488] border-t-transparent" }),
        (0, jsx_runtime_1.jsx)("p", { className: "text-sm font-bold text-slate-700", children: "Loading Application..." })
      ]
    })
  });
}
exports.component = ApplyWrapper;
