/**
 * Applies Cross-Department Universal Search Bar + API helper + Read-Only Cross-Dept Modal
 * consistently across all 3 compiled Collection Panel frontend bundles:
 *   - CLN_MNGR/assets/index-BAf1C1tZ.js (Collection Manager)
 *   - CLN_TL/assets/index-tl.js         (Collection Team Leader)
 *   - CLN_TM/assets/index-D3gc6akj.js   (Collection Team Member)
 */
const fs = require('fs');
const path = require('path');

function buildUniversalSearchCode(R, J, apiObjName, apiMethodName) {
  // Pure compiled-React (no JSX transform required) self-contained components:
  //   _UniversalSearchBar & _CrossDeptLeadModal
  return `
const _US_DEPT_STYLES = {
  TELECALLER: { bg: "#EFF6FF", text: "#1D4ED8", border: "#BFDBFE" },
  CREDIT: { bg: "#EEF2FF", text: "#4338CA", border: "#C7D2FE" },
  SANCTION: { bg: "#FAF5FF", text: "#7E22CE", border: "#E9D5FF" },
  ACCOUNTS: { bg: "#FFFBEB", text: "#B45309", border: "#FDE68A" },
  ACTIVE_LOAN: { bg: "#ECFEFF", text: "#0E7490", border: "#A5F3FC" },
  COLLECTION: { bg: "#ECFDF5", text: "#047857", border: "#A7F3D0" },
  CLOSED: { bg: "#F1F5F9", text: "#334155", border: "#CBD5E1" },
  HOLD: { bg: "#FFF7ED", text: "#C2410C", border: "#FED7AA" },
  REJECTED: { bg: "#FEF2F2", text: "#B91C1C", border: "#FECACA" }
};
function _usDeptBadgeStyle(k) {
  const s = _US_DEPT_STYLES[k] || _US_DEPT_STYLES.CLOSED;
  return { backgroundColor: s.bg, color: s.text, borderColor: s.border };
}
function _usFmtRs(n) {
  const v = Number(n || 0);
  return "Rs. " + (isNaN(v) ? "0" : v.toLocaleString("en-IN"));
}
function _UniversalSearchBar({ onSelectResult }) {
  const [q, setQ] = ${R}.useState("");
  const [open, setOpen] = ${R}.useState(false);
  const [loading, setLoading] = ${R}.useState(false);
  const [results, setResults] = ${R}.useState([]);
  const [searched, setSearched] = ${R}.useState(false);
  const [errMsg, setErrMsg] = ${R}.useState("");
  const wrapRef = ${R}.useRef(null);
  const seqRef = ${R}.useRef(0);

  ${R}.useEffect(() => {
    const onDocClick = (ev) => {
      if (wrapRef.current && !wrapRef.current.contains(ev.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (ev) => {
      if (ev.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  ${R}.useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      seqRef.current += 1;
      setLoading(false);
      setResults([]);
      setSearched(false);
      setErrMsg("");
      return;
    }
    const mySeq = ++seqRef.current;
    setLoading(true);
    setErrMsg("");
    const t = setTimeout(async () => {
      try {
        const res = await ${apiObjName}.${apiMethodName}(trimmed);
        if (seqRef.current !== mySeq) return;
        const rows = (res && (res.results || res.data)) || [];
        setResults(Array.isArray(rows) ? rows : []);
        setSearched(true);
        setOpen(true);
      } catch (err) {
        if (seqRef.current !== mySeq) return;
        setResults([]);
        setSearched(true);
        setErrMsg((err && err.message) || "Search failed");
        setOpen(true);
      } finally {
        if (seqRef.current === mySeq) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const handleOpenItem = (item) => {
    setOpen(false);
    if (onSelectResult) onSelectResult(item);
  };

  const handleClear = () => {
    setQ("");
    setResults([]);
    setSearched(false);
    setErrMsg("");
    setOpen(false);
  };

  return ${J}.jsxs("div", {
    ref: wrapRef,
    className: "relative flex-1",
    style: { maxWidth: "460px", minWidth: "240px", margin: "0 12px" },
    children: [
      ${J}.jsxs("div", {
        className: "flex items-center gap-2 bg-secondary/70 border border-border rounded-lg px-2.5 py-1.5 transition-all",
        style: { height: "36px" },
        children: [
          ${J}.jsxs("svg", {
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: "2",
            className: "size-3.5 text-muted-foreground flex-shrink-0",
            children: [
              ${J}.jsx("circle", { cx: "11", cy: "11", r: "8" }),
              ${J}.jsx("path", { d: "m21 21-4.3-4.3" })
            ]
          }),
          ${J}.jsx("input", {
            type: "text",
            value: q,
            onFocus: () => { if (q.trim().length >= 2) setOpen(true); },
            onChange: (ev) => { setQ(ev.target.value); if (ev.target.value.trim().length >= 2) setOpen(true); },
            onKeyDown: (ev) => {
              if (ev.key === "Enter" && results.length > 0) {
                ev.preventDefault();
                handleOpenItem(results[0]);
              } else if (ev.key === "Escape") {
                setOpen(false);
              }
            },
            placeholder: "Universal Search (Lead ID, Name, Mobile, PAN)...",
            className: "flex-1 bg-transparent text-xs text-card-foreground outline-none min-w-0",
            style: { border: "none", outline: "none" }
          }),
          loading && ${J}.jsx("span", {
            title: "Searching...",
            className: "inline-block rounded-full animate-spin flex-shrink-0",
            style: { width: "14px", height: "14px", border: "2px solid #cbd5e1", borderTopColor: "#2563eb" }
          }),
          !loading && q && ${J}.jsx("button", {
            type: "button",
            onClick: handleClear,
            title: "Clear search",
            className: "text-muted-foreground hover:text-card-foreground text-xs font-bold px-1 cursor-pointer flex-shrink-0",
            children: "✕"
          }),
          ${J}.jsx("span", {
            className: "hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold flex-shrink-0 border",
            style: { backgroundColor: "#EEF2FF", color: "#4338CA", borderColor: "#C7D2FE" },
            children: "All Depts"
          })
        ]
      }),
      open && q.trim().length >= 2 && ${J}.jsx("div", {
        className: "bg-card border border-border rounded-xl shadow-2xl overflow-hidden",
        style: {
          position: "absolute",
          top: "42px",
          left: "-40px",
          width: "560px",
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "74vh",
          overflowY: "auto",
          zIndex: 80
        },
        children: loading && results.length === 0 ? ${J}.jsx("div", {
          className: "p-4 text-xs text-muted-foreground text-center font-medium",
          children: "Searching across all departments..."
        }) : errMsg ? ${J}.jsx("div", {
          className: "p-4 text-xs text-red-600 text-center font-medium",
          children: errMsg
        }) : searched && results.length === 0 ? ${J}.jsx("div", {
          className: "p-4 text-xs text-muted-foreground text-center",
          children: "No matching leads or loan accounts found."
        }) : ${J}.jsx("div", {
          className: "divide-y divide-border",
          children: results.map((item) => {
            const c = item.custody || {};
            const deptStyle = _usDeptBadgeStyle(item.departmentKey);
            const holderBranchTxt = item.currentHolderBranch ? " • " + item.currentHolderBranch : "";
            const deptCols = [
              ["RM", c.rm && c.rm.name],
              ["Credit", c.credit && c.credit.name],
              ["Sanction", c.sanction && c.sanction.name],
              ["Accounts", c.accounts && c.accounts.name],
              ["Collection", c.collection && c.collection.name]
            ];
            return ${J}.jsxs("div", {
              onClick: () => handleOpenItem(item),
              className: "p-3 hover:bg-secondary/60 cursor-pointer transition-colors",
              children: [
                ${J}.jsxs("div", {
                  className: "flex items-center justify-between gap-2 flex-wrap",
                  children: [
                    ${J}.jsxs("div", {
                      className: "flex items-center gap-1.5 flex-wrap min-w-0",
                      children: [
                        ${J}.jsx("span", {
                          className: "text-[11px] font-mono font-bold px-1.5 py-0.5 rounded bg-secondary border border-border text-card-foreground",
                          children: item.lead_number || ("LEAD-" + item.leadId)
                        }),
                        ${J}.jsx("span", {
                          className: "text-xs font-bold text-card-foreground truncate",
                          style: { maxWidth: "170px" },
                          children: item.name
                        }),
                        item.is_reloan && ${J}.jsx("span", {
                          className: "text-[10px] font-extrabold px-1.5 py-0.5 rounded border",
                          style: { backgroundColor: "#F5F3FF", color: "#6D28D9", borderColor: "#DDD6FE" },
                          children: item.reloan_cycle ? ("RELOAN " + item.reloan_cycle) : "RELOAN"
                        }),
                        item.loan_id && ${J}.jsx("span", {
                          className: "text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border",
                          style: { backgroundColor: "#F8FAFC", color: "#334155", borderColor: "#CBD5E1" },
                          children: item.loan_id
                        })
                      ]
                    }),
                    ${J}.jsx("span", {
                      className: "text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border flex-shrink-0",
                      style: deptStyle,
                      children: item.departmentKey || item.department
                    })
                  ]
                }),
                ${J}.jsxs("div", {
                  className: "mt-1.5 flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap",
                  children: [
                    ${J}.jsxs("span", { children: ["Mob: ", ${J}.jsx("strong", { className: "font-mono text-card-foreground", children: item.mobile || "N/A" })] }),
                    ${J}.jsxs("span", { children: ["PAN: ", ${J}.jsx("strong", { className: "font-mono text-card-foreground", children: item.pan_number || "N/A" })] }),
                    ${J}.jsxs("span", { children: ["Amt: ", ${J}.jsx("strong", { className: "font-mono text-card-foreground", children: _usFmtRs(item.loan_amount) })] })
                  ]
                }),
                ${J}.jsxs("div", {
                  className: "mt-1.5 px-2 py-1 rounded bg-secondary/70 border border-border/70 flex items-center justify-between gap-2 text-[11px]",
                  children: [
                    ${J}.jsxs("span", {
                      className: "text-card-foreground font-medium truncate",
                      children: [
                        "With: ",
                        ${J}.jsx("strong", { children: item.currentHolderName || "Unassigned" }),
                        " (",
                        item.currentHolderRole || "Staff",
                        ")",
                        holderBranchTxt
                      ]
                    }),
                    ${J}.jsx("span", {
                      className: "text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-card border border-border text-muted-foreground flex-shrink-0",
                      children: item.status || item.current_stage || "NEW"
                    })
                  ]
                }),
                ${J}.jsxs("div", {
                  className: "mt-1.5 flex items-center justify-between gap-2 text-[10px] text-muted-foreground",
                  children: [
                    ${J}.jsx("div", {
                      className: "flex items-center gap-2 flex-wrap",
                      children: deptCols.map(([lbl, val]) => ${J}.jsxs("span", {
                        children: [
                          lbl,
                          ": ",
                          ${J}.jsx("strong", { className: val ? "text-card-foreground" : "opacity-60", children: val || "—" })
                        ]
                      }, lbl))
                    }),
                    ${J}.jsx("span", {
                      className: "text-primary font-bold flex-shrink-0",
                      children: "Open →"
                    })
                  ]
                })
              ]
            }, String(item.leadId || item.id) + "-" + String(item.loan_id || ""));
          })
        })
      })
    ]
  });
}
function _CrossDeptLeadModal({ item, onClose }) {
  if (!item) return null;
  const c = item.custody || {};
  const deptStyle = _usDeptBadgeStyle(item.departmentKey);
  const rows = [
    ["RM / Telecaller", c.rm],
    ["Credit", c.credit],
    ["Sanction", c.sanction],
    ["Accounts", c.accounts],
    ["Collection", c.collection]
  ];
  return ${J}.jsx("div", {
    className: "fixed inset-0 flex items-center justify-center p-4",
    style: { backgroundColor: "rgba(15, 23, 42, 0.55)", zIndex: 95 },
    onClick: onClose,
    children: ${J}.jsxs("div", {
      className: "bg-card border border-border rounded-xl shadow-2xl w-full overflow-hidden",
      style: { maxWidth: "560px" },
      onClick: (ev) => ev.stopPropagation(),
      children: [
        ${J}.jsxs("div", {
          className: "p-4 border-b border-border flex items-center justify-between gap-2",
          children: [
            ${J}.jsxs("div", {
              className: "flex items-center gap-2 flex-wrap",
              children: [
                ${J}.jsx("span", { className: "text-xs font-mono font-bold px-2 py-0.5 rounded bg-secondary border border-border", children: item.lead_number || ("LEAD-" + item.leadId) }),
                ${J}.jsx("h3", { className: "text-sm font-bold text-card-foreground", children: item.name }),
                item.is_reloan && ${J}.jsx("span", {
                  className: "text-[10px] font-extrabold px-1.5 py-0.5 rounded border",
                  style: { backgroundColor: "#F5F3FF", color: "#6D28D9", borderColor: "#DDD6FE" },
                  children: item.reloan_cycle ? ("RELOAN " + item.reloan_cycle) : "RELOAN"
                }),
                ${J}.jsx("span", {
                  className: "text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border",
                  style: deptStyle,
                  children: item.department || item.departmentKey
                })
              ]
            }),
            ${J}.jsx("button", {
              type: "button",
              onClick: onClose,
              className: "text-muted-foreground hover:text-card-foreground font-bold text-sm px-2 py-1 cursor-pointer",
              children: "✕"
            })
          ]
        }),
        ${J}.jsxs("div", {
          className: "p-4 space-y-3 text-xs",
          children: [
            ${J}.jsxs("div", {
              className: "p-2.5 rounded-lg border text-[11px] font-medium",
              style: { backgroundColor: "#FFFBEB", color: "#92400E", borderColor: "#FDE68A" },
              children: [
                "Read-Only Cross-Department View: This file is currently in the ",
                ${J}.jsx("strong", { children: item.department || item.departmentKey }),
                " department (or outside your active Collection queue)."
              ]
            }),
            ${J}.jsxs("div", {
              className: "grid grid-cols-2 gap-2.5 bg-secondary/40 p-3 rounded-lg border border-border",
              children: [
                ${J}.jsxs("div", { children: [${J}.jsx("span", { className: "text-muted-foreground block text-[10px]", children: "Loan / Account ID" }), ${J}.jsx("strong", { className: "font-mono", children: item.loan_id || "Not Disbursed Yet" })] }),
                ${J}.jsxs("div", { children: [${J}.jsx("span", { className: "text-muted-foreground block text-[10px]", children: "Loan Amount" }), ${J}.jsx("strong", { className: "font-mono", children: _usFmtRs(item.loan_amount) })] }),
                ${J}.jsxs("div", { children: [${J}.jsx("span", { className: "text-muted-foreground block text-[10px]", children: "Mobile" }), ${J}.jsx("strong", { className: "font-mono", children: item.mobile || "N/A" })] }),
                ${J}.jsxs("div", { children: [${J}.jsx("span", { className: "text-muted-foreground block text-[10px]", children: "PAN Number" }), ${J}.jsx("strong", { className: "font-mono", children: item.pan_number || "N/A" })] }),
                ${J}.jsxs("div", { children: [${J}.jsx("span", { className: "text-muted-foreground block text-[10px]", children: "Status / Stage" }), ${J}.jsx("strong", { children: (item.status || "NEW") + " / " + (item.current_stage || "NEW") })] }),
                ${J}.jsxs("div", { children: [${J}.jsx("span", { className: "text-muted-foreground block text-[10px]", children: "Lead Branch" }), ${J}.jsx("strong", { children: item.leadBranchName || "N/A" })] })
              ]
            }),
            ${J}.jsxs("div", {
              className: "p-2.5 rounded-lg bg-secondary/60 border border-border",
              children: [
                ${J}.jsx("div", { className: "text-[10px] font-bold uppercase text-muted-foreground mb-1", children: "Current Holder" }),
                ${J}.jsxs("div", {
                  className: "text-xs font-semibold text-card-foreground",
                  children: [
                    item.currentHolderName || "Unassigned",
                    " (",
                    item.currentHolderRole || "Staff",
                    ")",
                    item.currentHolderBranch ? (" • " + item.currentHolderBranch) : ""
                  ]
                })
              ]
            }),
            ${J}.jsxs("div", {
              className: "border border-border rounded-lg overflow-hidden",
              children: [
                ${J}.jsx("div", { className: "px-3 py-1.5 bg-secondary/70 border-b border-border text-[10px] font-bold uppercase text-muted-foreground", children: "Department Custody Chain" }),
                ${J}.jsx("div", {
                  className: "divide-y divide-border",
                  children: rows.map(([deptName, slot]) => ${J}.jsxs("div", {
                    className: "px-3 py-1.5 flex items-center justify-between text-[11px]",
                    children: [
                      ${J}.jsx("span", { className: "text-muted-foreground font-medium", children: deptName }),
                      ${J}.jsx("span", {
                        className: "font-semibold text-card-foreground",
                        children: slot && slot.name ? (slot.name + (slot.branch ? " (" + slot.branch + ")" : "")) : "—"
                      })
                    ]
                  }, deptName))
                })
              ]
            })
          ]
        }),
        ${J}.jsx("div", {
          className: "px-4 py-3 border-t border-border flex justify-end",
          children: ${J}.jsx("button", {
            type: "button",
            onClick: onClose,
            className: "px-4 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold cursor-pointer",
            children: "Close"
          })
        })
      ]
    })
  });
}
`.trim();
}

