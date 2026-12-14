const fs = require('fs');
const path = require('path');

function processFile(relPath, isTM) {
  const filePath = path.resolve(__dirname, '../../', relPath);
  let content = fs.readFileSync(filePath, 'utf8');
  const jsx = isTM ? 'l' : 'a';

  console.log(`\nProcessing ${relPath} (jsx: ${jsx})...`);

  // 1. Text headers and labels
  if (!isTM) {
    content = content.replace('children:"Daily Collection Target & Profit/Loss Hub"', 'children:"Daily Collection Target Hub"');
    content = content.replace('children:"Bucket-Wise Collection Target & Profit/Loss Breakdown"', 'children:"Bucket-Wise Collection Target Breakdown"');
    content = content.replace('children:["Contributing Loan Accounts & Profit Audit"', 'children:["Contributing Loan Accounts Audit"');
  } else {
    content = content.replace('children:"My Daily Collection Target & Profit/Loss Hub"', 'children:"My Daily Collection Target Hub"');
    content = content.replace('children:"My Bucket-Wise Collection Target & Profit/Loss Breakdown"', 'children:"My Bucket-Wise Collection Target Breakdown"');
    content = content.replace('children:["My Assigned Contributing Accounts & Profit Audit"', 'children:["My Assigned Contributing Accounts Audit"');
  }

  content = content.replace(
    'children:"10% File Charge on Principal + Accrued Interest (from Disbursal+1) - Waivers"',
    'children:"Collection target, payment recovery & portfolio delinquency tracking"'
  );
  content = content.replace(
    'children:"Itemized account ledger with Disbursal Date, Interest Days, 10% File Charge, Interest Accrual, Waivers & Net P&L."',
    'children:"Itemized account ledger with Disbursal Date, Interest Days, 10% File Charge, Interest Accrual, Waivers & Recoveries."'
  );

  // 2. KPI Cards Row: grid class
  const oldGridClass = `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5 pt-1`;
  const newGridClass = `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pt-1`;
  if (!content.includes(oldGridClass)) {
    throw new Error(`oldGridClass not found in ${relPath}`);
  }
  content = content.replace(oldGridClass, newGridClass);
  console.log('✅ Updated grid to 4 columns');

  // 3. Remove Card 4 and Card 5 from KPI cards
  const idxCard4 = content.indexOf('// 4. Dedicated Profit');
  const idxCard6 = content.indexOf('// 6. Total Waivers Given');
  if (idxCard4 === -1 || idxCard6 === -1 || idxCard4 >= idxCard6) {
    throw new Error(`Card 4 or Card 6 not found in ${relPath}`);
  }
  const toCut = content.slice(idxCard4, idxCard6);
  content = content.slice(0, idxCard4) + '// 4. Total Waivers Given\n        ' + content.slice(idxCard6 + '// 6. Total Waivers Given'.length);
  console.log('✅ Removed Card 4 (Profit Realized) and Card 5 (Net Profit / Loss)');

  // 4. Bucket Table thead: remove Total Profit and Net Profit / Loss
  const thTotalProfit = `${jsx}.jsx("th",{className:"p-3 text-right",children:"Total Profit"}),\n              `;
  const thNetProfit = `${jsx}.jsx("th",{className:"p-3 text-right",children:"Net Profit / Loss"}),\n              `;
  
  if (content.includes(thTotalProfit)) {
    content = content.replace(thTotalProfit, '');
  } else {
    // try without newline
    const alt = `${jsx}.jsx("th",{className:"p-3 text-right",children:"Total Profit"}),`;
    content = content.replace(alt, '');
  }

  if (content.includes(thNetProfit)) {
    content = content.replace(thNetProfit, '');
  } else {
    const alt = `${jsx}.jsx("th",{className:"p-3 text-right",children:"Net Profit / Loss"}),`;
    content = content.replace(alt, '');
  }
  console.log('✅ Removed Bucket Table headers (Total Profit, Net Profit / Loss)');

  // 5. Bucket Table tbody: remove grossProfit and netProfitLoss cells
  const tdGrossProfitPattern = `${jsx}.jsx("td",{style:{color:"#047857"},className:"p-3 text-right font-mono font-extrabold",children:fmt(b.grossProfit||((b.fileCharge10Pct||0)+(b.interestEarned||0)))}),\n                  `;
  const tdNetProfitPattern = `${jsx}.jsx("td",{style:{color:isP?"#047857":"#dc2626"},className:"p-3 text-right font-mono font-extrabold",children:(isP?"+":"")+fmt(b.netProfitLoss)}),\n                  `;

  if (content.includes(tdGrossProfitPattern)) {
    content = content.replace(tdGrossProfitPattern, '');
  } else {
    const alt = `${jsx}.jsx("td",{style:{color:"#047857"},className:"p-3 text-right font-mono font-extrabold",children:fmt(b.grossProfit||((b.fileCharge10Pct||0)+(b.interestEarned||0)))}),`;
    content = content.replace(alt, '');
  }

  if (content.includes(tdNetProfitPattern)) {
    content = content.replace(tdNetProfitPattern, '');
  } else {
    const alt = `${jsx}.jsx("td",{style:{color:isP?"#047857":"#dc2626"},className:"p-3 text-right font-mono font-extrabold",children:(isP?"+":"")+fmt(b.netProfitLoss)}),`;
    content = content.replace(alt, '');
  }
  console.log('✅ Removed Bucket Table cells (grossProfit, netProfitLoss)');

  // 6. Drilldown Table thead: remove Total Profit and Net P&L
  const drillTotalProfit = `${jsx}.jsx("th",{className:"p-2.5 text-right",children:"Total Profit"}),\n                  `;
  const drillNetPL = `${jsx}.jsx("th",{className:"p-2.5 text-right",children:"Net P&L"}),\n                  `;

  if (content.includes(drillTotalProfit)) {
    content = content.replace(drillTotalProfit, '');
  } else {
    const alt = `${jsx}.jsx("th",{className:"p-2.5 text-right",children:"Total Profit"}),`;
    content = content.replace(alt, '');
  }

  if (content.includes(drillNetPL)) {
    content = content.replace(drillNetPL, '');
  } else {
    const alt = `${jsx}.jsx("th",{className:"p-2.5 text-right",children:"Net P&L"}),`;
    content = content.replace(alt, '');
  }
  console.log('✅ Removed Drilldown Table headers (Total Profit, Net P&L)');

  // 7. Drilldown Table tbody: remove grossProfit and netProfitLoss cells
  const tdDrillGrossPattern = `${jsx}.jsx("td",{style:{color:"#047857"},className:"p-2.5 text-right font-mono font-bold",children:fmt(lAcc.grossProfit||((lAcc.fileCharge10Pct||0)+(lAcc.accruedInterest||0)))}),\n                      `;
  const tdDrillNetPattern = `${jsx}.jsx("td",{style:{color:isP?"#047857":"#dc2626"},className:"p-2.5 text-right font-mono font-extrabold",children:(isP?"+":"")+fmt(lAcc.netProfitLoss)}),\n                      `;

  if (content.includes(tdDrillGrossPattern)) {
    content = content.replace(tdDrillGrossPattern, '');
  } else {
    const alt = `${jsx}.jsx("td",{style:{color:"#047857"},className:"p-2.5 text-right font-mono font-bold",children:fmt(lAcc.grossProfit||((lAcc.fileCharge10Pct||0)+(lAcc.accruedInterest||0)))}),`;
    content = content.replace(alt, '');
  }

  if (content.includes(tdDrillNetPattern)) {
    content = content.replace(tdDrillNetPattern, '');
  } else {
    const alt = `${jsx}.jsx("td",{style:{color:isP?"#047857":"#dc2626"},className:"p-2.5 text-right font-mono font-extrabold",children:(isP?"+":"")+fmt(lAcc.netProfitLoss)}),`;
    content = content.replace(alt, '');
  }
  console.log('✅ Removed Drilldown Table cells (grossProfit, netProfitLoss)');

  fs.writeFileSync(filePath, content, 'utf8');
  console.log(`🎉 Successfully updated ${relPath}`);
}

try {
  processFile('CLN_MNGR/assets/index-BAf1C1tZ.js', false);
  processFile('CLN_TM/assets/index-D3gc6akj.js', true);
  console.log('\nAll files processed successfully!');
} catch (err) {
  console.error('\n❌ Fatal error:', err.message);
  process.exit(1);
}
