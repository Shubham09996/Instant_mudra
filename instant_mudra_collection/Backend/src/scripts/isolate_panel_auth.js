const fs = require('fs');
const path = require('path');

const rootDir = path.join(__dirname, '../../..');
const tmPath = path.join(rootDir, 'CLN_TM/assets/index-D3gc6akj.js');
const mngrPath = path.join(rootDir, 'CLN_MNGR/assets/index-BAf1C1tZ.js');

// 1. UPDATE CLN_TM
if (fs.existsSync(tmPath)) {
  let tm = fs.readFileSync(tmPath, 'utf8');

  // Replace storage keys
  tm = tm.replace(/Rp="[a-zA-Z0-9_]*auth_token",Lp="[a-zA-Z0-9_]*auth_user"/g, 'Rp="friendly_salary_tm_auth_token",Lp="friendly_salary_tm_auth_user"');

  // Update nr definition in CLN_TM
  const oldNrRegex = /nr=\{get:[\s\S]*?setUser:e=>\{[\s\S]*?\}\}\};/;
  const newNr = 'nr={get:()=>{try{return sessionStorage.getItem(Rp)||sessionStorage.getItem("clnteam_token")||sessionStorage.getItem("collection_token")||sessionStorage.getItem("token")||localStorage.getItem(Rp)||localStorage.getItem("clnteam_token")||localStorage.getItem("collection_token")||localStorage.getItem("token")||null}catch{return null}},set:e=>{try{sessionStorage.setItem(Rp,e),sessionStorage.setItem("clnteam_token",e),sessionStorage.setItem("clnteam_authenticated","true"),localStorage.setItem(Rp,e),localStorage.setItem("clnteam_token",e),localStorage.setItem("clnteam_authenticated","true")}catch{}},remove:()=>{try{sessionStorage.removeItem(Rp),sessionStorage.removeItem(Lp),sessionStorage.removeItem("clnteam_token"),sessionStorage.removeItem("collection_token"),sessionStorage.removeItem("clnteam_authenticated"),sessionStorage.removeItem("clnteam_user"),sessionStorage.removeItem("_fl_tm_act"),localStorage.removeItem(Rp),localStorage.removeItem(Lp),localStorage.removeItem("clnteam_token"),localStorage.removeItem("collection_token"),localStorage.removeItem("clnteam_authenticated"),localStorage.removeItem("clnteam_user"),localStorage.removeItem("_fl_tm_act")}catch{}},getUser:()=>{try{let raw=sessionStorage.getItem(Lp)||sessionStorage.getItem("clnteam_user")||sessionStorage.getItem("user")||localStorage.getItem(Lp)||localStorage.getItem("clnteam_user")||localStorage.getItem("user");if(!raw)return null;let u=null;if(typeof raw==="string"){try{u=JSON.parse(raw)}catch{u={name:raw,email:raw,role:"Collection Executive"}}}else{u=raw}if(!u||typeof u!=="object")return null;const em=(u.email||"").toLowerCase(),r=String(u.role||u.rawRole||"").toUpperCase(),isMngr=r==="COLLECTION MANAGER"||r==="COLLECTION_MANAGEMENT"||r==="CLNMANAGEMENT"||r==="ADMIN"||r==="COLLECTION_MANAGER"||u.role==="Collection Manager"||em==="manager@friendlysalary.com"||em==="collection@friendlysalary.com";if(isMngr){nr.remove();return null}if(!u.role||u.role==="COLLECTION_TEAM"||u.role==="CLNTEAM"||u.role==="COLLECTION"){u.role="Collection Executive"}return u}catch{return null}},setUser:e=>{try{const v=typeof e==="object"?JSON.stringify(e):String(e);sessionStorage.setItem(Lp,v),sessionStorage.setItem("clnteam_user",v),localStorage.setItem(Lp,v),localStorage.setItem("clnteam_user",v)}catch{}}};';

  if (oldNrRegex.test(tm)) {
    tm = tm.replace(oldNrRegex, newNr);
  }

  // Update wn headers
  const oldWnHeaders = 'n={"Content-Type":"application/json",...t.headers||{}};';
  const newWnHeaders = 'n={"Content-Type":"application/json","x-panel-type":"team",...t.headers||{}};';
  if (tm.includes(oldWnHeaders)) {
    tm = tm.replace(oldWnHeaders, newWnHeaders);
  }

  // Update Kv object in CLN_TM
  const oldKvRegex = /const Kv=\{login:[\s\S]*?isAuthenticated:\(\)=>!+nr\.get\(\)\}/;
  const newKv = 'const Kv={login:async(e,t)=>{try{const r=await wn("/auth/login",{method:"POST",body:JSON.stringify({email:e,password:t,panel:"team"})});if(r&&r.user){const em=(r.user.email||"").toLowerCase(),rl=String(r.user.role||r.user.rawRole||"").toUpperCase(),isMngr=rl==="COLLECTION MANAGER"||rl==="COLLECTION_MANAGEMENT"||rl==="CLNMANAGEMENT"||rl==="ADMIN"||rl==="COLLECTION_MANAGER"||r.user.role==="Collection Manager"||em==="manager@friendlysalary.com"||em==="collection@friendlysalary.com";if(isMngr){nr.remove();return{success:!1,message:"Access Denied: Collection Officer / Manager credentials can only log in through the Manager Panel."}}}return r&&r.token&&(nr.set(r.token),nr.setUser(r.user)),r}catch(r){return{success:!1,message:r.message||"Invalid credentials"}}},logout:async()=>{try{await wn("/auth/logout",{method:"POST"})}catch{}return nr.remove(),{success:!0}},isAuthenticated:()=>!!nr.get()&&!!nr.getUser()}';

  if (oldKvRegex.test(tm)) {
    tm = tm.replace(oldKvRegex, newKv);
  }

  fs.writeFileSync(tmPath, tm, 'utf8');
  console.log('✅ CLN_TM bundle updated successfully');
}