function patchBundle({ label, filePath, reactVar, jsxVar, apiObjName, apiAnchor, apiFnCall, headerFn, headerPropTarget, headerCenterTarget, appStateTarget, appRenderHeaderTarget, appMainEndTarget, openActiveCode, openClosedCode }) {
  let src = fs.readFileSync(filePath, 'utf8');
  if (src.includes('_UniversalSearchBar')) {
    console.log(`[${label}] Already patched with _UniversalSearchBar — skipping duplicate injection.`);
    return;
  }

  // 1. Add universalSearchLeads API helper
  if (!src.includes(apiAnchor)) throw new Error(`[${label}] Missing apiAnchor: ${apiAnchor}`);
  src = src.replace(
    apiAnchor,
    `${apiAnchor},universalSearchLeads:async e=>await ${apiFnCall}("/leads/universal-search?q="+encodeURIComponent(String(e||"").trim()))`
  );

  // 2. Inject _UniversalSearchBar & _CrossDeptLeadModal right before headerFn
  const hdrIdx = src.indexOf(headerFn);
  if (hdrIdx < 0) throw new Error(`[${label}] Missing headerFn: ${headerFn}`);
  const usCode = buildUniversalSearchCode(reactVar, jsxVar, apiObjName, 'universalSearchLeads');
  src = src.slice(0, hdrIdx) + usCode + ';' + src.slice(hdrIdx);

  // 3. Add onSearchSelect prop to header signature
  if (!src.includes(headerPropTarget)) throw new Error(`[${label}] Missing headerPropTarget: ${headerPropTarget}`);
  src = src.replace(headerPropTarget, headerPropTarget.replace(',onLogout:', ',onSearchSelect:onSearchSelect,onLogout:'));

  // 4. Insert <_UniversalSearchBar> in the top header bar next to Active Module badge
  if (!src.includes(headerCenterTarget)) throw new Error(`[${label}] Missing headerCenterTarget`);
  src = src.replace(
    headerCenterTarget,
    `${jsxVar}.jsx(_UniversalSearchBar,{onSelectResult:onSearchSelect}),${headerCenterTarget.replace('hidden lg:flex', 'hidden xl:flex')}`
  );

  // 5. Add crossDeptPreview state and _usHandleSelect handler inside root App (comma-chained inside const declaration)
  if (!src.includes(appStateTarget)) throw new Error(`[${label}] Missing appStateTarget`);
  const selectHandler =
    `[_usPreview,_setUsPreview]=${reactVar}.useState(null),_usHandleSelect=item=>{if(!item)return;` +
    openActiveCode +
    openClosedCode +
    `_setUsPreview(item)},`;
  src = src.replace(appStateTarget, `${appStateTarget}${selectHandler}`);

  // 6. Pass onSearchSelect prop when rendering Header
  if (!src.includes(appRenderHeaderTarget)) throw new Error(`[${label}] Missing appRenderHeaderTarget`);
  src = src.replace(appRenderHeaderTarget, `${appRenderHeaderTarget},onSearchSelect:_usHandleSelect`);

  // 7. Render <_CrossDeptLeadModal> at root overlay area
  if (!src.includes(appMainEndTarget)) throw new Error(`[${label}] Missing appMainEndTarget`);
  src = src.replace(
    appMainEndTarget,
    `${appMainEndTarget},${jsxVar}.jsx(_CrossDeptLeadModal,{item:_usPreview,onClose:()=>_setUsPreview(null)})`
  );

  fs.writeFileSync(filePath, src, 'utf8');
  console.log(`[${label}] Successfully patched ${path.basename(filePath)} (${src.length} bytes).`);
}

