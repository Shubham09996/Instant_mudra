const fs = require('fs');
const path = require('path');

const engineCode = `function parseSafeDate(dStr){if(!dStr)return null;if(dStr instanceof Date)return isNaN(dStr.getTime())?null:dStr;try{const str=String(dStr).trim();if(!str||str==="N/A"||str==="null"||str==="undefined")return null;if(/^\\d{1,2}[-\\/]\\d{1,2}[-\\/]\\d{4}$/.test(str)){const parts=str.split(/[-\\/]/);return new Date(Number(parts[2]),Number(parts[1])-1,Number(parts[0]))}const monMatch=str.match(/^(\\d{1,2})[-\\s]([A-Za-z]{3,9})[-\\s](\\d{4})/);if(monMatch){const months=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];const mIdx=months.indexOf(monMatch[2].toLowerCase().slice(0,3));if(mIdx!==-1)return new Date(Number(monMatch[3]),mIdx,Number(monMatch[1]))}const d=new Date(str);return isNaN(d.getTime())?null:d}catch{return null}}function calculateAmountToPayTillDate(params={}){const principal=Number(params.principal)||0,totalPaid=Number(params.totalPaid)||0,dailyRoiRate=params.dailyRoiPercent!==undefined&&params.dailyRoiPercent!==null?Number(params.dailyRoiPercent):1,delayRoiRate=params.delayRoiPercent!==undefined&&params.delayRoiPercent!==null?Number(params.delayRoiPercent):2,rawStatus=String(params.status||"").toLowerCase(),isClosedOrSettled=rawStatus.includes("closed")||rawStatus.includes("preclose")||rawStatus.includes("settled")||rawStatus.includes("paid");if(isClosedOrSettled||principal<=0)return{principal,totalDaysPassed:0,regularDays:0,delayDays:0,regularInterest:0,delayInterest:0,totalInterestTillDate:0,grossPayable:principal,totalPaid,amountToPayTillDate:0,isDelayed:!1,dailyRoiRate,delayRoiRate};const dDisb=parseSafeDate(params.disbursedDate),dTarget=parseSafeDate(params.targetDate)||new Date();if(!dDisb)return{principal,totalDaysPassed:0,regularDays:0,delayDays:0,regularInterest:0,delayInterest:0,totalInterestTillDate:0,grossPayable:principal,totalPaid,amountToPayTillDate:Math.max(0,principal-totalPaid),isDelayed:!1,dailyRoiRate,delayRoiRate};const tDisb=new Date(dDisb.getFullYear(),dDisb.getMonth(),dDisb.getDate()).getTime(),tTarget=new Date(dTarget.getFullYear(),dTarget.getMonth(),dTarget.getDate()).getTime(),diffMs=tTarget-tDisb,totalDaysPassed=diffMs>0?Math.floor(diffMs/(864e5)):0;let resolvedTenure=Number(params.tenureDays)||0;if(resolvedTenure<=0&&params.dueDate){const dDue=parseSafeDate(params.dueDate);if(dDue){const tDue=new Date(dDue.getFullYear(),dDue.getMonth(),dDue.getDate()).getTime(),schedDays=Math.round((tDue-tDisb)/(864e5));schedDays>0&&(resolvedTenure=schedDays)}}const tenureLimit=resolvedTenure>0?resolvedTenure:30,regularDays=Math.min(totalDaysPassed,tenureLimit),delayDays=Math.max(0,totalDaysPassed-tenureLimit),isDelayed=delayDays>0,regularInterest=Math.round(principal*(dailyRoiRate/100)*regularDays),delayInterest=Math.round(principal*(delayRoiRate/100)*delayDays),totalInterestTillDate=regularInterest+delayInterest,grossPayable=principal+totalInterestTillDate,amountToPayTillDate=Math.max(0,grossPayable-totalPaid);return{principal,totalDaysPassed,regularDays,delayDays,regularInterest,delayInterest,totalInterestTillDate,grossPayable,totalPaid,amountToPayTillDate,isDelayed,dailyRoiRate,delayRoiRate}}`;

