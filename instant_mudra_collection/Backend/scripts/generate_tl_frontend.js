const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '../../');
const mngrDir = path.join(rootDir, 'CLN_MNGR');
const tlDir = path.join(rootDir, 'CLN_TL');

console.log('Reading MNGR bundle...');
let code = fs.readFileSync(path.join(mngrDir, 'assets', 'index-BAf1C1tZ.js'), 'utf8');
console.log('Original size:', (code.length / 1024 / 1024).toFixed(2), 'MB');

// 1. Storage Keys
code = code.replace(/friendly_salary_mngr_auth_token/g, 'friendly_salary_tl_auth_token');
code = code.replace(/friendly_salary_mngr_auth_user/g, 'friendly_salary_tl_auth_user');
code = code.replace(/clnmanagement_token/g, 'clntl_token');
code = code.replace(/clnmanagement_user/g, 'clntl_user');
code = code.replace(/clnmanagement_authenticated/g, 'clntl_authenticated');
code = code.replace(/_fl_mngr_act/g, '_fl_tl_act');

// 2. API Headers
code = code.replace(/"x-panel-type":"manager"/g, '"x-panel-type":"tl"');
code = code.replace(/'x-panel-type':'manager'/g, "'x-panel-type':'tl'");
code = code.replace(/panel:"manager"/g, 'panel:"tl"');

// 3. Header title: Management Desk -> Team Leader Desk
code = code.replace(/children:"Management Desk"/g, 'children:"Team Leader Desk"');

// 4. Default user fallback & Role checks
// Default fallback:
code = code.replace(
  /{id:201,name:"Collection Manager",email:"manager@friendlysalary\.com",role:"COLLECTION_MANAGEMENT",branch_id:1}/g,
  '{id:0,name:"Collection Team Leader",email:"tl@friendlysalary.com",role:"Collection Team Leader",branch_id:1,rawRole:"COLLECTION_TEAM_LEADER"}'
);

// In si.getUser():
// Replace role normalizer so Collection Team Leader is recognized
const mngrCheckTarget = 'const em=(u.email||"").toLowerCase(),r=String(u.role||u.rawRole||"").toUpperCase(),isMngr=r==="COLLECTION MANAGER"||r==="COLLECTION_MANAGEMENT"||r==="CLNMANAGEMENT"||r==="ADMIN"||r==="COLLECTION_MANAGER"||u.role==="Collection Manager"||em==="manager@friendlysalary.com"||em==="manager@friendlysalary.com";if(!isMngr){u.role="Collection Manager"}if(!u.role||u.role==="COLLECTION_MANAGEMENT"||u.role==="CLNMANAGEMENT"){u.role="Collection Manager"}';
const tlCheckReplacement = 'const em=(u.email||"").toLowerCase(),r=String(u.role||u.rawRole||"").toUpperCase(),isTL=r.includes("TEAM_LEADER")||r.includes("TEAM LEADER")||r.includes("TL")||r==="COLLECTION_TEAM_LEADER"||u.role==="Collection Team Leader"||r==="COLLECTION MANAGER"||r==="ADMIN";if(!isTL){u.role="Collection Team Leader"}if(!u.role||u.role==="COLLECTION_TEAM_LEADER"||u.role==="COLLECTION_TL"){u.role="Collection Team Leader"}';

if (code.includes(mngrCheckTarget)) {
  code = code.replace(mngrCheckTarget, tlCheckReplacement);
  console.log('✅ Updated getUser role check');
} else {
  console.warn('⚠️ getUser role check target not found, searching alternative...');
}

// 5. In login function:
// Replace role check on login response
const loginCheckTarget = 'if(r&&r.user){const em=(r.user.email||"").toLowerCase(),rl=String(r.user.role||r.user.rawRole||"").toUpperCase(),isMngr=rl==="COLLECTION MANAGER"||rl==="COLLECTION_MANAGEMENT"||rl==="CLNMANAGEMENT"||rl==="ADMIN"||rl==="COLLECTION_MANAGER"||r.user.role==="Collection Manager"||em==="manager@friendlysalary.com";if(!isMngr){si.remove();return{success:!1,message:"Access Denied: Only Collection Manager accounts can log in through the Manager Panel."}}}';
const loginCheckReplacement = 'if(r&&r.user){const em=(r.user.email||"").toLowerCase(),rl=String(r.user.role||r.user.rawRole||"").toUpperCase(),isTL=rl.includes("TEAM_LEADER")||rl.includes("TEAM LEADER")||rl.includes("TL")||rl==="COLLECTION_TEAM_LEADER"||r.user.role==="Collection Team Leader"||rl==="COLLECTION MANAGER"||rl==="ADMIN";if(!isTL){si.remove();return{success:!1,message:"Access Denied: Only Collection Team Leaders can log in through the Team Leader Panel."}}}';

if (code.includes(loginCheckTarget)) {
  code = code.replace(loginCheckTarget, loginCheckReplacement);
  console.log('✅ Updated login role check');
} else {
  console.warn('⚠️ loginCheckTarget not found');
}