// 2. UPDATE CLN_MNGR
if (fs.existsSync(mngrPath)) {
  let mngr = fs.readFileSync(mngrPath, 'utf8');

  // Replace storage keys
  mngr = mngr.replace(/Vp="[a-zA-Z0-9_]*auth_token",Kp="[a-zA-Z0-9_]*auth_user"/g, 'Vp="friendly_salary_mngr_auth_token",Kp="friendly_salary_mngr_auth_user"');

  // Update si definition in CLN_MNGR
  const oldSiRegex = /si=\{get:[\s\S]*?setUser:e=>\{[\s\S]*?\}\}\};/;
  const newSi = 'si={get:()=>{try{return sessionStorage.getItem(Vp)||sessionStorage.getItem("clnmanagement_token")||sessionStorage.getItem("collection_mgmt_token")||sessionStorage.getItem("token")||localStorage.getItem(Vp)||localStorage.getItem("clnmanagement_token")||localStorage.getItem("collection_mgmt_token")||localStorage.getItem("token")||null}catch{return null}},set:e=>{try{sessionStorage.setItem(Vp,e),sessionStorage.setItem("clnmanagement_token",e),sessionStorage.setItem("clnmanagement_authenticated","true"),localStorage.setItem(Vp,e),localStorage.setItem("clnmanagement_token",e),localStorage.setItem("clnmanagement_authenticated","true")}catch{}},remove:()=>{try{sessionStorage.removeItem(Vp),sessionStorage.removeItem(Kp),sessionStorage.removeItem("clnmanagement_token"),sessionStorage.removeItem("collection_mgmt_token"),sessionStorage.removeItem("clnmanagement_authenticated"),sessionStorage.removeItem("clnmanagement_user"),sessionStorage.removeItem("_fl_mngr_act"),localStorage.removeItem(Vp),localStorage.removeItem(Kp),localStorage.removeItem("clnmanagement_token"),localStorage.removeItem("collection_mgmt_token"),localStorage.removeItem("clnmanagement_authenticated"),localStorage.removeItem("clnmanagement_user"),localStorage.removeItem("_fl_mngr_act")}catch{}},getUser:()=>{try{let raw=sessionStorage.getItem(Kp)||sessionStorage.getItem("clnmanagement_user")||sessionStorage.getItem("user")||localStorage.getItem(Kp)||localStorage.getItem("clnmanagement_user")||localStorage.getItem("user");if(!raw)return null;let u=null;if(typeof raw==="string"){try{u=JSON.parse(raw)}catch{u={name:raw,email:raw,role:"Collection Manager"}}}else{u=raw}if(!u||typeof u!=="object")return null;const em=(u.email||"").toLowerCase(),r=String(u.role||u.rawRole||"").toUpperCase(),isMngr=r==="COLLECTION MANAGER"||r==="COLLECTION_MANAGEMENT"||r==="CLNMANAGEMENT"||r==="ADMIN"||r==="COLLECTION_MANAGER"||u.role==="Collection Manager"||em==="manager@friendlysalary.com"||em==="collection@friendlysalary.com";if(!isMngr){si.remove();return null}if(!u.role||u.role==="COLLECTION_MANAGEMENT"||u.role==="CLNMANAGEMENT"){u.role="Collection Manager"}return u}catch{return null}},setUser:e=>{try{const v=typeof e==="object"?JSON.stringify(e):String(e);sessionStorage.setItem(Kp,v),sessionStorage.setItem("clnmanagement_user",v),localStorage.setItem(Kp,v),localStorage.setItem("clnmanagement_user",v)}catch{}}};';

  if (oldSiRegex.test(mngr)) {
    mngr = mngr.replace(oldSiRegex, newSi);
  }

  // Update Cn headers
  const oldCnHeaders = 'o={"Content-Type":"application/json",...t.headers||{}};';
  const newCnHeaders = 'o={"Content-Type":"application/json","x-panel-type":"manager",...t.headers||{}};';
  if (mngr.includes(oldCnHeaders)) {
    mngr = mngr.replace(oldCnHeaders, newCnHeaders);
  }

  // Update ay object in CLN_MNGR
  const oldAyRegex = /const ay=\{login:[\s\S]*?isAuthenticated:\(\)=>!+si\.get\(\)\}/;
  const newAy = 'const ay={login:async(e,t)=>{try{const r=await Cn("/auth/login",{method:"POST",body:JSON.stringify({email:e,password:t,panel:"manager"})});if(r&&r.user){const em=(r.user.email||"").toLowerCase(),rl=String(r.user.role||r.user.rawRole||"").toUpperCase(),isMngr=rl==="COLLECTION MANAGER"||rl==="COLLECTION_MANAGEMENT"||rl==="CLNMANAGEMENT"||rl==="ADMIN"||rl==="COLLECTION_MANAGER"||r.user.role==="Collection Manager"||em==="manager@friendlysalary.com"||em==="collection@friendlysalary.com";if(!isMngr){si.remove();return{success:!1,message:"Access Denied: Only Collection Manager accounts can log in through the Manager Panel."}}}return r&&r.token&&(si.set(r.token),si.setUser(r.user)),r}catch(r){return{success:!1,message:r.message||"Invalid credentials"}}},logout:async()=>{try{await Cn("/auth/logout",{method:"POST"})}catch{}return si.remove(),{success:!0}},isAuthenticated:()=>!!si.get()&&!!si.getUser()}';

  if (oldAyRegex.test(mngr)) {
    mngr = mngr.replace(oldAyRegex, newAy);
  }

  fs.writeFileSync(mngrPath, mngr, 'utf8');
  console.log('✅ CLN_MNGR bundle updated successfully');
}