// Function to update CLN_MNGR
function updateClnMngr() {
  const filePath = path.resolve(__dirname, '../../CLN_MNGR/assets/index-BAf1C1tZ.js');
  let content = fs.readFileSync(filePath, 'utf8');

  if (content.includes('accrualData=M.useMemo')) {
    console.log('ℹ️ CLN_MNGR already updated with accrualData');
    return;
  }

  // 1. Insert helper functions before function Ej
  const funcTarget = 'function Ej({loan:e,onOpenOts:t';
  if (!content.includes(funcTarget)) {
    throw new Error('Target function Ej not found in CLN_MNGR!');
  }
  content = content.replace(funcTarget, engineCode + funcTarget);

  // 2. Add simTargetDate state in Ej
  const stateTarget = 'function Ej({loan:e,onOpenOts:t,onOpenRecordPayment:r,onOpenClosureLink:n,onOpenSettlementLetter:o,onOpenNoc:l}){const[c,u]=M.useState("2026-08-14"),';
  const stateReplacement = 'function Ej({loan:e,onOpenOts:t,onOpenRecordPayment:r,onOpenClosureLink:n,onOpenSettlementLetter:o,onOpenNoc:l}){const todayStr=M.useMemo(()=>{const n=new Date();return`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`},[]),[simTargetDate,setSimTargetDate]=M.useState(todayStr),[c,u]=M.useState("2026-08-14"),';
  if (!content.includes(stateTarget)) {
    throw new Error('Target state declaration in Ej not found!');
  }
  content = content.replace(stateTarget, stateReplacement);

  // 3. Replace [amtTillDate,tenureLabel]=M.useMemo(...)
  const memoTarget = '[amtTillDate,tenureLabel]=M.useMemo(()=>{if(Boolean(e.isClosedByAccounts||["closed","paid","settled"].includes(String(e.status||"").toLowerCase())||["closed","paid","settled"].includes(String(e.rawStatus||"").toLowerCase())))return[0,"(Settled / Paid)"];try{const disbStr=e.disbursementDate||e.disbursedDate,tenureDays=Number(e.tenure||e.tenureDays||8),dailyRate=(e.interestRate!==void 0&&e.interestRate!==null?Number(e.interestRate):1)/100,principal=Number(e.principal)||0,paid=H||0;let diffDays=0;if(disbStr){const parts=String(disbStr).split(/[-\\/]/),d=parts.length===3?(parts[0].length===4?new Date(Number(parts[0]),Number(parts[1])-1,Number(parts[2])):new Date(Number(parts[2]),Number(parts[1])-1,Number(parts[0]))):new Date(disbStr);if(!isNaN(d.getTime())){d.setHours(0,0,0,0);const now=new Date();now.setHours(0,0,0,0);diffDays=Math.max(0,Math.floor((now.getTime()-d.getTime())/(1000*60*60*24)))}}if(diffDays===0){return[Math.max(0,principal-paid),"(Disbursal Day • 0% ROI)"]}if(diffDays<=tenureDays){const acc=Math.round(principal*dailyRate*diffDays);return[Math.max(0,principal+acc-paid),`(${diffDays} days elapsed)`]}else{const reg=Math.round(principal*dailyRate*tenureDays),ovDays=diffDays-tenureDays,ovInt=Math.round(principal*0.02*ovDays);return[Math.max(0,principal+reg+ovInt-paid),`(${tenureDays}d term + ${ovDays}d overdue @ 2%/day)`]}}catch{return[V,""]}},[e,H,V])';

  const memoReplacement = 'accrualData=M.useMemo(()=>{return calculateAmountToPayTillDate({principal:T,disbursedDate:e.disbursementDate||e.disbursedDate||e.disbursed_on||e.created_at,dueDate:e.dueDate||e.due_date,tenureDays:Number(e.tenure||e.tenureDays||8),dailyRoiPercent:(e.interestRate!==void 0&&e.interestRate!==null)?Number(e.interestRate):1,delayRoiPercent:2,totalPaid:H,status:e.status||e.rawStatus,targetDate:simTargetDate})},[T,e.disbursementDate,e.disbursedDate,e.disbursed_on,e.created_at,e.dueDate,e.due_date,e.tenure,e.tenureDays,e.interestRate,e.status,e.rawStatus,H,simTargetDate]),amtTillDate=accrualData.amountToPayTillDate,accrualBreakdownText=M.useMemo(()=>{if(accrualData.amountToPayTillDate===0&&accrualData.principal>0&&(H>=accrualData.grossPayable||["closed","paid","settled"].includes(String(e.status||"").toLowerCase())||["closed","paid","settled"].includes(String(e.rawStatus||"").toLowerCase())))return"Loan Settled / Paid • ₹0 Balance";if(accrualData.totalDaysPassed===0)return"Disbursal Day (T0) • 0% ROI | Accrued Int: ₹0";if(accrualData.isDelayed)return`${accrualData.regularDays}d @ ${accrualData.dailyRoiRate}% + ${accrualData.delayDays}d delay @ 2% | Accrued Int: ₹${accrualData.totalInterestTillDate.toLocaleString("en-IN")}`;return`${accrualData.regularDays}d @ ${accrualData.dailyRoiRate}% | Accrued Int: ₹${accrualData.totalInterestTillDate.toLocaleString("en-IN")}`},[accrualData,H,e.status,e.rawStatus])';

  if (!content.includes(memoTarget)) {
    throw new Error('Target memoTarget in Ej not found!');
  }
  content = content.replace(memoTarget, memoReplacement);

  // 4. Replace UI row with interactive Banner Card
  const uiTarget = 'a.jsxs("div",{className:"flex items-center justify-between",children:[a.jsxs("div",{className:"flex items-center gap-1.5 flex-wrap",children:[a.jsx("span",{className:"text-slate-500 font-medium",children:"Amount to be Paid Till Date:"}),tenureLabel&&a.jsx("span",{className:"text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded",children:tenureLabel})]}),a.jsx("span",{className:"font-bold text-emerald-600 font-mono text-sm",children:Sr(amtTillDate)})]})';

  const uiReplacement = 'a.jsxs("div",{className:`rounded-xl p-3.5 border transition-all my-1 ${accrualData.isDelayed?"bg-rose-50 border-rose-200 text-rose-950 shadow-2xs":"bg-blue-50 border-blue-200 text-blue-950 shadow-2xs"}`,children:[a.jsxs("div",{className:"flex items-start justify-between gap-2",children:[a.jsxs("div",{className:"space-y-1",children:[a.jsxs("div",{className:"flex items-center gap-2 flex-wrap",children:[a.jsx("span",{className:"text-xs font-bold text-slate-800 tracking-tight",children:"Amount to Pay Till Date"}),accrualData.isDelayed?a.jsx("span",{className:"px-2 py-0.5 text-[10px] font-extrabold text-rose-700 bg-rose-100 border border-rose-300 rounded-full",children:"Delayed (2%/day)"}):a.jsx("span",{className:"px-2 py-0.5 text-[10px] font-bold text-blue-700 bg-blue-100 border border-blue-300 rounded-full",children:"On Schedule (1%/day)"})]}),a.jsx("div",{className:`text-[11px] font-medium leading-tight ${accrualData.isDelayed?"text-rose-700":"text-blue-700"}`,children:accrualBreakdownText})]}),a.jsx("span",{className:`font-black font-mono text-base tracking-tight shrink-0 ${accrualData.isDelayed?"text-rose-700":"text-blue-700"}`,children:Sr(amtTillDate)})]}),a.jsxs("div",{className:"mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2 text-[11px]",children:[a.jsxs("div",{className:"flex items-center gap-1.5 text-slate-600 font-medium",children:[a.jsx("span",{className:"text-[10px] font-bold uppercase tracking-wider text-slate-500",children:"Target Date:"}),a.jsx("input",{type:"date",value:simTargetDate,onChange:ev=>setSimTargetDate(ev.target.value),className:"bg-white border border-slate-300 rounded-md px-2 py-0.5 text-[11px] font-semibold text-slate-800 shadow-2xs focus:ring-1 focus:ring-primary focus:outline-none"})]}),simTargetDate!==todayStr&&a.jsx("button",{type:"button",onClick:()=>setSimTargetDate(todayStr),className:"text-[10px] font-bold text-blue-700 hover:text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 px-2 py-0.5 rounded-md shadow-2xs transition-colors",children:"Today"})]})]})';

  if (!content.includes(uiTarget)) {
    throw new Error('Target uiTarget in Ej not found!');
  }
  content = content.replace(uiTarget, uiReplacement);

  fs.writeFileSync(filePath, content, 'utf8');
  console.log('✅ Successfully updated CLN_MNGR/assets/index-BAf1C1tZ.js');
}

