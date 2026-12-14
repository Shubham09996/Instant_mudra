const fs = require('fs');
const path = require('path');

// 1. Patch CLN_TL/assets/index-tl.js
function patchTl() {
  const p = path.join(__dirname, '../../CLN_TL/assets/index-tl.js');
  let content = fs.readFileSync(p, 'utf8');

  // Fix document URLs: point strictly to collectionmanager.friendlysalary.site where files exist
  const regexOld1 = /`https:\/\/friendlysalary\.com\$\{e\.filePath\.startsWith\("\/"\)\?"":"\/"\}\$\{e\.filePath\}`:`https:\/\/collectionmanager\.friendlysalary\.site\/customer_documents\/\$\{e\.fileName\}`\)\)\.replace\(\/https\?:\\\/\\\/\(crd\\\.friendlysalary\\\.com\|collectionmanager\\\.friendlysalary\\\.site\|friendlysalary\\\.site\)\/g,"https:\/\/friendlysalary\.com"\)/g;
  const newReplacement1 = '`https://collectionmanager.friendlysalary.site${e.filePath.startsWith("/")?"":"/"}${e.filePath}`:`https://collectionmanager.friendlysalary.site/customer_documents/${e.fileName}`)).replace(/https?:\\/\\/(crd\\.friendlysalary\\.com|friendlysalary\\.com|friendlysalary\\.site)/g,"https://collectionmanager.friendlysalary.site")';
  if (regexOld1.test(content)) {
    content = content.replace(regexOld1, newReplacement1);
    console.log('index-tl.js: doc URL #1 updated to collectionmanager.friendlysalary.site');
  }

  const regexOld2 = /`https:\/\/friendlysalary\.com\$\{ae\.filePath\.startsWith\("\/"\)\?"":"\/"\}\$\{ae\.filePath\}`:`https:\/\/collectionmanager\.friendlysalary\.site\/customer_documents\/\$\{ae\.fileName\}`\)\)\.replace\(\/https\?:\\\/\\\/\(crd\\\.friendlysalary\\\.com\|collectionmanager\\\.friendlysalary\\\.site\|friendlysalary\\\.site\)\/g,"https:\/\/friendlysalary\.com"\)/g;
  const newReplacement2 = '`https://collectionmanager.friendlysalary.site${ae.filePath.startsWith("/")?"":"/"}${ae.filePath}`:`https://collectionmanager.friendlysalary.site/customer_documents/${ae.fileName}`)).replace(/https?:\\/\\/(crd\\.friendlysalary\\.com|friendlysalary\\.com|friendlysalary\\.site)/g,"https://collectionmanager.friendlysalary.site")';
  if (regexOld2.test(content)) {
    content = content.replace(regexOld2, newReplacement2);
    console.log('index-tl.js: doc URL #2 updated to collectionmanager.friendlysalary.site');
  }

  fs.writeFileSync(p, content, 'utf8');
}