// 6. Login form text
code = code.replace(
  /children:"Friendly Salary Collection Panel"/g,
  'children:"Friendly Salary Collection TL Panel"'
);
code = code.replace(
  /children:"Collection Manager Email \/ ID"/g,
  'children:"Collection Team Leader Email / ID"'
);
code = code.replace(
  /placeholder:"Enter your registered collection email"/g,
  'placeholder:"Enter your Collection Team Leader email"'
);

// 7. Navigation tab labels & items
// Change label: Telecaller -> Team Members
code = code.replace(
  /{id:"agents",label:"Telecaller",Icon:K3}/g,
  '{id:"agents",label:"Team Members",Icon:K3}'
);

// Change Header Module mapping text:
code = code.replace(
  /agents:"Telecaller Performance Metrics"/g,
  'agents:"Team Members Performance Desk"'
);

// 8. In rV (Telecaller Performance -> Team Members Performance)
code = code.replace(
  /children:"Telecaller Performance"/g,
  'children:"Team Members Performance"'
);
code = code.replace(
  /children:"Target attainment, recovery efficiency, assigned cases & daily call analytics"/g,
  'children:"Live performance of collection executives working under your leadership"'
);

// 9. Remove Team Hierarchy from CTL Navigation & View Renderer
code = code.replace(',{id:"team_hierarchy",label:"Team Hierarchy",Icon:Yn}', '');
code = code.replace(',l==="team_hierarchy"&&a.jsx("div",{className:"flex-1 overflow-auto",children:a.jsx(TeamHierarchyView,{onInspectBorrower:Ct})})', '');
code = code.replace('"/team-hierarchy":"team_hierarchy"', '"/team-hierarchy":"dashboard"');
code = code.replace('team_hierarchy:"/team-hierarchy",', '');

// 10. Remove Multi-Branch Comparison Widget from CTL Dashboard (CTL belongs only to their branch)
code = code.replace('a.jsx(_BranchWiseCollectionWidget,{branchCollections:u==null?void 0:u.branchWiseCollections,branchesSummary:u==null?void 0:u.branchesSummary,branches:u==null?void 0:u.branches,loans:e,currencyFormatter:J,onInspectBorrower:c}),', '');

// 11. Clean Token Fallbacks & Force Real Login Authentication
code = code.replace(
  'localStorage.getItem("token")||"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MjAxLCJuYW1lIjoiQ29sbGVjdGlvbiBNYW5hZ2VyIiwiZW1haWwiOiJtYW5hZ2VyQGZyaWVuZGx5c2FsYXJ5LmNvbSIsInJvbGUiOiJDT0xMRUNUSU9OX01BTkFHRU1FTlQiLCJicmFuY2hfaWQiOjEsImlhdCI6MTc5NDg5OTY1MCwiZXhwIjoxODI2NDM1NjUwfQ.LhQ3mj6eTs2WIq9gAw-rj6Std1HqRcp2Vn-d_UPcBXY"}catch{return "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6MjAxLCJuYW1lIjoiQ29sbGVjdGlvbiBNYW5hZ2VyIiwiZW1haWwiOiJtYW5hZ2VyQGZyaWVuZGx5c2FsYXJ5LmNvbSIsInJvbGUiOiJDT0xMRUNUSU9OX01BTkFHRU1FTlQiLCJicmFuY2hfaWQiOjEsImlhdCI6MTc5NDg5OTY1MCwiZXhwIjoxODI2NDM1NjUwfQ.LhQ3mj6eTs2WIq9gAw-rj6Std1HqRcp2Vn-d_UPcBXY"}',
  'localStorage.getItem("token")||null}catch{return null}'
);
code = code.replace(
  'if(!raw)return {id:0,name:"Collection Team Leader",email:"tl@friendlysalary.com",role:"Collection Team Leader",branch_id:1,rawRole:"COLLECTION_TEAM_LEADER"};',
  'if(!raw)return null;'
);
code = code.replace(
  'catch{u={name:raw,email:raw,role:"Collection Manager"}}',
  'catch{u={name:raw,email:raw,role:"Collection Team Leader"}}'
);
code = code.replace(
  'function lV(){const[e,t]=M.useState(()=>si.getUser()||{id:0,name:"Collection Team Leader",email:"tl@friendlysalary.com",role:"Collection Team Leader",branch_id:1,rawRole:"COLLECTION_TEAM_LEADER"}),[r,n]=M.useState(!0)',
  'function lV(){const[e,t]=M.useState(()=>si.getUser()),[r,n]=M.useState(()=>Boolean(si.get()&&si.getUser()))'
);
code = code.replace(
  'si={get:()=>{',
  'si={get:()=>{',
);
code = code.replace(
  'set:e=>{try{sessionStorage.setItem(Vp,e)',
  'getToken:()=>si.get(),set:e=>{try{sessionStorage.setItem(Vp,e)'
);

// Write to CLN_TL/assets/index-tl.js
const destJs = path.join(tlDir, 'assets', 'index-tl.js');
fs.writeFileSync(destJs, code, 'utf8');
console.log('✅ CLN_TL/assets/index-tl.js generated successfully: ' + (code.length / 1024 / 1024).toFixed(2) + ' MB');
