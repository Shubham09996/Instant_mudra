let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
import{i as e,o as t,s as n}from"./index-Dx0hAz04.js";
var f=n(t()),h=e();
function ApplyWrapper(){
  (0,f.useEffect)(()=>{
    if(typeof window!=='undefined'){
      window.location.replace('/apply');
    }
  },[]);
  return(0,h.jsx)("div",{className:"min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center p-4",children:(0,h.jsxs)("div",{className:"flex flex-col items-center gap-3",children:[(0,h.jsx)("div",{className:"h-10 w-10 animate-spin rounded-full border-4 border-[#0d9488] border-t-transparent"}),(0,h.jsx)("p",{className:"text-sm font-bold text-slate-700",children:"Loading Application..."})]})});
}
export{ApplyWrapper as component};
