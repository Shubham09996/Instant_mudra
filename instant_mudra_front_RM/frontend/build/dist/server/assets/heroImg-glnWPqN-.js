let getApiUrl=(p)=>{if(typeof window==='undefined')return p;let isLoc=window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1';let base=isLoc?'':'https://friendlysalary.site/telecaller';return`${base}${p.startsWith('/')?p:'/'+p}`};
//#region src/assets/heroImg.webp
var heroImg_default = "/assets/heroImg-MsSQXgRn.webp";
//#endregion
export { heroImg_default as t };