// Function to update CLN_TM
function updateClnTm() {
  const filePath = path.resolve(__dirname, '../../CLN_TM/assets/index-D3gc6akj.js');
  let content = fs.readFileSync(filePath, 'utf8');

  if (content.includes('accrualData=$.useMemo')) {
    console.log('ℹ️ CLN_TM already updated with accrualData');
    return;
  }

  // 1. Insert helper functions before function bw
  const funcTarget = 'function bw({loan:e,onOpenOts:t';
  if (!content.includes(funcTarget)) {
    throw new Error('Target function bw not found in CLN_TM!');
  }
  content = content.replace(funcTarget, engineCode + funcTarget);

  // 2. Add simTargetDate state in bw
  const stateTarget = 'function bw({loan:e,onOpenOts:t,onOpenRecordPayment:r,onOpenClosureLink:n,onOpenSettlementLetter:i,onOpenNoc:s}){const[u,c]=$.useState("2026-08-14"),';
  const stateReplacement = 'function bw({loan:e,onOpenOts:t,onOpenRecordPayment:r,onOpenClosureLink:n,onOpenSettlementLetter:i,onOpenNoc:s}){const todayStr=$.useMemo(()=>{const n=new Date();return`${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`},[]),[simTargetDate,setSimTargetDate]=$.useState(todayStr),[u,c]=$.useState("2026-08-14"),';
  if (!content.includes(stateTarget)) {
    throw new Error('Target state declaration in bw not found!');
  }
  content = content.replace(stateTarget, stateReplacement);

  // 3. Replace [amtTillDate,tenureLabel]=$.useMemo(...)
  const memoTarget = '[amtTillDate,tenureLabel]=$.useMemo(()=>{if(U<=0)return[0,"(Settled / Paid)"];try{const disbStr=e.disbursementDate||e.disbursedDate,tenureDays=Number(e.tenure||e.tenureDays||8),dailyRate=(e.interestRate!==void 0&&e.interestRate!==null?Number(e.interestRate):1)/100,principal=Number(e.principal)||0,paid=W||0;let diffDays=0;if(disbStr){const parts=String(disbStr).split(/[-\\/]/),d=parts.length===3?(parts[0].length===4?new Date(Number(parts[0]),Number(parts[1])-1,Number(parts[2])):new Date(Number(parts[2]),Number(parts[1])-1,Number(parts[0]))):new Date(disbStr);if(!isNaN(d.getTime())){d.setHours(0,0,0,0);const now=new Date();now.setHours(0,0,0,0);diffDays=Math.max(0,Math.floor((now.getTime()-d.getTime())/(1000*60*60*24)))}}if(diffDays===0){return[Math.max(0,principal-paid),"(Disbursal Day • 0% ROI)"]}if(diffDays<=tenureDays){const acc=Math.round(principal*dailyRate*diffDays);return[Math.max(0,principal+acc-paid),`(${diffDays} days elapsed)`]}else{const reg=Math.round(principal*dailyRate*tenureDays),ovDays=diffDays-tenureDays,ovInt=Math.round(principal*0.02*ovDays);return[Math.max(0,principal+reg+ovInt-paid),`(${tenureDays}d term + ${ovDays}d overdue @ 2%/day)`]}}catch{return[U,""]}},[e,W,U])';

  const memoReplacement = 'accrualData=$.useMemo(()=>{return calculateAmountToPayTillDate({principal:E,disbursedDate:e.disbursementDate||e.disbursedDate||e.disbursed_on||e.created_at,dueDate:e.dueDate||e.due_date,tenureDays:Number(e.tenure||e.tenureDays||8),dailyRoiPercent:(e.interestRate!==void 0&&e.interestRate!==null)?Number(e.interestRate):1,delayRoiPercent:2,totalPaid:W,status:e.status||e.rawStatus,targetDate:simTargetDate})},[E,e.disbursementDate,e.disbursedDate,e.disbursed_on,e.created_at,e.dueDate,e.due_date,e.tenure,e.tenureDays,e.interestRate,e.status,e.rawStatus,W,simTargetDate]),amtTillDate=accrualData.amountToPayTillDate,accrualBreakdownText=$.useMemo(()=>{if(accrualData.amountToPayTillDate===0&&accrualData.principal>0&&(W>=accrualData.grossPayable||["closed","paid","settled"].includes(String(e.status||"").toLowerCase())||["closed","paid","settled"].includes(String(e.rawStatus||"").toLowerCase())))return"Loan Settled / Paid • ₹0 Balance";if(accrualData.totalDaysPassed===0)return"Disbursal Day (T0) • 0% ROI | Accrued Int: ₹0";if(accrualData.isDelayed)return`${accrualData.regularDays}d @ ${accrualData.dailyRoiRate}% + ${accrualData.delayDays}d delay @ 2% | Accrued Int: ₹${accrualData.totalInterestTillDate.toLocaleString("en-IN")}`;return`${accrualData.regularDays}d @ ${accrualData.dailyRoiRate}% | Accrued Int: ₹${accrualData.totalInterestTillDate.toLocaleString("en-IN")}`},[accrualData,W,e.status,e.rawStatus])';

  if (!content.includes(memoTarget)) {
    throw new Error('Target memoTarget in bw not found!');
  }
  content = content.replace(memoTarget, memoReplacement);

  // 4. Replace UI row with interactive Banner Card
  const uiTarget = 'l.jsxs("div",{className:"flex items-center justify-between",children:[l.jsxs("div",{className:"flex items-center gap-1.5 flex-wrap",children:[l.jsx("span",{className:"text-slate-500 font-medium",children:"Amount to be Paid Till Date:"}),tenureLabel&&l.jsx("span",{className:"text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded",children:tenureLabel})]}),l.jsx("span",{className:"font-bold text-emerald-600 font-mono text-sm",children:hr(amtTillDate)})]})';

  const uiReplacement = 'l.jsxs("div",{className:`rounded-xl p-3.5 border transition-all my-1 ${accrualData.isDelayed?"bg-rose-50 border-rose-200 text-rose-950 shadow-2xs":"bg-blue-50 border-blue-200 text-blue-950 shadow-2xs"}`,children:[l.jsxs("div",{className:"flex items-start justify-between gap-2",children:[l.jsxs("div",{className:"space-y-1",children:[l.jsxs("div",{className:"flex items-center gap-2 flex-wrap",children:[l.jsx("span",{className:"text-xs font-bold text-slate-800 tracking-tight",children:"Amount to Pay Till Date"}),accrualData.isDelayed?l.jsx("span",{className:"px-2 py-0.5 text-[10px] font-extrabold text-rose-700 bg-rose-100 border border-rose-300 rounded-full",children:"Delayed (2%/day)"}):l.jsx("span",{className:"px-2 py-0.5 text-[10px] font-bold text-blue-700 bg-blue-100 border border-blue-300 rounded-full",children:"On Schedule (1%/day)"})]}),l.jsx("div",{className:`text-[11px] font-medium leading-tight ${accrualData.isDelayed?"text-rose-700":"text-blue-700"}`,children:accrualBreakdownText})]}),l.jsx("span",{className:`font-black font-mono text-base tracking-tight shrink-0 ${accrualData.isDelayed?"text-rose-700":"text-blue-700"}`,children:hr(amtTillDate)})]}),l.jsxs("div",{className:"mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2 text-[11px]",children:[l.jsxs("div",{className:"flex items-center gap-1.5 text-slate-600 font-medium",children:[l.jsx("span",{className:"text-[10px] font-bold uppercase tracking-wider text-slate-500",children:"Target Date:"}),l.jsx("input",{type:"date",value:simTargetDate,onChange:ev=>setSimTargetDate(ev.target.value),className:"bg-white border border-slate-300 rounded-md px-2 py-0.5 text-[11px] font-semibold text-slate-800 shadow-2xs focus:ring-1 focus:ring-primary focus:outline-none"})]}),simTargetDate!==todayStr&&l.jsx("button",{type:"button",onClick:()=>setSimTargetDate(todayStr),className:"text-[10px] font-bold text-blue-700 hover:text-blue-900 bg-white border border-blue-200 hover:bg-blue-50 px-2 py-0.5 rounded-md shadow-2xs transition-colors",children:"Today"})]})]})';

  if (!content.includes(uiTarget)) {
    throw new Error('Target uiTarget in bw not found!');
  }
  content = content.replace(uiTarget, uiReplacement);

  fs.writeFileSync(filePath, content, 'utf8');
  console.log('✅ Successfully updated CLN_TM/assets/index-D3gc6akj.js');
}

try {
  updateClnMngr();
  updateClnTm();
  console.log('🎉 Both CLN_MNGR and CLN_TM successfully updated!');
} catch (err) {
  console.error('❌ Error updating frontend bundles:', err.message);
  process.exit(1);
}