// 2. Patch CLN_MNGR/assets/index-BAf1C1tZ.js
function patchMngr() {
  const p = path.join(__dirname, '../../CLN_MNGR/assets/index-BAf1C1tZ.js');
  let content = fs.readFileSync(p, 'utf8');

  const regexOld1 = /`https:\/\/friendlysalary\.com\$\{e\.filePath\.startsWith\("\/"\)\?"":"\/"\}\$\{e\.filePath\}`:`https:\/\/collectionmanager\.friendlysalary\.site\/customer_documents\/\$\{e\.fileName\}`\)\)\.replace\(\/https\?:\\\/\\\/\(crd\\\.friendlysalary\\\.com\|collectionmanager\\\.friendlysalary\\\.site\|friendlysalary\\\.site\)\/g,"https:\/\/friendlysalary\.com"\)/g;
  const newReplacement1 = '`https://collectionmanager.friendlysalary.site${e.filePath.startsWith("/")?"":"/"}${e.filePath}`:`https://collectionmanager.friendlysalary.site/customer_documents/${e.fileName}`)).replace(/https?:\\/\\/(crd\\.friendlysalary\\.com|friendlysalary\\.com|friendlysalary\\.site)/g,"https://collectionmanager.friendlysalary.site")';
  if (regexOld1.test(content)) {
    content = content.replace(regexOld1, newReplacement1);
    console.log('index-BAf1C1tZ.js: doc URL #1 updated to collectionmanager.friendlysalary.site');
  }

  const regexOld2 = /`https:\/\/friendlysalary\.com\$\{ae\.filePath\.startsWith\("\/"\)\?"":"\/"\}\$\{ae\.filePath\}`:`https:\/\/collectionmanager\.friendlysalary\.site\/customer_documents\/\$\{ae\.fileName\}`\)\)\.replace\(\/https\?:\\\/\\\/\(crd\\\.friendlysalary\\\.com\|collectionmanager\\\.friendlysalary\\\.site\|friendlysalary\\\.site\)\/g,"https:\/\/friendlysalary\.com"\)/g;
  const newReplacement2 = '`https://collectionmanager.friendlysalary.site${ae.filePath.startsWith("/")?"":"/"}${ae.filePath}`:`https://collectionmanager.friendlysalary.site/customer_documents/${ae.fileName}`)).replace(/https?:\\/\\/(crd\\.friendlysalary\\.com|friendlysalary\\.com|friendlysalary\\.site)/g,"https://collectionmanager.friendlysalary.site")';
  if (regexOld2.test(content)) {
    content = content.replace(regexOld2, newReplacement2);
    console.log('index-BAf1C1tZ.js: doc URL #2 updated to collectionmanager.friendlysalary.site');
  }

  fs.writeFileSync(p, content, 'utf8');
}

// 3. Patch CLN_TM/assets/index-D3gc6akj.js
function patchTm() {
  const p = path.join(__dirname, '../../CLN_TM/assets/index-D3gc6akj.js');
  let content = fs.readFileSync(p, 'utf8');

  const regexOld1 = /`https:\/\/friendlysalary\.com\$\{e\.filePath\.startsWith\("\/"\)\?"":"\/"\}\$\{e\.filePath\}`:`https:\/\/collectionmanager\.friendlysalary\.site\/customer_documents\/\$\{e\.fileName\}`\)\)\.replace\(\/https\?:\\\/\\\/\(crd\\\.friendlysalary\\\.com\|collectionmanager\\\.friendlysalary\\\.site\|friendlysalary\\\.site\)\/g,"https:\/\/friendlysalary\.com"\)/g;
  const newReplacement1 = '`https://collectionmanager.friendlysalary.site${e.filePath.startsWith("/")?"":"/"}${e.filePath}`:`https://collectionmanager.friendlysalary.site/customer_documents/${e.fileName}`)).replace(/https?:\\/\\/(crd\\.friendlysalary\\.com|friendlysalary\\.com|friendlysalary\\.site)/g,"https://collectionmanager.friendlysalary.site")';
  if (regexOld1.test(content)) {
    content = content.replace(regexOld1, newReplacement1);
    console.log('index-D3gc6akj.js: doc URL #1 updated to collectionmanager.friendlysalary.site');
  }

  const regexOld2 = /`https:\/\/friendlysalary\.com\$\{ee\.filePath\.startsWith\("\/"\)\?"":"\/"\}\$\{ee\.filePath\}`:`https:\/\/collectionmanager\.friendlysalary\.site\/customer_documents\/\$\{ee\.fileName\}`\)\)\.replace\(\/https\?:\\\/\\\/\(crd\\\.friendlysalary\\\.com\|collectionmanager\\\.friendlysalary\\\.site\|friendlysalary\\\.site\)\/g,"https:\/\/friendlysalary\.com"\)/g;
  const newReplacement2 = '`https://collectionmanager.friendlysalary.site${ee.filePath.startsWith("/")?"":"/"}${ee.filePath}`:`https://collectionmanager.friendlysalary.site/customer_documents/${ee.fileName}`)).replace(/https?:\\/\\/(crd\\.friendlysalary\\.com|friendlysalary\\.com|friendlysalary\\.site)/g,"https://collectionmanager.friendlysalary.site")';
  if (regexOld2.test(content)) {
    content = content.replace(regexOld2, newReplacement2);
    console.log('index-D3gc6akj.js: doc URL #2 updated to collectionmanager.friendlysalary.site');
  }

  fs.writeFileSync(p, content, 'utf8');
}

patchTl();
patchMngr();
patchTm();
console.log('All panel document preview URLs successfully updated to collectionmanager.friendlysalary.site!');