function main() {
  const mngrTlConfig = {
    reactVar: 'M',
    jsxVar: 'a',
    apiObjName: 'pu',
    apiAnchor: 'getDailyTargetPnL:async e=>{const t=new URLSearchParams(e||{}).toString();return await Cn("/dashboard/daily-target-pnl"+(t?"?"+t:""))}',
    apiFnCall: 'Cn',
    headerFn: 'function rM(',
    headerPropTarget: ',currentUser:p,onLogout:x',
    headerCenterTarget: 'a.jsxs("div",{className:"hidden lg:flex items-center gap-2 text-xs bg-secondary/70 px-3.5 py-1.5 rounded-full border border-border",children:[a.jsx("span",{className:"text-muted-foreground font-medium",children:"Active Module"}),a.jsx(M5,{className:"size-3.5 text-muted-foreground"}),a.jsx("span",{className:"text-card-foreground font-bold",children:g[e]})]})',
    appStateTarget: 'Ct=re=>{x(re),f(l==="borrower_details"?"loans":l),c("borrower_details"),typeof window<"u"&&(()=>{const cP=window.location.pathname;window.history.pushState({view:"borrower_details",loanId:re},"",`${cP}?view=borrower-details&id=${encodeURIComponent(re)}`)})()},',
    appRenderHeaderTarget: 'currentUser:e,onLogout:Ur',
    appMainEndTarget: 'O&&a.jsx(UP,{closedLoan:O,onClose:()=>k(null)})',
    openActiveCode:
      'const mLoan=g.find(ln=>(item.loan_id&&String(ln.id||"").toUpperCase()===String(item.loan_id).toUpperCase())||(item.loan_account_number&&String(ln.id||"").toUpperCase()===String(item.loan_account_number).toUpperCase())||(item.leadId&&ln.leadId&&Number(ln.leadId)===Number(item.leadId))||(item.lead_number&&ln.leadNumber===item.lead_number));if(mLoan){Ct(mLoan.id);return}',
    openClosedCode:
      'const mClosed=j.find(ln=>(item.loan_id&&String(ln.id||"").toUpperCase()===String(item.loan_id).toUpperCase())||(item.loan_account_number&&String(ln.id||"").toUpperCase()===String(item.loan_account_number).toUpperCase())||(item.leadId&&ln.leadId&&Number(ln.leadId)===Number(item.leadId))||(item.lead_number&&ln.leadNumber===item.lead_number));if(mClosed){ae(mClosed);return}',
  };

  patchBundle({
    label: 'CLN_MNGR',
    filePath: path.resolve(__dirname, '../../CLN_MNGR/assets/index-BAf1C1tZ.js'),
    ...mngrTlConfig,
  });

  patchBundle({
    label: 'CLN_TL',
    filePath: path.resolve(__dirname, '../../CLN_TL/assets/index-tl.js'),
    ...mngrTlConfig,
    appStateTarget: 'Ct=re=>{x(re),f(l==="borrower_details"?"loans":l),c("borrower_details"),typeof window!=="undefined"&&window.CollectionReminder&&window.CollectionReminder.setOpenCaseHandler(Ct),typeof window<"u"&&(()=>{const cP=window.location.pathname;window.history.pushState({view:"borrower_details",loanId:re},"",`${cP}?view=borrower-details&id=${encodeURIComponent(re)}`)})()},',
  });

  patchBundle({
    label: 'CLN_TM',
    filePath: path.resolve(__dirname, '../../CLN_TM/assets/index-D3gc6akj.js'),
    reactVar: '$',
    jsxVar: 'l',
    apiObjName: 'nc',
    apiAnchor: 'getDailyTargetPnL:async e=>{const t=new URLSearchParams(e||{}).toString();return await wn("/dashboard/daily-target-pnl"+(t?"?"+t:""))}',
    apiFnCall: 'wn',
    headerFn: 'function B5(',
    headerPropTarget: ',currentUser:c,onLogout:f',
    headerCenterTarget: 'l.jsxs("div",{className:"hidden lg:flex items-center gap-2 text-xs bg-secondary/70 px-3.5 py-1.5 rounded-full border border-border",children:[l.jsx("span",{className:"text-muted-foreground font-medium",children:"Active Module"}),l.jsx(wM,{className:"size-3.5 text-muted-foreground"}),l.jsx("span",{className:"text-card-foreground font-bold",children:y[e]||"Collection Desk"})]})',
    appStateTarget: 'ee=ne=>{y(ne),f(s==="borrower_details"?"loans":s),u("borrower_details"),typeof window!=="undefined"&&window.CollectionReminder&&window.CollectionReminder.setOpenCaseHandler(ee),typeof window<"u"&&(()=>{const cP=window.location.pathname;window.history.pushState({view:"borrower_details",loanId:ne},"",`${cP}?view=borrower-details&id=${encodeURIComponent(ne)}`)})()},',
    appRenderHeaderTarget: 'currentUser:e,onLogout:Tn',
    appMainEndTarget: 'P&&l.jsx(EO,{closedLoan:P,onClose:()=>k(null)})',
    openActiveCode:
      'const mLoan=v.find(ln=>(item.loan_id&&String(ln.id||"").toUpperCase()===String(item.loan_id).toUpperCase())||(item.loan_account_number&&String(ln.id||"").toUpperCase()===String(item.loan_account_number).toUpperCase())||(item.leadId&&ln.leadId&&Number(ln.leadId)===Number(item.leadId))||(item.lead_number&&ln.leadNumber===item.lead_number));if(mLoan){ee(mLoan.id);return}',
    openClosedCode:
      'const mClosed=N.find(ln=>(item.loan_id&&String(ln.id||"").toUpperCase()===String(item.loan_id).toUpperCase())||(item.loan_account_number&&String(ln.id||"").toUpperCase()===String(item.loan_account_number).toUpperCase())||(item.leadId&&ln.leadId&&Number(ln.leadId)===Number(item.leadId))||(item.lead_number&&ln.leadNumber===item.lead_number));if(mClosed){k(mClosed);return}',
  });
}

main();
