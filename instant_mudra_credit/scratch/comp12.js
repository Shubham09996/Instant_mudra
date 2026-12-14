function _Component12() {
  let e = () => {
    if (typeof window > `u`) {
      return null;
    }
    let e = new URLSearchParams(window.location.search);
    let t = window.location.hash || ``;
    if (e.get(`fcu_auth_token`) || e.get(`sso_token`) || e.get(`fcu_auth_user`) || e.get(`sso_user`) || t.includes(`fcu_auth_token`)) {
      return null;
    }
    let n = window.location.pathname.match(/\/upload\/([a-zA-Z0-9_-]+)/);
    if (n && n[1]) {
      return n[1];
    }
    let r = t.match(/#\/upload\/([a-zA-Z0-9_-]+)/);
    if (r && r[1]) {
      return r[1];
    }
    let i = e.get(`uploadToken`) || e.get(`customer_upload_token`);
    if (i) {
      return i;
    }
    let a = e.get(`token`);
    if (a && !a.startsWith(`eyJ`) && a.split(`.`).length !== 3 && !localStorage.getItem(`fcu_auth_token`)) {
      return a;
    } else {
      return null;
    }
  };
  let [t, n] = (0, b.useState)(() => e());
  (0, b.useEffect)(() => {
    let t = () => {
      n(e());
    };
    window.addEventListener(`hashchange`, t);
    window.addEventListener(`popstate`, t);
    return () => {
      window.removeEventListener(`hashchange`, t);
      window.removeEventListener(`popstate`, t);
    };
  }, []);
  if (t) {
    return <_Component token={t} />;
  }
  let [r, i] = (0, b.useState)(`dashboard`);
  let {
    isInstallable: a,
    isInstalled: o,
    promptInstall: s,
    updateAvailable: c,
    applyUpdate: l
  } = x();
  let [u, d] = (0, b.useState)(new Date());
  let [f, p] = (0, b.useState)(`This Month`);
  let [m, h] = (0, b.useState)(``);
  let [g, _] = (0, b.useState)(null);
  let [y, S] = (0, b.useState)(null);
  let [C, T] = (0, b.useState)(false);
  let [E, D] = (0, b.useState)(`ALL`);
  let [k, M] = (0, b.useState)(null);
  let [N, ee] = (0, b.useState)(`application`);
  let [te, P] = (0, b.useState)(``);
  let [F, ne] = (0, b.useState)(false);
  let [re, ie] = (0, b.useState)(null);
  let [I, L] = (0, b.useState)(null);
  let [R, ae] = (0, b.useState)(null);
  let [oe, se] = (0, b.useState)([]);
  let [ce, le] = (0, b.useState)([]);
  let [ue, de] = (0, b.useState)(false);
  let [fe, z] = (0, b.useState)(false);
  let [pe, me] = (0, b.useState)(false);
  let he = b.useMemo(() => {
    let e = null;
    let t = null;
    if (typeof window < `u`) {
      try {
        let n = new URLSearchParams(window.location.search);
        let r = window.location.hash || ``;
        let i = new URLSearchParams(r.includes(`?`) ? r.split(`?`)[1] : ``);
        let a = n.get(`fcu_auth_token`) || n.get(`token`) || n.get(`sso_token`) || i.get(`fcu_auth_token`) || i.get(`token`);
        let o = n.get(`fcu_auth_user`) || n.get(`user`) || n.get(`sso_user`) || i.get(`fcu_auth_user`) || i.get(`user`);
        if (a) {
          e = a;
          localStorage.setItem(`fcu_auth_token`, a);
          sessionStorage.setItem(`fcu_auth_token`, a);
          localStorage.setItem(`fcu_last_active`, String(Date.now()));
          if (o) {
            try {
              let e = JSON.parse(decodeURIComponent(o));
              t = e;
              localStorage.setItem(`fcu_auth_user`, JSON.stringify(e));
              sessionStorage.setItem(`fcu_auth_user`, JSON.stringify(e));
            } catch {}
          }
          try {
            let e = r.includes(`?`) ? r.split(`?`)[0] : r;
            let t = window.location.pathname + e;
            window.history.replaceState({}, document.title, t);
          } catch {}
        }
      } catch {}
      e ||= localStorage.getItem(`fcu_auth_token`) || sessionStorage.getItem(`fcu_auth_token`) || null;
      if (!t) {
        try {
          let e = localStorage.getItem(`fcu_auth_user`) || sessionStorage.getItem(`fcu_auth_user`);
          if (e) {
            let n = JSON.parse(e);
            if (n && (n.id || n.email)) {
              t = n;
            }
          }
        } catch {}
      }
      if (e && !t) {
        try {
          if (e.includes(`.`)) {
            let n = e.split(`.`);
            if (n.length >= 2) {
              let e = JSON.parse(atob(n[1].replace(/-/g, `+`).replace(/_/g, `/`)));
              if (e && (e.id || e.email)) {
                t = {
                  id: String(e.id),
                  email: e.email || ``,
                  name: e.name || `Credit Officer`,
                  role: e.role || `CREDIT`
                };
                localStorage.setItem(`fcu_auth_user`, JSON.stringify(t));
              }
            }
          } else {
            t = {
              id: `9`,
              name: `Credit Officer`,
              email: `piyush@friendlysalary.com`,
              role: `CREDIT`
            };
            localStorage.setItem(`fcu_auth_user`, JSON.stringify(t));
          }
        } catch {}
      }
    }
    return {
      token: e,
      user: t
    };
  }, []);
  let [ge, _e] = (0, b.useState)(he.token);
  let [ve, ye] = (0, b.useState)(he.user);
  let [be, xe] = (0, b.useState)(() => !!he.token);
  let Se = 600000;
  let Ce = b.useRef(Date.now());
  let we = b.useRef(null);
  let [Te, Ee] = (0, b.useState)(null);
  let [De, Oe] = (0, b.useState)(false);
  let [B, ke] = (0, b.useState)(`For financial data protection & statutory compliance, your session was automatically closed after 10 minutes of inactivity.`);
  let [Ae, je] = (0, b.useState)([]);
  let [Me, Ne] = (0, b.useState)(false);
  let [V, Pe] = (0, b.useState)(`ALL`);
  let Fe = (e, t) => {
    ye(e);
    _e(t);
    xe(true);
    Ce.current = Date.now();
    localStorage.setItem(`fcu_auth_user`, JSON.stringify(e));
    localStorage.setItem(`fcu_auth_token`, t);
    localStorage.setItem(`fcu_last_active`, String(Date.now()));
  };
  let Ie = (0, b.useCallback)((e = false, t) => {
    let n = typeof e == `boolean` && e;
    if (ve) {
      O.recordLogout({
        userId: ve.id,
        userName: ve.name,
        userEmail: ve.email,
        userRole: ve.role,
        reason: n ? `INACTIVITY_AUTO_LOGOUT` : `MANUAL_LOGOUT`
      });
    }
    localStorage.removeItem(`fcu_auth_user`);
    localStorage.removeItem(`fcu_auth_token`);
    localStorage.removeItem(`fcu_last_active`);
    sessionStorage.removeItem(`fcu_auth_user`);
    sessionStorage.removeItem(`fcu_auth_token`);
    try {
      document.cookie = `token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;`;
      document.cookie = `friendlysalary_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;`;
      document.cookie = `friendlysalary_token=; path=/; domain=.friendlysalary.site; expires=Thu, 01 Jan 1970 00:00:00 UTC;`;
      document.cookie = `friendlysalary_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;`;
    } catch {}
    ye(null);
    _e(null);
    Ee(null);
    de(false);
    z(false);
    xe(false);
    if (n) {
      ke(t || `For financial data protection & statutory compliance, your session was automatically closed after 10 minutes of inactivity.`);
      Oe(true);
    } else {
      Re(`Logged out of Credit Panel.`);
      Oe(false);
    }
    window.location.href = window.location.pathname.replace(/\/false$/, "") || "/CRDPANEL/";
  }, [ve]);
  (0, b.useEffect)(() => {
    let e = e => {
      let t = e?.detail?.message || `Invalid or expired token`;
      console.warn(`Session expired or token rejected by server:`, t);
      localStorage.removeItem(`fcu_auth_user`);
      localStorage.removeItem(`fcu_auth_token`);
      localStorage.removeItem(`fcu_last_active`);
      ye(null);
      _e(null);
      de(false);
      z(false);
      xe(false);
      Ee(null);
      ke(t.includes(`Invalid or expired`) || t.includes(`Forbidden`) || t.includes(`Unauthorized`) ? `Your access token has expired or is invalid. Please sign in again to access the Credit Operations Team.` : t);
      Oe(true);
    };
    window.addEventListener(`fcu:auth-expired`, e);
    return () => window.removeEventListener(`fcu:auth-expired`, e);
  }, []);
  (0, b.useEffect)(() => {
    if (!ge || !ve) {
      return;
    }
    Ce.current = Date.now();
    localStorage.setItem(`fcu_last_active`, String(Date.now()));
    let e = () => {
      Ce.current = Date.now();
      localStorage.setItem(`fcu_last_active`, String(Date.now()));
      Ee(e => e === null ? e : null);
    };
    let t = 0;
    let n = () => {
      let n = Date.now();
      if (n - t > 4000) {
        t = n;
        e();
      }
    };
    window.addEventListener(`mousemove`, n, {
      passive: true
    });
    window.addEventListener(`scroll`, n, {
      passive: true
    });
    window.addEventListener(`keydown`, e);
    window.addEventListener(`mousedown`, e);
    window.addEventListener(`touchstart`, e, {
      passive: true
    });
    let r = setInterval(() => {
      let e = Date.now();
      let t = Number(localStorage.getItem(`fcu_last_active`)) || Ce.current;
      let n = e - Math.max(Ce.current, t);
      if (n >= Se) {
        console.warn(`Session auto-logout triggered after 10 minutes of inactivity.`);
        Ie(true);
      } else if (n >= 540000) {
        let e = Math.max(1, Math.ceil((Se - n) / 1000));
        Ee(e);
      } else {
        Ee(null);
      }
    }, 1500);
    return () => {
      window.removeEventListener(`mousemove`, n);
      window.removeEventListener(`scroll`, n);
      window.removeEventListener(`keydown`, e);
      window.removeEventListener(`mousedown`, e);
      window.removeEventListener(`touchstart`, e);
      clearInterval(r);
    };
  }, [ge, ve, Ie]);
  (0, b.useEffect)(() => {
    let e = [];
    let t = null;
    let n = () => {
      if (e.length === 0) {
        return;
      }
      let t = [...e];
      e.length = 0;
      O.recordBatchClicks(t, {
        userId: ve?.id,
        userName: ve?.name,
        userEmail: ve?.email,
        userRole: ve?.role
      });
    };
    let i = i => {
      Ce.current = Date.now();
      localStorage.setItem(`fcu_last_active`, String(Date.now()));
      Ee(null);
      let a = i.target;
      if (!a) {
        return;
      }
      let o = a.closest(`button, a, input, select, textarea, [role="button"], tr, [data-clickable="true"]`) || a;
      let s = (o.tagName || a.tagName || `DIV`).toUpperCase();
      let c = (o.getAttribute(`aria-label`) || o.getAttribute(`title`) || o.placeholder || o.innerText || ``).trim().replace(/\s+/g, ` `);
      if (!c && o !== a) {
        c = (a.innerText || ``).trim().replace(/\s+/g, ` `);
      }
      c ||= o.id || a.id || o.className?.toString()?.slice(0, 40) || s;
      let l = {
        userId: ve?.id || null,
        userName: ve?.name || (ve ? `Credit Officer` : `Guest / Pre-login`),
        userEmail: ve?.email || null,
        userRole: ve?.role || null,
        eventType: `CLICK`,
        targetTag: s,
        targetText: String(c).slice(0, 150),
        targetId: o.id || a.id || null,
        targetClass: o.className && typeof o.className == `string` ? o.className.slice(0, 100) : null,
        pageUrl: window.location.pathname || `/`,
        section: r || `auth`,
        details: {
          x: i.clientX,
          y: i.clientY,
          subtab: N,
          leadId: k?.id || null
        },
        timestamp: new Date().toISOString()
      };
      e.push(l);
      if (e.length >= 15) {
        if (t) {
          clearTimeout(t);
        }
        t = setTimeout(n, 300);
      } else {
        t ||= setTimeout(n, 2500);
      }
    };
    window.addEventListener(`click`, i, true);
    let a = () => n();
    window.addEventListener(`beforeunload`, a);
    return () => {
      window.removeEventListener(`click`, i, true);
      window.removeEventListener(`beforeunload`, a);
      if (t) {
        clearTimeout(t);
      }
      n();
    };
  }, [ve, r, N, k?.id]);
  let Le = (0, b.useCallback)(async () => {
    try {
      Ne(true);
      let e = await O.getRecentClicks(60, V === `ALL` ? undefined : V);
      je(e);
    } catch (e) {
      console.error(`Error loading click logs:`, e);
    } finally {
      Ne(false);
    }
  }, [V]);
  (0, b.useEffect)(() => {
    if (r === `reports`) {
      Le();
      let e = setInterval(Le, 8000);
      return () => clearInterval(e);
    }
  }, [r, Le]);
  (0, b.useEffect)(() => {
    let e = setInterval(() => d(new Date()), 1000);
    return () => clearInterval(e);
  }, []);
  let Re = e => {
    S(e);
    setTimeout(() => S(null), 3500);
  };
  let ze = (0, b.useCallback)(async (e = true) => {
    if (ge) {
      try {
        de(true);
        if (e || r === `dashboard`) {
          let [e, t] = await Promise.all([O.getSummary(f), O.getCharts(f)]);
          L(e);
          ae(t);
        } else {
          let e = await O.getSummary(f);
          L(e);
        }
      } catch (e) {
        console.error(`Live Dashboard Metrics Error:`, e);
        if (e?.message?.includes(`Invalid or expired`) || e?.message?.includes(`Forbidden`) || e?.message?.includes(`Unauthorized`) || e?.message?.includes(`403`) || e?.message?.includes(`401`)) {
          window.dispatchEvent(new CustomEvent(`fcu:auth-expired`, {
            detail: {
              message: e?.message || `Invalid or expired token`
            }
          }));
        }
      } finally {
        de(false);
        xe(false);
      }
    }
  }, [ge, f, r]);
  let Be = (0, b.useCallback)(async () => {
    if (!ge) {
      return;
    }
    if (we.current) {
      we.current.abort(`Tab changed or refetched`);
    }
    let e = new AbortController();
    we.current = e;
    try {
      z(true);
      if ([`applications`, `approved`, `disbursed`, `rejected`, `credit`].includes(r)) {
        let t = await O.getLeads(r, m, E, e.signal);
        se(t);
      }
    } catch (t) {
      if (t?.name !== `AbortError` && !e.signal.aborted) {
        console.error(`Live Leads Query Error:`, t);
        if (t?.message?.includes(`Invalid or expired`) || t?.message?.includes(`Forbidden`) || t?.message?.includes(`Unauthorized`) || t?.message?.includes(`403`) || t?.message?.includes(`401`)) {
          window.dispatchEvent(new CustomEvent(`fcu:auth-expired`, {
            detail: {
              message: t?.message || `Invalid or expired token`
            }
          }));
        }
      }
    } finally {
      if (!e.signal.aborted) {
        z(false);
      }
    }
  }, [ge, r, m, E]);
  (0, b.useEffect)(() => {
    ze(true);
    let e = setInterval(() => {
      ze(r === `dashboard`);
    }, 30000);
    return () => clearInterval(e);
  }, [ze, r]);
  (0, b.useEffect)(() => {
    Be();
  }, [Be]);
  let Ve = (0, b.useMemo)(() => [{
    label: `Dashboard`,
    count: null,
    id: `dashboard`
  }, {
    label: `Applications`,
    count: I?.tabCounts?.applications ?? 0,
    id: `applications`
  }, {
    label: `Approved`,
    count: I?.tabCounts?.approved ?? 0,
    id: `approved`
  }, {
    label: `Disbursed`,
    count: I?.tabCounts?.disbursed ?? 0,
    id: `disbursed`
  }, {
    label: `Rejected/Closed`,
    count: I?.tabCounts?.rejected ?? 0,
    id: `rejected`
  }, {
    label: `Reports`,
    count: null,
    id: `reports`
  }], [I]);
  let He = (0, b.useMemo)(() => {
    let seen = new Set();
    let un = (oe || []).filter(i => {
      let k = String(i.dbId || i.id || i.leadId || "");
      if (!k) {
        return true;
      }
      if (seen.has(k)) {
        return false;
      }
      seen.add(k);
      return true;
    });
    return un.filter(e => {
      let t = (e.name || ``).toLowerCase().includes(m.toLowerCase()) || (e.id || ``).toLowerCase().includes(m.toLowerCase()) || (e.pan || ``).toLowerCase().includes(m.toLowerCase());
      let n = E === `ALL` || e.risk === E;
      return t && n;
    });
  }, [oe, m, E]);
  let Ue = async e => {
    try {
      me(true);
      M(e);
      ee(`application`);
      let t = e.dbId || e.leadId || e.id;
      if (t) {
        let e = await O.getLeadDetail(t);
        if (e?.lead) {
          M({
            ...e.lead,
            camDetails: e.camDetails || e.lead?.camDetails,
            creditInitialCam: e.camDetails?.creditInitialCam || e.creditInitialCam || e.lead?.creditInitialCam,
            panelNotes: e.panelNotes || e.lead?.panelNotes,
            references: e.references || e.lead?.references,
            telecallerDetails: e.telecallerDetails || e.lead?.telecallerDetails,
            faceMatch: e.faceMatch || e.lead?.faceMatch,
            creditReport: e.creditReport || e.lead?.creditReport,
            documents: e.documents || e.lead?.documents,
            logs: e.logs || e.lead?.logs,
            uanDetails: e.uanDetails || e.lead?.uanDetails,
            bankPennyVerifications: e.bankPennyVerifications || e.lead?.bankPennyVerifications,
            mobileBankDetails: e.mobileBankDetails || e.lead?.mobileBankDetails,
            mobileUpiDetails: e.mobileUpiDetails || e.lead?.mobileUpiDetails
          });
          return;
        }
      }
    } catch (e) {
      console.warn(`Falling back to local application state:`, e);
    } finally {
      me(false);
    }
    M(e);
    ee(`application`);
  };
  let We = async (e, t, n, u) => {
    try {
      let r = k;
      if (!r) {
        return;
      }
      let i = r.dbId || (r.id && r.id.startsWith(`APP-`) ? r.id.replace(`APP-`, ``) : r.id);
      let p = {
        action: e,
        remarks: t || te || ``,
        camData: n,
        dbId: r.dbId || r.id
      };
      if (u && typeof u === `object`) {
        Object.assign(p, u);
      } else if (u) {
        p.agentId = u;
      }
      await O.takeAction(i, p);
      let a = {
        FCU_APPROVE: `Approved & Sent to Sanction`,
        APPROVE: `Approved & Sent to Sanction`,
        FIELD_VERIFICATION: `Sent for Field Verification`,
        WAIVE_FIELD_VERIFICATION: `Field Verification Waived`,
        SENT_TO_CREDIT: `Sent to Credit Team`,
        SENT_TO_CREDIT_BY_FCU: `Approved & Sent to Sanction (SENT_TO_SANCTION)`,
        SENT_TO_FCU_BY_CREDIT: `Approved & Sent to Sanction`,
        REJECT: `Rejected by Credit`,
        FRAUD: `Reported as Fraud Blacklist`,
        REMARKS: `Officer Remark Saved`
      }[e.toUpperCase()] || e;
      Re(`Lead ${r.leadId || r.id}: ${a}`);
      try {
        let t = await O.getLeadDetail(i);
        if (t?.lead) {
          M({
            ...t.lead,
            camDetails: t.camDetails || t.lead?.camDetails,
            creditInitialCam: t.camDetails?.creditInitialCam || t.creditInitialCam || t.lead?.creditInitialCam
          });
        }
      } catch (e) {
        console.warn(`Could not refetch lead detail immediately:`, e);
      }
      await Promise.all([ze(), Be()]);
    } catch (e) {
      Re(`Action Error: ${e.message}`);
    }
  };
  let [Ge, Ke] = (0, b.useState)(false);
  let qe = async (e, t = false) => {
    try {
      let n = k;
      if (!n) {
        return;
      }
      Ke(true);
      let r = n.dbId || (n.id && n.id.startsWith(`APP-`) ? n.id.replace(`APP-`, ``) : n.id);
      let i = await O.updateCamDetails(r, {
        ...e,
        sendBackToCredit: t
      });
      Re(i.message || `CAM values successfully updated!`);
      let a = await O.getLeadDetail(r);
      if (a?.lead) {
        M({
          ...a.lead,
          camDetails: a.camDetails || a.lead?.camDetails,
          creditInitialCam: a.camDetails?.creditInitialCam || a.creditInitialCam || a.lead?.creditInitialCam
        });
      }
      await Promise.all([ze(), Be()]);
    } catch (e) {
      console.error(`CAM Update Error:`, e);
      Re(`CAM Error: ${e.message || `Failed to update CAM`}`);
    } finally {
      Ke(false);
    }
  };
  let [Je, Ye] = (0, b.useState)(false);
  if (!ve || !ge) {
    const Component3052 = `span`;
    const Component3053 = `span`;
    const Component3054 = `div`;
    return <A.Fragment>{y && <Component3054 className={`fixed bottom-6 right-6 z-50 bg-[#0F172A] text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-stone-700 animate-toast`}><Component3052 className={`w-2 h-2 rounded-full bg-[#10B981]`} /><Component3053 className={`text-[12px] font-bold`}>{y}</Component3053></Component3054>}<_Component2 onLoginSuccess={Fe} triggerToast={Re} /></A.Fragment>;
  } else if (be) {
    const Component3055 = `img`;
    const Component3056 = `div`;
    const Component3057 = `div`;
    const Component3058 = `div`;
    const Component3059 = `h2`;
    const Component3060 = `span`;
    const Component3061 = `div`;
    const Component3062 = `p`;
    const Component3063 = `span`;
    const Component3064 = `span`;
    const Component3065 = `div`;
    const Component3066 = `span`;
    const Component3067 = `span`;
    const Component3068 = `span`;
    const Component3069 = `div`;
    const Component3070 = `span`;
    const Component3071 = `span`;
    const Component3072 = `div`;
    const Component3073 = `div`;
    const Component3074 = `div`;
    const Component3075 = `div`;
    const Component3076 = `span`;
    const Component3077 = `div`;
    const Component3078 = `div`;
    return <Component3078 className={`min-h-screen bg-[#F0FDFA] flex flex-col items-center justify-center p-4 selection:bg-[#0D9488]/20 selection:text-[#0D9488]`}><Component3077 className={`bg-white rounded-3xl border border-[#CCFBF1] p-8 md:p-12 shadow-xl max-w-md w-full text-center animate-fade-in flex flex-col items-center`}><Component3058 className={`relative mb-6`}><Component3055 src={`./friendly-salary-icon.png`} alt={`Friendly Salary`} onError={e => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = `./icons/icon.svg`;
          }} className={`w-20 h-20 rounded-3xl shadow-lg shadow-teal-900/30 relative z-10 object-contain`} /><Component3056 className={`absolute inset-0 rounded-3xl bg-[#0D9488]/20 animate-ping -z-0`} /><Component3057 className={`absolute -inset-2.5 rounded-3xl border-2 border-dashed border-[#0F766E]/40 animate-spin -z-0`} style={{
            animationDuration: `7s`
          }} /></Component3058><Component3061 className={`flex items-center gap-2 mb-1`}><Component3059 className={`text-[22px] font-black text-[#042F2E] tracking-tight`}>{`Friendly Salary Credit`}</Component3059><Component3060 className={`text-[10px] font-black px-2 py-0.5 rounded-md bg-gradient-to-r from-[#0D9488] to-[#042F2E] text-white tracking-wider`}>{`PORTAL`}</Component3060></Component3061><Component3062 className={`text-[13px] font-bold text-[#585168] mb-6`}>{`Welcome back, `}{ve.name || `Credit Officer`}{`! Synchronizing workspace...`}</Component3062><Component3073 className={`w-full bg-[#F0FDFA] rounded-2xl p-4 border border-[#CCFBF1] space-y-3 text-left mb-6 text-[12px]`}><Component3065 className={`flex items-center gap-2.5 font-bold text-[#059669]`}><Component3063 className={`w-5 h-5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[10px] font-black`}>{`✓`}</Component3063><Component3064>{`Officer Session Authenticated`}</Component3064></Component3065><Component3069 className={`flex items-center gap-2.5 font-bold text-[#042F2E]`}><Component3067 className={`w-5 h-5 rounded-full bg-teal-50 border border-teal-200 flex items-center justify-center`}><Component3066 className={`w-2.5 h-2.5 border-2 border-[#0F766E] border-t-transparent rounded-full animate-spin`} /></Component3067><Component3068>{`Loading Real-Time Ingestion & Threat Telemetry`}</Component3068></Component3069><Component3072 className={`flex items-center gap-2.5 font-semibold text-[#585168]`}><Component3070 className={`w-5 h-5 rounded-full bg-stone-100 border border-stone-200 flex items-center justify-center text-[10px] text-stone-400`}>{`•`}</Component3070><Component3071>{`Hydrating Fraud Detection Engine & Case Ledger`}</Component3071></Component3072></Component3073><Component3075 className={`w-full h-2 bg-teal-50 rounded-full overflow-hidden relative`}><Component3074 className={`h-full bg-gradient-to-r from-[#0D9488] via-[#0F766E] to-[#059669] rounded-full animate-progress-indeterminate`} /></Component3075><Component3076 className={`text-[11px] font-bold text-stone-400 mt-4`}>{`Slow network connection detected • Securing data transmission`}</Component3076></Component3077></Component3078>;
  } else {
    const Component3079 = `div`;
    const Component3080 = `div`;
    const Component3081 = `span`;
    const Component3082 = `div`;
    const Component3083 = `h4`;
    const Component3084 = `p`;
    const Component3085 = `div`;
    const Component3086 = `div`;
    const Component3087 = `span`;
    const Component3088 = `div`;
    const Component3089 = `div`;
    const Component3090 = `img`;
    const Component3091 = `span`;
    const Component3092 = `span`;
    const Component3093 = `span`;
    const Component3094 = `span`;
    const Component3095 = `div`;
    const Component3096 = `div`;
    const Component3097 = `div`;
    const Component3098 = `div`;
    const Component3099 = `input`;
    const Component3100 = `circle`;
    const Component3101 = `path`;
    const Component3102 = `svg`;
    const Component3103 = `span`;
    const Component3104 = `div`;
    const Component3105 = `path`;
    const Component3106 = `polyline`;
    const Component3107 = `line`;
    const Component3108 = `svg`;
    const Component3109 = `span`;
    const Component3110 = `button`;
    const Component3111 = `span`;
    const Component3112 = `span`;
    const Component3113 = `div`;
    const Component3114 = `span`;
    const Component3115 = `button`;
    const Component3116 = `span`;
    const Component3117 = `span`;
    const Component3118 = `span`;
    const Component3119 = `div`;
    const Component3120 = `path`;
    const Component3121 = `path`;
    const Component3122 = `svg`;
    const Component3123 = `span`;
    const Component3124 = `button`;
    const Component3125 = `span`;
    const Component3126 = `button`;
    const Component3127 = `div`;
    const Component3128 = `span`;
    const Component3129 = `span`;
    const Component3130 = `div`;
    const Component3131 = `span`;
    const Component3132 = `span`;
    const Component3133 = `div`;
    const Component3134 = `span`;
    const Component3135 = `span`;
    const Component3136 = `div`;
    const Component3137 = `div`;
    const Component3138 = `div`;
    const Component3139 = `div`;
    const Component3140 = `div`;
    const Component3141 = `span`;
    const Component3142 = `div`;
    const Component3143 = `div`;
    const Component3144 = `div`;
    const Component3145 = `span`;
    const Component3146 = `span`;
    const Component3147 = `button`;
    const Component3148 = `div`;
    const Component3149 = `div`;
    const Component3150 = `div`;
    const Component3154 = `nav`;
    const Component3155 = `rect`;
    const Component3156 = `line`;
    const Component3157 = `line`;
    const Component3158 = `line`;
    const Component3159 = `svg`;
    const Component3160 = `option`;
    const Component3161 = `option`;
    const Component3162 = `option`;
    const Component3163 = `option`;
    const Component3164 = `select`;
    const Component3165 = `path`;
    const Component3166 = `svg`;
    const Component3167 = `button`;
    const Component3168 = `div`;
    const Component3169 = `path`;
    const Component3170 = `polyline`;
    const Component3171 = `line`;
    const Component3172 = `svg`;
    const Component3173 = `span`;
    const Component3174 = `button`;
    const Component3175 = `div`;
    const Component3176 = `div`;
    const Component3177 = `header`;
    const Component3178 = `h1`;
    const Component3179 = `p`;
    const Component3180 = `div`;
    const Component3181 = `span`;
    const Component3182 = `span`;
    const Component3183 = `span`;
    const Component3184 = `span`;
    const Component3185 = `div`;
    const Component3186 = `div`;
    const Component3187 = `circle`;
    const Component3188 = `path`;
    const Component3189 = `svg`;
    const Component3190 = `div`;
    const Component3191 = `h3`;
    const Component3192 = `p`;
    const Component3193 = `div`;
    const Component3194 = `div`;
    const Component3195 = `span`;
    const Component3196 = `div`;
    const Component3197 = `path`;
    const Component3198 = `rect`;
    const Component3199 = `svg`;
    const Component3200 = `path`;
    const Component3201 = `svg`;
    const Component3202 = `polyline`;
    const Component3203 = `svg`;
    const Component3204 = `circle`;
    const Component3205 = `polyline`;
    const Component3206 = `svg`;
    const Component3207 = `div`;
    const Component3208 = `path`;
    const Component3209 = `svg`;
    const Component3210 = `polyline`;
    const Component3211 = `svg`;
    const Component3212 = `line`;
    const Component3213 = `line`;
    const Component3214 = `svg`;
    const Component3215 = `path`;
    const Component3216 = `line`;
    const Component3217 = `svg`;
    const Component3218 = `div`;
    const Component3219 = `h3`;
    const Component3220 = `p`;
    const Component3221 = `div`;
    const Component3222 = `span`;
    const Component3223 = `div`;
    const Component3224 = `span`;
    const Component3225 = `div`;
    const Component3226 = `div`;
    const Component3227 = `h3`;
    const Component3228 = `p`;
    const Component3229 = `div`;
    const Component3230 = `span`;
    const Component3231 = `div`;
    const Component3232 = `div`;
    const Component3233 = `div`;
    const Component3234 = `div`;
    const Component3235 = `h3`;
    const Component3236 = `p`;
    const Component3237 = `div`;
    const Component3238 = `span`;
    const Component3239 = `div`;
    const Component3240 = `stop`;
    const Component3241 = `stop`;
    const Component3242 = `linearGradient`;
    const Component3243 = `stop`;
    const Component3244 = `stop`;
    const Component3245 = `linearGradient`;
    const Component3246 = `defs`;
    const Component3247 = `span`;
    const Component3248 = `div`;
    const Component3249 = `div`;
    const Component3250 = `h3`;
    const Component3251 = `p`;
    const Component3252 = `div`;
    const Component3253 = `span`;
    const Component3254 = `div`;
    const Component3255 = `div`;
    const Component3265 = `div`;
    const Component3266 = `div`;
    const Component3267 = `div`;
    const Component3268 = `div`;
    const Component3269 = `div`;
    const Component3270 = `h2`;
    const Component3271 = `p`;
    const Component3272 = `div`;
    const Component3273 = `button`;
    const Component3274 = `div`;
    const Component3275 = `div`;
    const Component3276 = `th`;
    const Component3277 = `th`;
    const Component3278 = `th`;
    const Component3279 = `th`;
    const Component3280 = `th`;
    const Component3281 = `th`;
    const Component3282 = `th`;
    const Component3283 = `th`;
    const Component3284 = `tr`;
    const Component3285 = `thead`;
    const Component3286 = `circle`;
    const Component3287 = `path`;
    const Component3288 = `svg`;
    const Component3289 = `div`;
    const Component3290 = `div`;
    const Component3291 = `div`;
    const Component3292 = `div`;
    const Component3293 = `div`;
    const Component3294 = `div`;
    const Component3295 = `td`;
    const Component3296 = `tr`;
    const Component3297 = `td`;
    const Component3298 = `div`;
    const Component3299 = `span`;
    const Component3300 = `span`;
    const Component3301 = `td`;
    const Component3302 = `td`;
    const Component3303 = `td`;
    const Component3304 = `span`;
    const Component3305 = `td`;
    const Component3306 = `td`;
    const Component3307 = `td`;
    const Component3308 = `path`;
    const Component3309 = `circle`;
    const Component3310 = `svg`;
    const Component3311 = `span`;
    const Component3312 = `button`;
    const Component3313 = `td`;
    const Component3314 = `tr`;
    const Component3315 = `td`;
    const Component3316 = `tr`;
    const Component3317 = `tbody`;
    const Component3318 = `table`;
    const Component3319 = `div`;
    const Component3320 = `div`;
    const Component3321 = `span`;
    const Component3322 = `span`;
    const Component3323 = `h2`;
    const Component3324 = `p`;
    const Component3325 = `div`;
    const Component3326 = `path`;
    const Component3327 = `polyline`;
    const Component3328 = `line`;
    const Component3329 = `svg`;
    const Component3330 = `span`;
    const Component3331 = `button`;
    const Component3332 = `div`;
    const Component3333 = `div`;
    const Component3334 = `span`;
    const Component3335 = `div`;
    const Component3336 = `div`;
    const Component3337 = `span`;
    const Component3338 = `div`;
    const Component3339 = `div`;
    const Component3340 = `span`;
    const Component3341 = `div`;
    const Component3342 = `div`;
    const Component3343 = `span`;
    const Component3344 = `span`;
    const Component3345 = `div`;
    const Component3346 = `div`;
    const Component3347 = `div`;
    const Component3348 = `th`;
    const Component3349 = `th`;
    const Component3350 = `th`;
    const Component3351 = `th`;
    const Component3352 = `th`;
    const Component3353 = `th`;
    const Component3354 = `th`;
    const Component3355 = `th`;
    const Component3356 = `tr`;
    const Component3357 = `thead`;
    const Component3358 = `circle`;
    const Component3359 = `path`;
    const Component3360 = `svg`;
    const Component3361 = `div`;
    const Component3362 = `div`;
    const Component3363 = `div`;
    const Component3364 = `div`;
    const Component3365 = `div`;
    const Component3366 = `div`;
    const Component3367 = `td`;
    const Component3368 = `tr`;
    const Component3369 = `span`;
    const Component3370 = `td`;
    const Component3371 = `span`;
    const Component3372 = `span`;
    const Component3373 = `span`;
    const Component3374 = `div`;
    const Component3375 = `span`;
    const Component3376 = `span`;
    const Component3377 = `div`;
    const Component3378 = `td`;
    const Component3379 = `span`;
    const Component3380 = `td`;
    const Component3381 = `td`;
    const Component3382 = `div`;
    const Component3383 = `div`;
    const Component3384 = `td`;
    const Component3385 = `td`;
    const Component3386 = `td`;
    const Component3387 = `path`;
    const Component3388 = `circle`;
    const Component3389 = `svg`;
    const Component3390 = `span`;
    const Component3391 = `button`;
    const Component3392 = `td`;
    const Component3393 = `tr`;
    const Component3394 = `td`;
    const Component3395 = `tr`;
    const Component3396 = `tbody`;
    const Component3397 = `table`;
    const Component3398 = `div`;
    const Component3399 = `div`;
    const Component3400 = `h2`;
    const Component3401 = `p`;
    const Component3402 = `div`;
    const Component3403 = `div`;
    const Component3404 = `div`;
    const Component3405 = `th`;
    const Component3406 = `th`;
    const Component3407 = `th`;
    const Component3408 = `th`;
    const Component3409 = `th`;
    const Component3410 = `th`;
    const Component3411 = `th`;
    const Component3412 = `th`;
    const Component3413 = `tr`;
    const Component3414 = `thead`;
    const Component3415 = `circle`;
    const Component3416 = `path`;
    const Component3417 = `svg`;
    const Component3418 = `div`;
    const Component3419 = `div`;
    const Component3420 = `div`;
    const Component3421 = `div`;
    const Component3422 = `div`;
    const Component3423 = `div`;
    const Component3424 = `td`;
    const Component3425 = `tr`;
    const Component3426 = `span`;
    const Component3427 = `td`;
    const Component3428 = `div`;
    const Component3429 = `span`;
    const Component3430 = `span`;
    const Component3431 = `td`;
    const Component3432 = `td`;
    const Component3433 = `td`;
    const Component3434 = `td`;
    const Component3435 = `td`;
    const Component3436 = `span`;
    const Component3437 = `td`;
    const Component3438 = `path`;
    const Component3439 = `circle`;
    const Component3440 = `svg`;
    const Component3441 = `span`;
    const Component3442 = `button`;
    const Component3443 = `td`;
    const Component3444 = `tr`;
    const Component3445 = `td`;
    const Component3446 = `tr`;
    const Component3447 = `tbody`;
    const Component3448 = `table`;
    const Component3449 = `div`;
    const Component3450 = `div`;
    const Component3451 = `h2`;
    const Component3452 = `p`;
    const Component3453 = `div`;
    const Component3454 = `span`;
    const Component3455 = `span`;
    const Component3456 = `div`;
    const Component3457 = `circle`;
    const Component3458 = `path`;
    const Component3459 = `svg`;
    const Component3460 = `div`;
    const Component3461 = `div`;
    const Component3462 = `div`;
    const Component3463 = `div`;
    const Component3464 = `div`;
    const Component3465 = `div`;
    const Component3466 = `div`;
    const Component3479 = `div`;
    const Component3480 = `p`;
    const Component3481 = `p`;
    const Component3482 = `div`;
    const Component3483 = `div`;
    const Component3484 = `h2`;
    const Component3485 = `p`;
    const Component3486 = `div`;
    const Component3487 = `div`;
    const Component3488 = `span`;
    const Component3489 = `h3`;
    const Component3490 = `p`;
    const Component3491 = `div`;
    const Component3492 = `button`;
    const Component3493 = `div`;
    const Component3494 = `div`;
    const Component3495 = `span`;
    const Component3496 = `h3`;
    const Component3497 = `span`;
    const Component3498 = `div`;
    const Component3499 = `p`;
    const Component3500 = `div`;
    const Component3501 = `button`;
    const Component3502 = `div`;
    const Component3503 = `polyline`;
    const Component3504 = `polyline`;
    const Component3505 = `path`;
    const Component3506 = `svg`;
    const Component3507 = `span`;
    const Component3508 = `button`;
    const Component3509 = `div`;
    const Component3510 = `div`;
    const Component3511 = `th`;
    const Component3512 = `th`;
    const Component3513 = `th`;
    const Component3514 = `th`;
    const Component3515 = `th`;
    const Component3516 = `th`;
    const Component3517 = `th`;
    const Component3518 = `tr`;
    const Component3519 = `thead`;
    const Component3520 = `td`;
    const Component3521 = `tr`;
    const Component3537 = `td`;
    const Component3538 = `tr`;
    const Component3539 = `tbody`;
    const Component3540 = `table`;
    const Component3541 = `div`;
    const Component3542 = `div`;
    const Component3543 = `div`;
    const Component3544 = `span`;
    const Component3545 = `span`;
    const Component3546 = `h2`;
    const Component3547 = `strong`;
    const Component3548 = `p`;
    const Component3549 = `div`;
    const Component3550 = `polyline`;
    const Component3551 = `polyline`;
    const Component3552 = `path`;
    const Component3553 = `svg`;
    const Component3554 = `span`;
    const Component3555 = `button`;
    const Component3556 = `div`;
    const Component3557 = `div`;
    const Component3558 = `span`;
    const Component3559 = `div`;
    const Component3560 = `div`;
    const Component3561 = `span`;
    const Component3562 = `div`;
    const Component3563 = `div`;
    const Component3564 = `span`;
    const Component3565 = `div`;
    const Component3566 = `div`;
    const Component3567 = `span`;
    const Component3568 = `span`;
    const Component3569 = `div`;
    const Component3570 = `div`;
    const Component3571 = `div`;
    const Component3572 = `th`;
    const Component3573 = `th`;
    const Component3574 = `th`;
    const Component3575 = `th`;
    const Component3576 = `th`;
    const Component3577 = `th`;
    const Component3578 = `th`;
    const Component3579 = `th`;
    const Component3580 = `tr`;
    const Component3581 = `thead`;
    const Component3582 = `circle`;
    const Component3583 = `path`;
    const Component3584 = `svg`;
    const Component3585 = `div`;
    const Component3586 = `div`;
    const Component3587 = `div`;
    const Component3588 = `div`;
    const Component3589 = `div`;
    const Component3590 = `div`;
    const Component3591 = `td`;
    const Component3592 = `tr`;
    const Component3593 = `span`;
    const Component3594 = `td`;
    const Component3595 = `div`;
    const Component3596 = `span`;
    const Component3597 = `span`;
    const Component3598 = `div`;
    const Component3599 = `td`;
    const Component3600 = `span`;
    const Component3601 = `td`;
    const Component3602 = `td`;
    const Component3603 = `div`;
    const Component3604 = `div`;
    const Component3605 = `td`;
    const Component3606 = `div`;
    const Component3607 = `div`;
    const Component3608 = `td`;
    const Component3609 = `td`;
    const Component3617 = `td`;
    const Component3618 = `tr`;
    const Component3619 = `td`;
    const Component3620 = `tr`;
    const Component3621 = `tbody`;
    const Component3622 = `table`;
    const Component3623 = `div`;
    const Component3624 = `span`;
    const Component3625 = `span`;
    const Component3626 = `summary`;
    const Component3627 = `div`;
    const Component3628 = `div`;
    const Component3629 = `div`;
    const Component3630 = `div`;
    const Component3631 = `div`;
    const Component3632 = `span`;
    const Component3633 = `div`;
    const Component3634 = `div`;
    const Component3635 = `div`;
    const Component3636 = `details`;
    const Component3637 = `div`;
    const Component3638 = `div`;
    const Component3639 = `main`;
    const Component3640 = `span`;
    const Component3641 = `span`;
    const Component3642 = `div`;
    const Component3643 = `h2`;
    const Component3644 = `p`;
    const Component3645 = `div`;
    const Component3646 = `button`;
    const Component3647 = `div`;
    const Component3648 = `div`;
    const Component3649 = `p`;
    const Component3650 = `div`;
    const Component3651 = `h3`;
    const Component3652 = `span`;
    const Component3653 = `span`;
    const Component3654 = `div`;
    const Component3655 = `div`;
    const Component3656 = `div`;
    const Component3657 = `span`;
    const Component3658 = `button`;
    const Component3659 = `button`;
    const Component3660 = `button`;
    const Component3661 = `div`;
    const Component3662 = `div`;
    const Component3663 = `div`;
    const Component3664 = `div`;
    const Component3665 = `span`;
    const Component3666 = `div`;
    const Component3667 = `span`;
    const Component3668 = `p`;
    const Component3669 = `div`;
    const Component3670 = `div`;
    const Component3671 = `div`;
    const Component3672 = `h3`;
    const Component3673 = `p`;
    const Component3674 = `div`;
    const Component3675 = `strong`;
    const Component3676 = `div`;
    const Component3677 = `strong`;
    const Component3678 = `div`;
    const Component3679 = `strong`;
    const Component3680 = `div`;
    const Component3681 = `div`;
    const Component3682 = `button`;
    const Component3683 = `div`;
    const Component3684 = `div`;
    const Component3685 = `span`;
    const Component3686 = `span`;
    const Component3687 = `div`;
    const Component3688 = `span`;
    const Component3689 = `span`;
    const Component3690 = `span`;
    const Component3691 = `span`;
    const Component3692 = `span`;
    const Component3693 = `div`;
    const Component3694 = `span`;
    const Component3695 = `span`;
    const Component3696 = `span`;
    const Component3697 = `div`;
    const Component3698 = `footer`;
    const Component3699 = `div`;
    return <Component3699 className={`min-h-screen flex flex-col bg-[#F0FDFA] text-[#042F2E] selection:bg-[#0D9488]/20 selection:text-[#0D9488] relative`}>{(ue || fe || pe || Je) && <Component3080 className={`fixed top-0 left-0 right-0 h-1 z-50 overflow-hidden bg-teal-100/60 pointer-events-none`}><Component3079 className={`h-full bg-gradient-to-r from-[#0D9488] via-[#0F766E] to-[#059669] animate-progress-indeterminate shadow-sm`} /></Component3080>}{pe && <Component3089 className={`fixed inset-0 z-50 bg-stone-900/40 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in pointer-events-auto`}><Component3088 className={`bg-white rounded-3xl border border-[#CCFBF1] p-8 shadow-2xl max-w-sm w-full text-center flex flex-col items-center`}><Component3082 className={`w-14 h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-[#0F766E] mb-4 shadow-sm`}><Component3081 className={`w-6 h-6 border-3 border-[#0F766E] border-t-transparent rounded-full animate-spin`} /></Component3082><Component3083 className={`text-[16px] font-black text-[#042F2E]`}>{`Retrieving Case Dossier`}</Component3083><Component3084 className={`text-[12px] font-semibold text-[#585168] mt-1.5 leading-relaxed`}>{`Fetching applicant verification telemetry, KYC records, Aadhaar, Bank & Bureau reports...`}</Component3084><Component3086 className={`w-full h-1.5 bg-teal-50 rounded-full overflow-hidden mt-5`}><Component3085 className={`h-full bg-gradient-to-r from-[#0D9488] via-[#0F766E] to-[#059669] rounded-full animate-progress-indeterminate`} /></Component3086><Component3087 className={`text-[10px] font-bold text-stone-400 mt-2.5`}>{`Slow network detected • Securing data transmission`}</Component3087></Component3088></Component3089>}<Component3177 className={`sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#CCFBF1] shadow-xs`}><Component3150 className={`px-4 md:px-8 h-16 flex items-center justify-between gap-4 border-b border-[#F0FDFA]`}><Component3098 className={`flex items-center gap-3.5 flex-none cursor-pointer`} onClick={() => {
            i(`dashboard`);
            M(null);
          }}><Component3090 src={`./friendly-salary-icon.png`} alt={`Friendly Salary`} onError={e => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = `./icons/icon.svg`;
            }} className={`w-10 h-10 rounded-2xl shadow-sm shadow-teal-900/20 object-contain flex-none`} /><Component3097><Component3095 className={`flex items-center gap-2 leading-none`}><Component3091 className={`text-[17px] font-black text-[#042F2E] tracking-tight`}>{`Friendly Salary`}</Component3091><Component3092 className={`text-[10px] font-black px-2 py-0.5 rounded-md bg-gradient-to-r from-[#0D9488] to-[#042F2E] text-white tracking-wider shadow-xs`}>{`CREDIT`}</Component3092><Component3094 className={`hidden sm:inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]`}><Component3093 className={`w-1.5 h-1.5 rounded-full bg-[#059669] live-dot`} />{`Live Credit Queue Active`}</Component3094></Component3095><Component3096 className={`text-[10px] font-bold text-[#585168] tracking-wider uppercase mt-1`}>{`Credit Underwriting & Appraisal`}</Component3096></Component3097></Component3098><Component3104 className={`relative hidden md:block w-72 lg:w-96`}><Component3099 type={`text`} placeholder={`Search by PAN, Case ID, phone, or name...`} value={m} onChange={e => h(e.target.value)} className={`w-full pl-9 pr-12 py-2 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] text-[12px] font-semibold text-[#042F2E] placeholder-stone-400 focus:outline-none focus:bg-white focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/20 transition-all`} /><Component3102 className={`absolute left-3 top-2.5 text-stone-400`} width={`14`} height={`14`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3100 cx={`11`} cy={`11`} r={`8`} /><Component3101 d={`M21 21l-4.35-4.35`} /></Component3102><Component3103 className={`absolute right-2.5 top-2 px-1.5 py-0.5 rounded text-[10px] mono font-bold text-stone-400 bg-white border border-[#CCFBF1]`}>{`⌘K`}</Component3103></Component3104><Component3149 className={`flex items-center gap-2.5 flex-none`}>{a && !o && <Component3110 type={`button`} onClick={async () => {
              if (await s()) {
                Re(`Friendly Salary Credit installed as desktop application!`);
              }
            }} className={`fcu-btn fcu-btn-install fcu-btn-sm`} title={`Install Friendly Salary Credit as a standalone desktop / mobile application`}><Component3108 width={`13`} height={`13`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3105 d={`M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4`} /><Component3106 points={`7 10 12 15 17 10`} /><Component3107 x1={`12`} y1={`3`} x2={`12`} y2={`15`} /></Component3108><Component3109>{`Install App`}</Component3109></Component3110>}{o && <Component3113 className={`hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-extrabold`} title={`Running as installed standalone Progressive Web App`}><Component3111 className={`w-1.5 h-1.5 rounded-full bg-emerald-600`} /><Component3112>{`PWA App Mode`}</Component3112></Component3113>}{c && <Component3115 type={`button`} onClick={() => l()} className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-blue-600 text-white text-[11px] font-bold shadow-sm hover:bg-blue-700 cursor-pointer animate-bounce`} title={`New version available! Click to update now.`}><Component3114>{`🔄 Update Available`}</Component3114></Component3115>}<Component3119 className={`hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] text-[11px] mono font-bold text-stone-800`}><Component3116 className={`w-2 h-2 rounded-full bg-[#059669] live-dot`} /><Component3117>{u.toLocaleTimeString([], {
                  hour: `2-digit`,
                  minute: `2-digit`,
                  second: `2-digit`
                })}</Component3117><Component3118 className={`text-[9px] text-stone-600 uppercase font-semibold`}>{`IST`}</Component3118></Component3119><Component3139 className={`relative`}><Component3124 onClick={() => T(!C)} className={`w-9 h-9 flex items-center justify-center rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] hover:bg-white hover:border-[#0F766E]/50 transition-all cursor-pointer relative`} title={`Notifications`}><Component3122 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`none`} stroke={`#334155`} strokeWidth={`2.2`}><Component3120 d={`M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9`} /><Component3121 d={`M13.73 21a2 2 0 0 1-3.46 0`} /></Component3122><Component3123 className={`absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full text-[9px] text-white font-black bg-[#DC2626] flex items-center justify-center shadow-xs`}>{`16`}</Component3123></Component3124>{C && <Component3138 className={`absolute right-0 mt-2 w-84 creamy-card rounded-2xl p-4 shadow-xl z-50 animate-toast`}><Component3127 className={`flex items-center justify-between pb-2 border-b border-[#CCFBF1] mb-2`}><Component3125 className={`text-[13px] font-black text-[#042F2E]`}>{`Credit Alerts Queue (16)`}</Component3125><Component3126 className={`text-[11px] font-bold text-[#0D9488] hover:underline cursor-pointer`} onClick={() => Re(`All 16 notifications cleared`)}>{`Clear all`}</Component3126></Component3127><Component3137 className={`space-y-2 max-h-60 overflow-y-auto pr-1`}><Component3130 className={`p-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[11px]`}><Component3128 className={`font-extrabold text-[#991B1B] block mb-0.5`}>{`Critical: Device Velocity Surge`}</Component3128><Component3129 className={`text-stone-700`}>{`Marcus Webb (ALT-9821) logged 4 apps from 1 IMEI`}</Component3129></Component3130><Component3133 className={`p-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[11px]`}><Component3131 className={`font-extrabold text-[#92400E] block mb-0.5`}>{`High: Multi-Bureau Address Drift`}</Component3131><Component3132 className={`text-stone-700`}>{`Diane Holloway address discrepancy detected`}</Component3132></Component3133><Component3136 className={`p-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[11px]`}><Component3134 className={`font-extrabold text-[#065F46] block mb-0.5`}>{`Cleared: Automated Whitelist`}</Component3134><Component3135 className={`text-stone-700`}>{`FL-LEAD-4740 cleared bureau checks with zero flags`}</Component3135></Component3136></Component3137></Component3138>}</Component3139><Component3148 className={`flex items-center gap-3 pl-3 border-l border-[#CCFBF1]`}><Component3140 className={`w-8 h-8 rounded-xl flex items-center justify-center text-[12px] font-black text-[#042F2E] bg-[#CCFBF1] border border-[#99F6E4] shadow-xs uppercase`}>{ve?.name ? ve.name.split(` `).map(e => e[0]).join(``).slice(0, 2) : `—`}</Component3140><Component3144 className={`hidden sm:block leading-tight`}><Component3142 className={`text-[12px] font-extrabold text-[#042F2E] flex items-center gap-1.5`}><Component3141>{ve?.name || `—`}</Component3141></Component3142><Component3143 className={`text-[10px] font-bold text-[#585168] uppercase tracking-wider`}>{ve?.role?.replace(`_`, ` `) || `—`}</Component3143></Component3144><Component3147 onClick={() => Ie(false)} title={`Sign out of Credit Panel`} className={`ml-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-stone-600 hover:text-[#DC2626] bg-[#F0FDFA] hover:bg-[#FEF2F2] border border-[#CCFBF1] hover:border-[#FECACA] transition-all cursor-pointer shadow-2xs flex items-center gap-1`}><Component3145>{`Logout`}</Component3145><Component3146 className={`text-[13px] leading-none`}>{`↳`}</Component3146></Component3147></Component3148></Component3149></Component3150><Component3176 className={`px-4 md:px-8 py-1.5 flex items-center justify-between gap-4 bg-[#F0FDFA] overflow-x-auto`}><Component3154 className={`flex items-center gap-1.5 overflow-x-auto py-1 flex-1`}>{Ve.map(e => {
              let t = r === e.id;
              const Component3151 = `span`;
              const Component3152 = `span`;
              const Component3153 = `button`;
              return <Component3153 onClick={() => {
                i(e.id);
                M(null);
              }} className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-[12px] font-extrabold whitespace-nowrap transition-all duration-150 cursor-pointer ${t ? `bg-gradient-to-r from-[#0D9488] via-[#0F766E] to-[#042F2E] text-white shadow-xs` : `text-stone-700 hover:text-[#042F2E] hover:bg-[#F0FDFA]`}`} key={e.id}><Component3151>{e.label}</Component3151>{e.count !== null && <Component3152 className={`text-[10px] mono px-2 py-0.5 rounded-full font-bold ${t ? `bg-white/25 text-white` : `bg-[#CCFBF1] text-stone-800`}`}>{e.count}</Component3152>}</Component3153>;
            })}</Component3154><Component3175 className={`flex items-center gap-2 flex-none pl-2 border-l border-[#DECFC0]`}><Component3168 className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-[#DECFC0] text-[11px] font-bold text-stone-800 shadow-xs`}><Component3159 width={`13`} height={`13`} viewBox={`0 0 24 24`} fill={`none`} stroke={`#64748B`} strokeWidth={`2.2`}><Component3155 x={`3`} y={`4`} width={`18`} height={`18`} rx={`2`} /><Component3156 x1={`16`} y1={`2`} x2={`16`} y2={`6`} /><Component3157 x1={`8`} y1={`2`} x2={`8`} y2={`6`} /><Component3158 x1={`3`} y1={`10`} x2={`21`} y2={`10`} /></Component3159><Component3164 value={f} onChange={e => {
                p(e.target.value);
                Re(`Filter updated: ${e.target.value}`);
              }} className={`bg-transparent text-stone-800 text-[11px] font-extrabold outline-none cursor-pointer`}><Component3160>{`This Month`}</Component3160><Component3161>{`Last Month`}</Component3161><Component3162>{`Last 7 Days`}</Component3162><Component3163>{`Today`}</Component3163></Component3164><Component3167 onClick={() => {
                ze();
                Be();
                Re(`Synced latest live metrics from MySQL database`);
              }} title={`Sync live metrics with DB`} className={`p-1.5 rounded-lg border border-[#EBE4D8] bg-white text-stone-600 hover:text-[#EA580C] hover:border-[#EA580C]/40 transition-all cursor-pointer shadow-2xs`}><Component3166 width={`13`} height={`13`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`} className={ue ? `animate-spin text-[#EA580C]` : ``}><Component3165 d={`M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67`} /></Component3166></Component3167></Component3168><Component3174 onClick={() => Re(`Generating Credit MIS Report (Excel/CSV export completed)`)} className={`fcu-btn fcu-btn-export fcu-btn-sm`}><Component3172 width={`13`} height={`13`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3169 d={`M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4`} /><Component3170 points={`7 10 12 15 17 10`} /><Component3171 x1={`12`} y1={`15`} x2={`12`} y2={`3`} /></Component3172><Component3173>{`Export MIS`}</Component3173></Component3174></Component3175></Component3176></Component3177><Component3639 className={`flex-1 px-4 md:px-8 py-5 max-w-7xl mx-auto w-full`}><Component3186 className={`flex flex-col sm:flex-row sm:items-center justify-between mb-5 gap-3`}><Component3180><Component3178 className={`text-[22px] md:text-[24px] font-black text-stone-900 tracking-tight leading-tight`}>{r === `dashboard` && `Credit Panel`}{r === `applications` && `Applications Queue`}{r === `approved` && `Approved Cases Ledger`}{r === `disbursed` && `Disbursed Portfolio`}{r === `rejected` && `Rejected & Fraud Registry`}{r === `reports` && `Management Information System (MIS)`}{r === `credit` && `Credit Underwriting Operations`}</Component3178><Component3179 className={`text-[12px] font-semibold text-stone-500 mt-0.5`}>{`Credit Operations — Direct Underwriting Pipeline from RM to Sanction`}</Component3179></Component3180><Component3185 className={`flex items-center gap-2 flex-wrap`}><Component3181 className={`px-2.5 py-1 rounded-lg text-[11px] font-black mono bg-[#EFF6FF] text-[#1E3A8A] border border-[#BFDBFE]`}>{I ? I.topBadges.ingested : 0}{` Ingested`}</Component3181><Component3182 className={`px-2.5 py-1 rounded-lg text-[11px] font-black mono bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]`}>{I ? I.topBadges.cleared : 0}{` Cleared`}</Component3182><Component3183 className={`px-2.5 py-1 rounded-lg text-[11px] font-black mono bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]`}>{I ? I.topBadges.fraudFlags : 0}{` Fraud flags`}</Component3183><Component3184 className={`px-2.5 py-1 rounded-lg text-[11px] font-black mono bg-[#FFF7ED] text-[#C2410C] border border-[#FFEDD5]`}>{I ? I.topBadges.slaTat : `0.0d`}{` SLA TAT`}</Component3184></Component3185></Component3186>{k ? <CB app={k} onBack={() => M(null)} subtab={N} setSubtab={ee} triggerToast={Re} remarksText={te} setRemarksText={P} showIpDetails={F} setShowIpDetails={ne} fraudReportStatus={re} setFraudReportStatus={ie} onAction={We} onUpdateCam={qe} onSyncData={async () => {
          if (k) {
            try {
              Ye(true);
              let e = k;
              let t = e.dbId || (e.id && e.id.startsWith(`APP-`) ? e.id.replace(`APP-`, ``) : e.id);
              Re(`Syncing ${e.id || e.name} directly with live database...`);
              let n = await O.getLeadDetail(t);
              if (n?.lead) {
                M({
                  ...n.lead,
                  camDetails: n.camDetails || n.lead?.camDetails,
                  creditInitialCam: n.camDetails?.creditInitialCam || n.creditInitialCam || n.lead?.creditInitialCam
                });
              }
              await Promise.all([ze(), Be()]);
              Re(`Synced live data successfully! All fields up to date.`);
            } catch (e) {
              console.error(`Sync Data Error:`, e);
              Re(`Failed to sync data: ${e.message || `Network error`}`);
            } finally {
              Ye(false);
            }
          }
        }} isSyncingData={Je} isReadOnly={r === `rejected` || r === `approved` || r === `disbursed` || !!k.status?.toLowerCase().includes(`reject`) || !!k.status?.toLowerCase().includes(`fraud`) || !!k.status?.toLowerCase().includes(`approv`) || !!k.status?.toLowerCase().includes(`disburs`) || !!k.rawStatus?.toLowerCase().includes(`reject`) || !!k.rawStatus?.toLowerCase().includes(`fraud`) || !!k.rawStatus?.toLowerCase().includes(`approv`) || !!k.rawStatus?.toLowerCase().includes(`disburs`)} backLabel={r === `rejected` ? `Back to Rejected Queue` : r === `approved` ? `Back to Approved Clearances` : r === `credit` ? `Back to Credit Team` : r === `disbursed` ? `Back to Disbursed Portfolio` : `Back to Applications`} /> : <A.Fragment>{r === `dashboard` && (ue && !I ? <Component3196 className={`creamy-card rounded-2xl p-10 md:p-14 text-center animate-fade-in flex flex-col items-center justify-center my-4`}><Component3190 className={`w-14 h-14 rounded-2xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#EA580C] mb-4 shadow-sm`}><Component3189 className={`w-7 h-7 animate-spin`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3187 cx={`12`} cy={`12`} r={`10`} stroke={`currentColor`} strokeOpacity={`0.25`} /><Component3188 d={`M12 2a10 10 0 0 1 10 10`} stroke={`currentColor`} /></Component3189></Component3190><Component3191 className={`text-[18px] font-extrabold text-stone-900`}>{`Loading Credit Underwriting Telemetry`}</Component3191><Component3192 className={`text-[13px] font-medium text-stone-500 mt-1 max-w-md`}>{`Aggregating real-time ingestion, TAT performance, and threat matrix from database...`}</Component3192><Component3194 className={`w-56 h-2 bg-stone-100 rounded-full overflow-hidden mt-5 relative`}><Component3193 className={`h-full bg-gradient-to-r from-[#EA580C] via-[#F97316] to-[#059669] rounded-full animate-progress-indeterminate`} /></Component3194><Component3195 className={`text-[11px] font-bold text-stone-400 mt-3`}>{`Establishing live telemetry stream`}</Component3195></Component3196> : <Component3269 className={`space-y-5 animate-fade-in`}><Component3207 className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5`}><_Component3 label={`DAILY CASES ASSIGNED`} value={I ? String(I.kpiRow1.dailyCasesAssigned) : `0`} sub={I ? I.kpiRow1.dailyCasesSub : `Last 7 days cumulative`} accentColor={`#EA580C`} icon={<Component3199 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`none`} stroke={`#EA580C`} strokeWidth={`2.4`}><Component3197 d={`M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2`} /><Component3198 x={`9`} y={`3`} width={`6`} height={`4`} rx={`1`} /></Component3199>} /><_Component3 label={`PENDING VERIFICATION`} value={I ? String(I.kpiRow1.pendingVerification) : `0`} sub={I ? I.kpiRow1.pendingSub : `Awaiting Credit specialist review`} accentColor={`#D97706`} icon={<Component3201 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`none`} stroke={`#D97706`} strokeWidth={`2.4`}><Component3200 d={`M5 22h14M5 2h14m-2 2v5l-5 5 5 5v3H7v-3l5-5-5-5V4`} /></Component3201>} /><_Component3 label={`COMPLETED VERIFICATION`} value={I ? String(I.kpiRow1.completedVerification) : `0`} sub={I ? I.kpiRow1.completedSub : `Workflow clearance verified`} accentColor={`#059669`} icon={<Component3203 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`none`} stroke={`#059669`} strokeWidth={`2.4`}><Component3202 points={`20 6 9 17 4 12`} /></Component3203>} /><_Component3 label={`AVERAGE TAT`} value={I ? I.kpiRow1.averageTat : `0.0 days`} sub={I ? I.kpiRow1.averageTatSub : `Turnaround time`} accentColor={`#2563EB`} icon={<Component3206 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`none`} stroke={`#2563EB`} strokeWidth={`2.4`}><Component3204 cx={`12`} cy={`12`} r={`10`} /><Component3205 points={`12 6 12 12 16 14`} /></Component3206>} /></Component3207><Component3218 className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5`}><_Component3 label={`TOTAL CASES (MTD)`} value={I ? String(I.kpiRow2.totalCasesMtd) : `0`} sub={I ? I.kpiRow2.totalCasesMtdSub : `Month to date logged`} accentColor={`#1E3A8A`} icon={<Component3209 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`none`} stroke={`#1E3A8A`} strokeWidth={`2.4`}><Component3208 d={`M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z`} /></Component3209>} /><_Component3 label={`APPROVAL RATIO`} value={I ? I.kpiRow2.approvalRatio : `0.0%`} sub={I ? I.kpiRow2.approvalSub : `0 applications approved`} accentColor={`#059669`} delta={I?.kpiRow2?.approvalDelta} deltaPositive={!I || I.kpiRow2.approvalPositive} icon={<Component3211 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`none`} stroke={`#059669`} strokeWidth={`2.4`}><Component3210 points={`20 6 9 17 4 12`} /></Component3211>} /><_Component3 label={`REJECTION RATIO`} value={I ? I.kpiRow2.rejectionRatio : `0.0%`} sub={I ? I.kpiRow2.rejectionSub : `0 applications rejected`} accentColor={`#DC2626`} delta={I?.kpiRow2?.rejectionDelta} deltaPositive={I ? I.kpiRow2.rejectionPositive : false} icon={<Component3214 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`none`} stroke={`#DC2626`} strokeWidth={`2.4`}><Component3212 x1={`18`} y1={`6`} x2={`6`} y2={`18`} /><Component3213 x1={`6`} y1={`6`} x2={`18`} y2={`18`} /></Component3214>} /><_Component3 label={`FRAUD DETECTED`} value={I ? String(I.kpiRow2.fraudDetected) : `0`} sub={I ? I.kpiRow2.fraudSub : `Active confirmed threats`} accentColor={`#DC2626`} icon={<Component3217 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`#DC2626`} stroke={`none`}><Component3215 d={`M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z`} /><Component3216 x1={`4`} y1={`22`} x2={`4`} y2={`15`} stroke={`#DC2626`} strokeWidth={`2.5`} /></Component3217>} /></Component3218><Component3234 className={`grid grid-cols-1 lg:grid-cols-5 gap-4`}><Component3226 className={`lg:col-span-3 depth-card rounded-2xl p-5 hover:-translate-y-1`}><Component3223 className={`flex items-center justify-between mb-4`}><Component3221><Component3219 className={`text-[14px] font-bold text-stone-900`}>{`Daily Cases — Assigned vs Completed`}</Component3219><Component3220 className={`text-[11px] font-medium text-stone-500`}>{`Current week operational throughput breakdown`}</Component3220></Component3221>{R?.meta?.currentWeek ? <Component3222 className={`text-[11px] font-bold text-[#EA580C] bg-[#FFF7ED] px-2.5 py-1 rounded-lg border border-[#FFEDD5]`}>{R.meta.currentWeek}</Component3222> : null}</Component3223><Component3225 className={`h-[210px] w-full`}><Fl width={`100%`} height={`100%`}><Kz data={R?.dailyCasesData || []} barCategoryGap={`30%`} barGap={3}><_Component4 vertical={false} stroke={`#EBE4D8`} strokeDasharray={`3 3`} /><LL dataKey={`day`} tick={{
                        fill: `#475569`,
                        fontSize: 11,
                        fontWeight: 600
                      }} axisLine={false} tickLine={false} /><QL tick={{
                        fill: `#475569`,
                        fontSize: 11,
                        fontWeight: 600
                      }} axisLine={false} tickLine={false} width={28} /><_Component6 content={<_Component5 />} cursor={{
                        fill: `rgba(234, 88, 12, 0.04)`
                      }} /><_Component7 iconType={`circle`} iconSize={8} formatter={e => <Component3224 className={`text-[12px] font-bold text-stone-700`}>{e}</Component3224>} /><_Component8 dataKey={`assigned`} name={`Assigned`} fill={`#1E3A8A`} radius={[4, 4, 0, 0]} /><_Component8 dataKey={`completed`} name={`Completed`} fill={`#EA580C`} radius={[4, 4, 0, 0]} /><_Component8 dataKey={`pending`} name={`Pending`} fill={`#FDE68A`} radius={[4, 4, 0, 0]} /></Kz></Fl></Component3225></Component3226><Component3233 className={`lg:col-span-2 depth-card rounded-2xl p-5 hover:-translate-y-1`}><Component3231 className={`flex items-center justify-between mb-4`}><Component3229><Component3227 className={`text-[14px] font-bold text-stone-900`}>{`Average TAT Trend`}</Component3227><Component3228 className={`text-[11px] font-medium text-stone-500`}>{`Turnaround time in days (8 weeks)`}</Component3228></Component3229>{R?.meta?.slaLabel ? <Component3230 className={`text-[11px] font-bold text-[#059669] bg-[#ECFDF5] px-2 py-0.5 rounded-md border border-[#A7F3D0]`}>{R.meta.slaLabel}</Component3230> : null}</Component3231><Component3232 className={`h-[210px] w-full`}><Fl width={`100%`} height={`100%`}><Wz data={R?.tatTrendData || []}><_Component4 vertical={false} stroke={`#EBE4D8`} strokeDasharray={`3 3`} /><LL dataKey={`week`} tick={{
                        fill: `#475569`,
                        fontSize: 11,
                        fontWeight: 600
                      }} axisLine={false} tickLine={false} /><QL tick={{
                        fill: `#475569`,
                        fontSize: 11,
                        fontWeight: 600
                      }} axisLine={false} tickLine={false} width={32} tickFormatter={e => `${e}d`} /><_Component6 content={<_Component5 />} /><_Component9 type={`monotone`} dataKey={`tat`} name={`Avg TAT (Days)`} stroke={`#EA580C`} strokeWidth={3} dot={{
                        r: 5,
                        fill: `#EA580C`,
                        stroke: `#FFFFFF`,
                        strokeWidth: 2
                      }} activeDot={{
                        r: 7,
                        fill: `#C2410C`,
                        stroke: `#FFFFFF`,
                        strokeWidth: 2.5
                      }} /></Wz></Fl></Component3232></Component3233></Component3234><Component3268 className={`grid grid-cols-1 lg:grid-cols-5 gap-4`}><Component3249 className={`lg:col-span-3 depth-card rounded-2xl p-5 hover:-translate-y-1`}><Component3239 className={`flex items-center justify-between mb-4`}><Component3237><Component3235 className={`text-[14px] font-bold text-stone-900`}>{`Approval & Rejection Trend`}</Component3235><Component3236 className={`text-[11px] font-medium text-stone-500`}>{`Monthly breakdown — last 6 months`}</Component3236></Component3237>{R?.meta?.trendPeriod ? <Component3238 className={`text-[11px] font-bold text-stone-700 bg-[#F4EFE6] px-2.5 py-1 rounded-lg border border-[#EBE4D8]`}>{R.meta.trendPeriod}</Component3238> : null}</Component3239><Component3248 className={`h-[210px] w-full`}><Fl width={`100%`} height={`100%`}><_Component1 data={R?.approvalTrendData || []}><Component3246><Component3242 id={`appFill`} x1={`0`} y1={`0`} x2={`0`} y2={`1`}><Component3240 offset={`5%`} stopColor={`#059669`} stopOpacity={0.25} /><Component3241 offset={`95%`} stopColor={`#059669`} stopOpacity={0} /></Component3242><Component3245 id={`rejFill`} x1={`0`} y1={`0`} x2={`0`} y2={`1`}><Component3243 offset={`5%`} stopColor={`#DC2626`} stopOpacity={0.25} /><Component3244 offset={`95%`} stopColor={`#DC2626`} stopOpacity={0} /></Component3245></Component3246><_Component4 vertical={false} stroke={`#EBE4D8`} strokeDasharray={`3 3`} /><LL dataKey={`month`} tick={{
                        fill: `#475569`,
                        fontSize: 11,
                        fontWeight: 600
                      }} axisLine={false} tickLine={false} /><QL tick={{
                        fill: `#475569`,
                        fontSize: 11,
                        fontWeight: 600
                      }} axisLine={false} tickLine={false} width={28} /><_Component6 content={<_Component5 />} /><_Component7 iconType={`circle`} iconSize={8} formatter={e => <Component3247 className={`text-[12px] font-bold text-stone-700`}>{e}</Component3247>} /><_Component0 type={`monotone`} dataKey={`approved`} name={`Approved Cases`} stroke={`#059669`} strokeWidth={2.5} fill={`url(#appFill)`} dot={{
                        r: 4,
                        fill: `#059669`
                      }} /><_Component0 type={`monotone`} dataKey={`rejected`} name={`Rejected Cases`} stroke={`#DC2626`} strokeWidth={2.5} fill={`url(#rejFill)`} dot={{
                        r: 4,
                        fill: `#DC2626`
                      }} /></_Component1></Fl></Component3248></Component3249><Component3267 className={`lg:col-span-2 depth-card rounded-2xl p-5 hover:-translate-y-1`}><Component3254 className={`flex items-center justify-between mb-4`}><Component3252><Component3250 className={`text-[14px] font-bold text-stone-900`}>{`Case Status Split`}</Component3250><Component3251 className={`text-[11px] font-medium text-stone-500`}>{`Live applications in cycle`}</Component3251></Component3252><Component3253 className={`text-[11px] font-bold text-[#1E3A8A] bg-[#EFF6FF] px-2 py-0.5 rounded-md border border-[#BFDBFE]`}>{`100% Accounted`}</Component3253></Component3254><Component3266 className={`flex items-center gap-4`}><Component3255 className={`w-[140px] h-[140px] flex-none`}><Fl width={`100%`} height={`100%`}><_Component11><Sj data={R?.caseStatusData || []} cx={`50%`} cy={`50%`} innerRadius={38} outerRadius={65} paddingAngle={3} dataKey={`value`}>{(R?.caseStatusData || []).map((e, t) => <_Component10 fill={e.color} key={`cell-${t}`} />)}</Sj><_Component6 content={<_Component5 />} /></_Component11></Fl></Component3255><Component3265 className={`flex-1 space-y-2.5`}>{(R?.caseStatusData || []).map(e => {
                      let t = (R?.caseStatusData || []).reduce((e, t) => e + t.value, 0) || 1;
                      let n = Math.round(e.value / t * 100);
                      const Component3256 = `span`;
                      const Component3257 = `span`;
                      const Component3258 = `div`;
                      const Component3259 = `span`;
                      const Component3260 = `span`;
                      const Component3261 = `div`;
                      const Component3262 = `div`;
                      const Component3263 = `div`;
                      const Component3264 = `div`;
                      return <Component3264 key={e.name}><Component3261 className={`flex items-center justify-between text-[11px] mb-1`}><Component3258 className={`flex items-center gap-1.5`}><Component3256 className={`w-2.5 h-2.5 rounded-full flex-none`} style={{
                              background: e.color
                            }} /><Component3257 className={`font-bold text-stone-700`}>{e.name}</Component3257></Component3258><Component3260 className={`mono font-bold text-stone-900`}>{e.value}{` `}<Component3259 className={`text-stone-400 font-normal`}>{`(`}{n}{`%)`}</Component3259></Component3260></Component3261><Component3263 className={`w-full h-1.5 rounded-full bg-[#EBE4D8] overflow-hidden`}><Component3262 className={`h-full rounded-full transition-all duration-500`} style={{
                            width: `${n}%`,
                            background: e.color
                          }} /></Component3263></Component3264>;
                    })}</Component3265></Component3266></Component3267></Component3268></Component3269>)}{r === `applications` && <Component3320 className={`creamy-card rounded-2xl p-5 animate-fade-in`}><Component3275 className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5 pb-4 border-b border-[#EBE4D8]`}><Component3272><Component3270 className={`text-[16px] font-extrabold text-stone-900`}>{`Pending Applications Queue (`}{He.length}{`)`}</Component3270><Component3271 className={`text-[12px] font-medium text-stone-600`}>{`Active leads received from RM Team for Credit Appraisal & Underwriting`}</Component3271></Component3272><Component3274 className={`flex items-center gap-1.5 flex-wrap`}>{[`ALL`, `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`].map(e => <Component3273 onClick={() => D(e)} className={`px-3 py-1 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${E === e ? `bg-[#EA580C] text-white shadow-xs` : `bg-[#F4EFE6] text-stone-700 hover:bg-[#EBE4D8]`}`} key={e}>{e}</Component3273>)}</Component3274></Component3275><Component3319 className={`overflow-x-auto`}><Component3318 className={`w-full text-left border-collapse`}><Component3285><Component3284 className={`border-b border-[#EBE4D8] text-[11px] font-extrabold text-stone-500 uppercase tracking-wider bg-[#FAF7F2]`}><Component3276 className={`py-3 px-3`}>{`Lead ID`}</Component3276><Component3277 className={`py-3 px-3`}>{`Applicant Name`}</Component3277><Component3278 className={`py-3 px-3`}>{`PAN`}</Component3278><Component3279 className={`py-3 px-3`}>{`Loan Amount`}</Component3279><Component3280 className={`py-3 px-3`}>{`Risk Assessment`}</Component3280><Component3281 className={`py-3 px-3`}>{`Stage / Status`}</Component3281><Component3282 className={`py-3 px-3`}>{`City`}</Component3282><Component3283 className={`py-3 px-3 text-right`}>{`Actions`}</Component3283></Component3284></Component3285><Component3317 className={`divide-y divide-[#EBE4D8] text-[12px]`}>{fe ? <Component3296><Component3295 colSpan={8} className={`py-12 px-4 text-center bg-white`}><Component3294 className={`flex flex-col items-center justify-center max-w-sm mx-auto`}><Component3289 className={`w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#EA580C] mb-3 shadow-xs`}><Component3288 className={`w-5 h-5 animate-spin`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3286 cx={`12`} cy={`12`} r={`10`} stroke={`currentColor`} strokeOpacity={`0.25`} /><Component3287 d={`M12 2a10 10 0 0 1 10 10`} stroke={`currentColor`} /></Component3288></Component3289><Component3290 className={`text-[13px] font-bold text-stone-800`}>{`Loading Applications Queue...`}</Component3290><Component3291 className={`text-[11px] font-medium text-stone-500 mt-0.5`}>{`Retrieving pending cases awaiting fraud verification`}</Component3291><Component3293 className={`w-44 h-1.5 bg-stone-100 rounded-full overflow-hidden mt-3 relative`}><Component3292 className={`h-full bg-gradient-to-r from-[#EA580C] to-[#059669] rounded-full animate-progress-indeterminate`} /></Component3293></Component3294></Component3295></Component3296> : He.length > 0 ? He.map(e => <Component3314 onClick={() => Ue(e)} className={`hover:bg-[#FAF7F2] transition-colors group cursor-pointer`} key={e.id}><Component3297 className={`py-3 px-3 font-bold mono text-[#EA580C]`}>{e.leadId || e.id}</Component3297><Component3301 className={`py-3 px-3 font-bold text-stone-900`}><Component3298>{e.name}</Component3298>{e.isReloan && <Component3300 className={`mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black text-teal-700 bg-teal-50 border border-teal-200 shadow-2xs`}><Component3299 className={`w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse`} />{`Repeat Customer • Cycle #${e.cycleNumber || 2}`}</Component3300>}</Component3301><Component3302 className={`py-3 px-3 font-semibold mono text-stone-600`}>{e.pan}</Component3302><Component3303 className={`py-3 px-3 font-black mono text-stone-900`}>{e.amount}</Component3303><Component3305 className={`py-3 px-3`}><Component3304 className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold mono`} style={{
                        color: e.risk === `CRITICAL` ? `#991B1B` : e.risk === `HIGH` ? `#C2410C` : e.risk === `MEDIUM` ? `#92400E` : `#065F46`,
                        background: e.risk === `CRITICAL` ? `#FEF2F2` : e.risk === `HIGH` ? `#FFF7ED` : e.risk === `MEDIUM` ? `#FFFBEB` : `#ECFDF5`,
                        border: `1px solid ${e.risk === `CRITICAL` ? `#FECACA` : e.risk === `HIGH` ? `#FFEDD5` : e.risk === `MEDIUM` ? `#FDE68A` : `#A7F3D0`}`
                      }}>{e.risk}</Component3304></Component3305><Component3306 className={`py-3 px-3`}>{bB(e.status)}</Component3306><Component3307 className={`py-3 px-3 font-medium text-stone-600`}>{e.city}</Component3307><Component3313 className={`py-3 px-3 text-right`} onClick={e => e.stopPropagation()}><Component3312 onClick={() => Ue(e)} className={`px-3.5 py-1.5 rounded-xl text-[12px] font-extrabold text-white bg-[#0D9488] hover:bg-[#0F766E] shadow-sm transition-all cursor-pointer inline-flex items-center gap-1.5`} style={{
                        backgroundColor: `#0D9488`,
                        color: `#FFFFFF`,
                        minWidth: `72px`,
                        justifyContent: `center`
                      }}><Component3310 width={`13`} height={`13`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3308 d={`M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z`} /><Component3309 cx={`12`} cy={`12`} r={`3`} /></Component3310><Component3311>{`View`}</Component3311></Component3312></Component3313></Component3314>) : <Component3316><Component3315 colSpan={8} className={`py-8 text-center text-stone-500 font-medium`}>{`No applications in this queue.`}</Component3315></Component3316>}</Component3317></Component3318></Component3319></Component3320>}{r === `approved` && <Component3399 className={`creamy-card rounded-2xl p-5 animate-fade-in space-y-5`}><Component3333 className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EBE4D8]`}><Component3325><Component3323 className={`text-[18px] font-black text-stone-900 flex items-center gap-2.5`}><Component3321>{`Approved Loan Clearances`}</Component3321><Component3322 className={`text-[12px] mono font-extrabold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]`}>{I?.tabCounts?.approved ?? oe.length}{` Cleared Files`}</Component3322></Component3323><Component3324 className={`text-[12px] font-medium text-stone-600 mt-0.5`}>{`Credit approved files queued for sanction & disbursement and banking treasury release`}</Component3324></Component3325><Component3332 className={`flex items-center gap-2`}><Component3331 onClick={() => Re(`Exporting clearance ledger to CSV...`)} className={`px-3.5 py-1.5 rounded-xl text-[12px] font-bold text-stone-800 bg-[#F4EFE6] border border-[#DECFC0] hover:bg-[#EAE2D5] cursor-pointer inline-flex items-center gap-1.5 shadow-2xs`}><Component3329 width={`13`} height={`13`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.4`}><Component3326 d={`M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4`} /><Component3327 points={`7 10 12 15 17 10`} /><Component3328 x1={`12`} y1={`15`} x2={`12`} y2={`3`} /></Component3329><Component3330>{`Export Ledger`}</Component3330></Component3331></Component3332></Component3333><Component3347 className={`grid grid-cols-2 lg:grid-cols-4 gap-3`}><Component3336 className={`p-3.5 rounded-xl bg-white border border-[#EBE4D8] shadow-2xs`}><Component3334 className={`text-[10px] uppercase font-extrabold text-stone-500 tracking-wider`}>{`TOTAL SANCTIONED`}</Component3334><Component3335 className={`text-[20px] font-black mono text-stone-900 mt-1`}>{`₹`}{oe.reduce((e, t) => e + (parseInt(String(t.amount).replace(/[^0-9]/g, ``)) || 0), 0).toLocaleString(`en-IN`)}</Component3335></Component3336><Component3339 className={`p-3.5 rounded-xl bg-white border border-[#EBE4D8] shadow-2xs`}><Component3337 className={`text-[10px] uppercase font-extrabold text-stone-500 tracking-wider`}>{`FILES CLEARED`}</Component3337><Component3338 className={`text-[20px] font-black text-[#059669] mt-1`}>{oe.length}{` Cases`}</Component3338></Component3339><Component3342 className={`p-3.5 rounded-xl bg-white border border-[#EBE4D8] shadow-2xs`}><Component3340 className={`text-[10px] uppercase font-extrabold text-stone-500 tracking-wider`}>{`AVG CLEARANCE TICKET`}</Component3340><Component3341 className={`text-[20px] font-black mono text-stone-900 mt-1`}>{`₹`}{oe.length > 0 ? Math.round(oe.reduce((e, t) => e + (parseInt(String(t.amount).replace(/[^0-9]/g, ``)) || 0), 0) / oe.length).toLocaleString(`en-IN`) : `0`}</Component3341></Component3342><Component3346 className={`p-3.5 rounded-xl bg-white border border-[#EBE4D8] shadow-2xs`}><Component3343 className={`text-[10px] uppercase font-extrabold text-stone-500 tracking-wider`}>{`TREASURY STATUS`}</Component3343><Component3345 className={`text-[14px] font-black text-[#1E3A8A] mt-1.5 flex items-center gap-1.5`}><Component3344 className={`w-2 h-2 rounded-full bg-[#2563EB] animate-pulse`} />{`Ready for Disbursal`}</Component3345></Component3346></Component3347><Component3398 className={`overflow-x-auto rounded-xl border border-[#EBE4D8] bg-white shadow-2xs`}><Component3397 className={`w-full text-left border-collapse text-[12px]`}><Component3357><Component3356 className={`border-b border-[#EBE4D8] text-[11px] font-extrabold text-stone-500 uppercase bg-[#FAF7F2]`}><Component3348 className={`py-3 px-3.5`}>{`Ref ID`}</Component3348><Component3349 className={`py-3 px-3.5`}>{`Applicant & PAN`}</Component3349><Component3350 className={`py-3 px-3.5`}>{`Sanctioned Amount`}</Component3350><Component3351 className={`py-3 px-3.5`}>{`Clearance Status`}</Component3351><Component3352 className={`py-3 px-3.5`}>{`Banking Destination`}</Component3352><Component3353 className={`py-3 px-3.5`}>{`Clearing Officer`}</Component3353><Component3354 className={`py-3 px-3.5`}>{`Sanction Timestamp`}</Component3354><Component3355 className={`py-3 px-3.5 text-right`}>{`Action`}</Component3355></Component3356></Component3357><Component3396 className={`divide-y divide-[#EBE4D8]`}>{fe ? <Component3368><Component3367 colSpan={8} className={`py-12 px-4 text-center bg-white`}><Component3366 className={`flex flex-col items-center justify-center max-w-sm mx-auto`}><Component3361 className={`w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#059669] mb-3 shadow-xs`}><Component3360 className={`w-5 h-5 animate-spin`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3358 cx={`12`} cy={`12`} r={`10`} stroke={`currentColor`} strokeOpacity={`0.25`} /><Component3359 d={`M12 2a10 10 0 0 1 10 10`} stroke={`currentColor`} /></Component3360></Component3361><Component3362 className={`text-[13px] font-bold text-stone-800`}>{`Loading Approved Cases...`}</Component3362><Component3363 className={`text-[11px] font-medium text-stone-500 mt-0.5`}>{`Fetching verified clearance records & banking destinations`}</Component3363><Component3365 className={`w-44 h-1.5 bg-stone-100 rounded-full overflow-hidden mt-3 relative`}><Component3364 className={`h-full bg-gradient-to-r from-[#059669] to-[#2563EB] rounded-full animate-progress-indeterminate`} /></Component3365></Component3366></Component3367></Component3368> : oe.length > 0 ? oe.map(e => <Component3393 onClick={() => Ue(e)} className={`hover:bg-[#FAF7F2] transition-colors cursor-pointer group`} key={e.id}><Component3370 className={`py-3.5 px-3.5 font-bold mono text-[#1E3A8A]`}><Component3369 className={`px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE]`}>{e.id}</Component3369></Component3370><Component3378 className={`py-3.5 px-3.5`}><Component3374 className={`flex items-center gap-2 flex-wrap`}><Component3371 className={`font-extrabold text-stone-900 group-hover:text-[#EA580C] transition-colors`}>{e.name}</Component3371>{e.isReloan && <Component3373 className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-black text-teal-700 bg-teal-50 border border-teal-200`}><Component3372 className={`w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse`} />{`Repeat Customer • Cycle #${e.cycleNumber || 2}`}</Component3373>}</Component3374><Component3377 className={`flex items-center gap-1.5 text-[11px] text-stone-500 mt-0.5`}><Component3375 className={`mono font-semibold`}>{e.pan && e.pan !== `—` ? e.pan : `PAN Verified`}</Component3375>{e.city && e.city !== `—` && <Component3376>{`• `}{e.city}</Component3376>}</Component3377></Component3378><Component3380 className={`py-3.5 px-3.5`}><Component3379 className={`text-[14px] font-black mono text-stone-900`}>{e.amount}</Component3379></Component3380><Component3381 className={`py-3.5 px-3.5`}>{bB(e.status)}</Component3381><Component3384 className={`py-3.5 px-3.5 text-stone-600`}><Component3382 className={`font-bold text-stone-800`}>{e.bankName && e.bankName !== `—` ? e.bankName : `Primary Bank`}</Component3382><Component3383 className={`text-[11px] mono text-stone-500`}>{e.accountNo && e.accountNo !== `—` ? e.accountNo : `A/C Verified`}</Component3383></Component3384><Component3385 className={`py-3.5 px-3.5 font-medium text-stone-600`}>{e.owner || e.analyst || `Credit Officer`}</Component3385><Component3386 className={`py-3.5 px-3.5 font-medium text-stone-500`}>{e.date || e.approvedAt || `—`}</Component3386><Component3392 className={`py-3.5 px-3.5 text-right`} onClick={e => e.stopPropagation()}><Component3391 onClick={() => Ue(e)} className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-[#065F46] bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] shadow-2xs transition-all cursor-pointer inline-flex items-center gap-1.5`}><Component3389 width={`12`} height={`12`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3387 d={`M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z`} /><Component3388 cx={`12`} cy={`12`} r={`3`} /></Component3389><Component3390>{`View Dossier`}</Component3390></Component3391></Component3392></Component3393>) : <Component3395><Component3394 colSpan={8} className={`py-10 text-center text-stone-500 font-medium`}>{`No approved loan clearances found in the queue.`}</Component3394></Component3395>}</Component3396></Component3397></Component3398></Component3399>}{r === `disbursed` && <Component3450 className={`creamy-card rounded-2xl p-5 animate-fade-in`}><Component3404 className={`flex items-center justify-between mb-5 pb-4 border-b border-[#EBE4D8]`}><Component3402><Component3400 className={`text-[16px] font-extrabold text-stone-900`}>{`Disbursed Portfolio (`}{I?.tabCounts?.disbursed ?? oe.length}{`)`}</Component3400><Component3401 className={`text-[12px] font-medium text-stone-600`}>{`Active disbursed loan accounts with verified bank transfer UTR`}</Component3401></Component3402><Component3403 className={`text-[12px] font-bold text-[#059669] bg-[#ECFDF5] px-3 py-1 rounded-xl border border-[#A7F3D0]`}>{`Total Disbursed: ₹`}{oe.reduce((e, t) => e + (parseInt(String(t.amount).replace(/[^0-9]/g, ``)) || 0), 0).toLocaleString(`en-IN`)}</Component3403></Component3404><Component3449 className={`overflow-x-auto`}><Component3448 className={`w-full text-left border-collapse text-[12px]`}><Component3414><Component3413 className={`border-b border-[#EBE4D8] text-[11px] font-extrabold text-stone-500 uppercase bg-[#FAF7F2]`}><Component3405 className={`py-3 px-3`}>{`Ref ID`}</Component3405><Component3406 className={`py-3 px-3`}>{`Applicant Name`}</Component3406><Component3407 className={`py-3 px-3`}>{`Banking Account`}</Component3407><Component3408 className={`py-3 px-3`}>{`Disbursed Amount`}</Component3408><Component3409 className={`py-3 px-3`}>{`Banking UTR Reference`}</Component3409><Component3410 className={`py-3 px-3`}>{`Timestamp`}</Component3410><Component3411 className={`py-3 px-3 text-center`}>{`Gateway Status`}</Component3411><Component3412 className={`py-3 px-3 text-right`}>{`Action`}</Component3412></Component3413></Component3414><Component3447 className={`divide-y divide-[#EBE4D8]`}>{fe ? <Component3425><Component3424 colSpan={8} className={`py-12 px-4 text-center bg-white`}><Component3423 className={`flex flex-col items-center justify-center max-w-sm mx-auto`}><Component3418 className={`w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#2563EB] mb-3 shadow-xs`}><Component3417 className={`w-5 h-5 animate-spin`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3415 cx={`12`} cy={`12`} r={`10`} stroke={`currentColor`} strokeOpacity={`0.25`} /><Component3416 d={`M12 2a10 10 0 0 1 10 10`} stroke={`currentColor`} /></Component3417></Component3418><Component3419 className={`text-[13px] font-bold text-stone-800`}>{`Loading Disbursed Portfolio...`}</Component3419><Component3420 className={`text-[11px] font-medium text-stone-500 mt-0.5`}>{`Fetching settlement history & bank transfer UTRs`}</Component3420><Component3422 className={`w-44 h-1.5 bg-stone-100 rounded-full overflow-hidden mt-3 relative`}><Component3421 className={`h-full bg-gradient-to-r from-[#2563EB] to-[#059669] rounded-full animate-progress-indeterminate`} /></Component3422></Component3423></Component3424></Component3425> : oe.length > 0 ? oe.map(e => <Component3444 onClick={() => Ue(e)} className={`hover:bg-[#FAF7F2] transition-colors cursor-pointer group`} key={e.id}><Component3427 className={`py-3 px-3 font-bold mono text-[#1E3A8A]`}><Component3426 className={`px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE]`}>{e.id}</Component3426></Component3427><Component3431 className={`py-3 px-3 font-bold text-stone-900 group-hover:text-[#EA580C] transition-colors`}><Component3428>{e.name}</Component3428>{e.isReloan && <Component3430 className={`mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black text-teal-700 bg-teal-50 border border-teal-200 shadow-2xs`}><Component3429 className={`w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse`} />{`Repeat Customer • Cycle #${e.cycleNumber || 2}`}</Component3430>}</Component3431><Component3432 className={`py-3 px-3 font-medium text-stone-600`}>{e.bank ? e.bank : e.bankName ? `${e.bankName} ${e.accountNo || ``}`.trim() : `—`}</Component3432><Component3433 className={`py-3 px-3 font-black mono text-stone-900`}>{e.amount}</Component3433><Component3434 className={`py-3 px-3 mono font-semibold text-stone-500`}>{e.utr || e.leadRef || `—`}</Component3434><Component3435 className={`py-3 px-3 font-medium text-stone-500`}>{e.time || e.date || `—`}</Component3435><Component3437 className={`py-3 px-3 text-center`}><Component3436 className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]`}>{`✓ `}{e.status || `—`}</Component3436></Component3437><Component3443 className={`py-3 px-3 text-right`} onClick={e => e.stopPropagation()}><Component3442 onClick={() => Ue(e)} className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-[#1E3A8A] bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] shadow-2xs transition-all cursor-pointer inline-flex items-center gap-1.5`}><Component3440 width={`12`} height={`12`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3438 d={`M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z`} /><Component3439 cx={`12`} cy={`12`} r={`3`} /></Component3440><Component3441>{`View Dossier`}</Component3441></Component3442></Component3443></Component3444>) : <Component3446><Component3445 colSpan={8} className={`py-8 text-center text-stone-500 font-medium`}>{`No disbursed loans recorded.`}</Component3445></Component3446>}</Component3447></Component3448></Component3449></Component3450>}{r === `rejected` && <Component3483 className={`creamy-card rounded-2xl p-5 animate-fade-in`}><Component3456 className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-[#EBE4D8]`}><Component3453><Component3451 className={`text-[16px] font-extrabold text-[#991B1B]`}>{`Credit Rejections & Closed Cases (`}{I?.tabCounts?.rejected ?? oe.length}{`)`}</Component3451><Component3452 className={`text-[12px] font-medium text-stone-600`}>{`Leads rejected during credit appraisal & underwriting`}</Component3452></Component3453><Component3455 className={`text-[11px] font-extrabold px-3 py-1 rounded-xl bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] inline-flex items-center gap-1.5 self-start sm:self-auto`}><Component3454 className={`w-1.5 h-1.5 rounded-full bg-[#DC2626]`} />{`Credit Rejection Registry Active`}</Component3455></Component3456>{fe ? <Component3466 className={`text-center py-12 bg-white rounded-xl border border-[#FECACA]`}><Component3465 className={`flex flex-col items-center justify-center max-w-sm mx-auto`}><Component3460 className={`w-10 h-10 rounded-xl bg-red-50 border border-red-200 flex items-center justify-center text-[#DC2626] mb-3 shadow-xs`}><Component3459 className={`w-5 h-5 animate-spin`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3457 cx={`12`} cy={`12`} r={`10`} stroke={`currentColor`} strokeOpacity={`0.25`} /><Component3458 d={`M12 2a10 10 0 0 1 10 10`} stroke={`currentColor`} /></Component3459></Component3460><Component3461 className={`text-[13px] font-bold text-stone-800`}>{`Loading Rejection & Fraud Registry...`}</Component3461><Component3462 className={`text-[11px] font-medium text-stone-500 mt-0.5`}>{`Fetching adverse findings & officer rejection notes`}</Component3462><Component3464 className={`w-44 h-1.5 bg-stone-100 rounded-full overflow-hidden mt-3 relative`}><Component3463 className={`h-full bg-gradient-to-r from-[#DC2626] to-[#EA580C] rounded-full animate-progress-indeterminate`} /></Component3464></Component3465></Component3466> : oe.length > 0 ? <Component3479 className={`space-y-3`}>{oe.map(e => {
                let t = e.rejectionReason || e.reason || `—`;
                try {
                  if (typeof t == `string` && t.startsWith(`[`)) {
                    let e = JSON.parse(t);
                    if (Array.isArray(e) && e.length > 0) {
                      t = e.join(`, `);
                    }
                  }
                } catch {}
                const Component3467 = `span`;
                const Component3468 = `span`;
                const Component3469 = `span`;
                const Component3470 = `div`;
                const Component3471 = `span`;
                const Component3472 = `span`;
                const Component3473 = `div`;
                const Component3474 = `div`;
                const Component3475 = `span`;
                const Component3476 = `button`;
                const Component3477 = `div`;
                const Component3478 = `div`;
                return <Component3478 onClick={() => Ue(e)} className={`p-4 rounded-xl bg-white border border-[#FECACA] hover:border-[#F87171] flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs hover:shadow-sm transition-all cursor-pointer group`} key={e.id}><Component3474 className={`space-y-1`}><Component3470 className={`flex items-center gap-2 mb-1 flex-wrap`}><Component3467 className={`text-[14px] font-extrabold text-stone-900 group-hover:text-[#EA580C] transition-colors`}>{e.name}</Component3467><Component3468 className={`text-[11px] mono font-bold text-stone-600`}>{e.id}</Component3468>{bB(e.status)}{e.rejectedBy && <Component3469 className={`text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#FAF7F2] text-stone-600 border border-[#EBE4D8]`}>{`By: `}{e.rejectedBy.replace(`Credit Manager: `, ``)}</Component3469>}</Component3470><Component3473 className={`mt-1 flex items-start gap-1.5 text-[12px] font-medium text-stone-700`}><Component3471 className={`px-2 py-0.5 rounded bg-red-50 text-[#991B1B] font-extrabold border border-red-200 text-[11px] flex-none`}>{`Reason:`}</Component3471><Component3472 className={`font-bold text-stone-900 line-clamp-2`}>{t}</Component3472></Component3473></Component3474><Component3477 className={`flex items-center gap-4 flex-none self-end md:self-center`}><Component3475 className={`text-[14px] font-black mono text-stone-900`}>{e.amount}</Component3475><Component3476 onClick={t => {
                      t.stopPropagation();
                      Ue(e);
                    }} className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold text-stone-700 bg-[#FAF7F2] hover:bg-[#F4EFE6] border border-[#DECFC0] shadow-2xs transition-all cursor-pointer`}>{`View File`}</Component3476></Component3477></Component3478>;
              })}</Component3479> : <Component3482 className={`text-center py-12 bg-white rounded-xl border border-[#EBE4D8]`}><Component3480 className={`text-[14px] font-bold text-stone-700`}>{`No Rejected / Closed Cases`}</Component3480><Component3481 className={`text-[12px] text-stone-500 mt-1`}>{`There are no flagged or rejected records in this queue.`}</Component3481></Component3482>}</Component3483>}{r === `reports` && <Component3543 className={`creamy-card rounded-2xl p-5 animate-fade-in space-y-5`}><Component3487 className={`flex items-center justify-between pb-4 border-b border-[#EBE4D8]`}><Component3486><Component3484 className={`text-[16px] font-extrabold text-stone-900`}>{`MIS & Risk Intelligence Reports`}</Component3484><Component3485 className={`text-[12px] font-medium text-stone-600`}>{`Downloadable statutory & operational compliance records`}</Component3485></Component3486></Component3487><Component3494 className={`grid grid-cols-1 md:grid-cols-3 gap-4`}>{[{
                title: `Monthly Credit Underwriting MIS`,
                size: `2.4 MB`,
                type: `XLSX`,
                desc: `Detailed breakdown of cases with geo-tagging & IP telemetry`
              }, {
                title: `Fraud Typology & Pattern Summary`,
                size: `1.1 MB`,
                type: `PDF`,
                desc: `Executive risk review on synthetic ID surges and device clusters`
              }, {
                title: `SLA Turnaround (TAT) Benchmark`,
                size: `850 KB`,
                type: `CSV`,
                desc: `Analyst turnaround breakdown vs RBI regulatory requirements`
              }].map(e => <Component3493 className={`p-4 rounded-xl bg-white border border-[#EBE4D8] flex flex-col justify-between`} key={e.title}><Component3491><Component3488 className={`text-[10px] font-extrabold mono px-2 py-0.5 rounded bg-[#F4EFE6] text-stone-800 border border-[#DECFC0]`}>{e.type}{` • `}{e.size}</Component3488><Component3489 className={`text-[14px] font-bold text-stone-900 mt-2`}>{e.title}</Component3489><Component3490 className={`text-[11px] font-medium text-stone-600 mt-1`}>{e.desc}</Component3490></Component3491><Component3492 onClick={() => Re(`Downloading ${e.title}...`)} className={`mt-4 w-full py-2 rounded-xl text-[12px] font-bold text-[#1E3A8A] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#1E3A8A] hover:text-white transition-all cursor-pointer`}>{`Download File`}</Component3492></Component3493>)}</Component3494><Component3542 className={`p-5 rounded-2xl bg-white border border-[#DECFC0] shadow-xs space-y-4`}><Component3510 className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#EBE4D8]`}><Component3500><Component3498 className={`flex items-center gap-2`}><Component3495 className={`w-2.5 h-2.5 rounded-full bg-[#059669] animate-pulse`} /><Component3496 className={`text-[15px] font-black text-stone-900`}>{`Live User Click Stream & Activity Audit Log`}</Component3496><Component3497 className={`text-[10px] font-black px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#1E3A8A] border border-[#BFDBFE] mono`}>{`fcu_click_logs`}</Component3497></Component3498><Component3499 className={`text-[12px] text-stone-500 font-medium mt-0.5`}>{`Recording every single click, tab switch, decision action, and session event across the website in real time.`}</Component3499></Component3500><Component3509 className={`flex items-center gap-2 flex-wrap`}><Component3502 className={`flex items-center gap-1 bg-[#FAF7F2] p-1 rounded-xl border border-[#EBE4D8] text-[11px] font-bold`}>{[`ALL`, `CLICK`, `LOGIN`, `LOGOUT`, `AUTO_LOGOUT_10MIN`].map(e => <Component3501 onClick={() => Pe(e)} className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${V === e ? `bg-[#EA580C] text-white shadow-2xs` : `text-stone-600 hover:text-stone-900 hover:bg-white`}`} key={e}>{e === `ALL` ? `All Events` : e}</Component3501>)}</Component3502><Component3508 onClick={Le} disabled={Me} className={`px-3 py-1.5 rounded-xl text-[12px] font-bold text-stone-700 bg-white border border-[#EBE4D8] hover:bg-[#FAF7F2] inline-flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50`}><Component3506 width={`12`} height={`12`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`} className={Me ? `animate-spin` : ``}><Component3503 points={`23 4 23 10 17 10`} /><Component3504 points={`1 20 1 14 7 14`} /><Component3505 d={`M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15`} /></Component3506><Component3507>{`Refresh`}</Component3507></Component3508></Component3509></Component3510><Component3541 className={`overflow-x-auto`}><Component3540 className={`w-full text-left border-collapse text-[12px]`}><Component3519><Component3518 className={`border-b border-[#EBE4D8] text-[11px] font-extrabold text-stone-500 uppercase bg-[#FAF7F2]`}><Component3511 className={`py-2.5 px-3`}>{`Timestamp`}</Component3511><Component3512 className={`py-2.5 px-3`}>{`Officer / User`}</Component3512><Component3513 className={`py-2.5 px-3`}>{`Event Type`}</Component3513><Component3514 className={`py-2.5 px-3`}>{`Clicked Element / Target`}</Component3514><Component3515 className={`py-2.5 px-3`}>{`Section / Page`}</Component3515><Component3516 className={`py-2.5 px-3`}>{`Telemetry Details`}</Component3516><Component3517 className={`py-2.5 px-3 text-right`}>{`Client IP`}</Component3517></Component3518></Component3519><Component3539 className={`divide-y divide-[#EBE4D8]`}>{Me && Ae.length === 0 ? <Component3521><Component3520 colSpan={7} className={`py-8 text-center text-stone-500 font-medium`}>{`Loading click stream audit records...`}</Component3520></Component3521> : Ae.length > 0 ? Ae.map(e => {
                      let t = `bg-blue-50 text-blue-700 border-blue-200`;
                      if (e.event_type === `LOGIN`) {
                        t = `bg-emerald-50 text-emerald-700 border-emerald-200`;
                      }
                      if (e.event_type === `LOGOUT`) {
                        t = `bg-stone-100 text-stone-700 border-stone-300`;
                      }
                      if (e.event_type === `AUTO_LOGOUT_10MIN`) {
                        t = `bg-amber-100 text-amber-900 border-amber-300`;
                      }
                      let n = e.created_at ? new Date(e.created_at).toLocaleTimeString(`en-IN`, {
                        hour: `2-digit`,
                        minute: `2-digit`,
                        second: `2-digit`
                      }) : `—`;
                      const Component3522 = `td`;
                      const Component3523 = `span`;
                      const Component3524 = `span`;
                      const Component3525 = `td`;
                      const Component3526 = `span`;
                      const Component3527 = `td`;
                      const Component3528 = `span`;
                      const Component3529 = `span`;
                      const Component3530 = `div`;
                      const Component3531 = `td`;
                      const Component3532 = `span`;
                      const Component3533 = `td`;
                      const Component3534 = `td`;
                      const Component3535 = `td`;
                      const Component3536 = `tr`;
                      return <Component3536 className={`hover:bg-[#FAF7F2]`} key={e.id}><Component3522 className={`py-2 px-3 mono text-stone-500 font-bold whitespace-nowrap`}>{n}</Component3522><Component3525 className={`py-2 px-3 whitespace-nowrap`}><Component3523 className={`font-extrabold text-stone-900 block`}>{e.user_name || `Guest / Pre-login`}</Component3523><Component3524 className={`text-[10px] text-stone-400 block`}>{e.user_role || `—`}</Component3524></Component3525><Component3527 className={`py-2 px-3 whitespace-nowrap`}><Component3526 className={`px-2 py-0.5 rounded text-[10px] font-black border uppercase tracking-wider ${t}`}>{e.event_type}</Component3526></Component3527><Component3531 className={`py-2 px-3`}><Component3530 className={`flex items-center gap-1.5`}>{e.target_tag && <Component3528 className={`text-[9px] mono font-black px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200`}>{`<`}{e.target_tag}{`>`}</Component3528>}<Component3529 className={`font-bold text-stone-900 max-w-[220px] truncate`} title={e.target_text}>{e.target_text || `—`}</Component3529></Component3530></Component3531><Component3533 className={`py-2 px-3 whitespace-nowrap`}><Component3532 className={`px-2 py-0.5 rounded-md bg-[#FAF7F2] text-stone-700 border border-[#EBE4D8] font-bold text-[11px]`}>{e.section || e.page_url || `/`}</Component3532></Component3533><Component3534 className={`py-2 px-3 text-[11px] text-stone-500 font-medium max-w-[200px] truncate`} title={typeof e.details == `string` ? e.details : JSON.stringify(e.details)}>{typeof e.details == `string` ? e.details : e.details ? JSON.stringify(e.details) : `—`}</Component3534><Component3535 className={`py-2 px-3 text-right mono text-stone-400 text-[11px] whitespace-nowrap`}>{e.ip_address || `127.0.0.1`}</Component3535></Component3536>;
                    }) : <Component3538><Component3537 colSpan={7} className={`py-8 text-center text-stone-500 font-medium`}>{`No click records found for this filter.`}</Component3537></Component3538>}</Component3539></Component3540></Component3541></Component3542></Component3543>}{r === `credit` && <Component3638 className={`creamy-card rounded-2xl p-5 animate-fade-in space-y-5`}><Component3557 className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EBE4D8]`}><Component3549><Component3546 className={`text-[18px] font-black text-stone-900 flex items-center gap-2.5`}><Component3544>{`Credit Team Queue`}</Component3544><Component3545 className={`text-[12px] mono font-extrabold px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]`}>{I?.tabCounts?.creditTeam ?? oe.length}{` Sent to Credit`}</Component3545></Component3546><Component3548 className={`text-[12px] font-medium text-stone-600 mt-0.5`}>{`Leads received from RM Team for Credit Underwriting (Status: `}<Component3547>{`SENT_TO_CREDIT`}</Component3547>{`)`}</Component3548></Component3549><Component3556 className={`flex items-center gap-2 flex-wrap`}><Component3555 onClick={() => Re(`Syncing Credit Team referred leads directly from DB...`)} className={`px-3 py-1.5 rounded-xl text-[12px] font-bold text-stone-700 bg-white border border-[#EBE4D8] hover:bg-[#FAF7F2] cursor-pointer inline-flex items-center gap-1.5 shadow-2xs`}><Component3553 width={`13`} height={`13`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.4`}><Component3550 points={`23 4 23 10 17 10`} /><Component3551 points={`1 20 1 14 7 14`} /><Component3552 d={`M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15`} /></Component3553><Component3554>{`Sync Pipeline`}</Component3554></Component3555></Component3556></Component3557><Component3571 className={`grid grid-cols-2 lg:grid-cols-4 gap-3`}><Component3560 className={`p-3.5 rounded-xl bg-white border border-[#EBE4D8] shadow-2xs`}><Component3558 className={`text-[10px] uppercase font-extrabold text-stone-500 tracking-wider`}>{`TOTAL REFERRED VALUE`}</Component3558><Component3559 className={`text-[20px] font-black mono text-stone-900 mt-1`}>{`₹`}{oe.reduce((e, t) => e + (parseInt(String(t.amount).replace(/[^0-9]/g, ``)) || 0), 0).toLocaleString(`en-IN`)}</Component3559></Component3560><Component3563 className={`p-3.5 rounded-xl bg-white border border-[#EBE4D8] shadow-2xs`}><Component3561 className={`text-[10px] uppercase font-extrabold text-stone-500 tracking-wider`}>{`RECEIVED FROM RM (CREDIT QUEUE)`}</Component3561><Component3562 className={`text-[20px] font-black text-[#1D4ED8] mt-1`}>{oe.length}{` Files`}</Component3562></Component3563><Component3566 className={`p-3.5 rounded-xl bg-white border border-[#EBE4D8] shadow-2xs`}><Component3564 className={`text-[10px] uppercase font-extrabold text-stone-500 tracking-wider`}>{`HIGH PRIORITY CASES`}</Component3564><Component3565 className={`text-[20px] font-black text-[#C2410C] mt-1`}>{oe.filter(e => e.priority === `HIGH` || e.priority === `URGENT`).length}{` Files`}</Component3565></Component3566><Component3570 className={`p-3.5 rounded-xl bg-white border border-[#EBE4D8] shadow-2xs`}><Component3567 className={`text-[10px] uppercase font-extrabold text-stone-500 tracking-wider`}>{`QUEUE STATUS`}</Component3567><Component3569 className={`text-[14px] font-black text-[#1D4ED8] mt-1.5 flex items-center gap-1.5`}><Component3568 className={`w-2 h-2 rounded-full bg-[#059669] animate-pulse`} />{`Forwarded to Credit`}</Component3569></Component3570></Component3571><Component3623 className={`overflow-x-auto rounded-xl border border-[#EBE4D8] bg-white shadow-2xs`}><Component3622 className={`w-full text-left border-collapse text-[12px]`}><Component3581><Component3580 className={`border-b border-[#EBE4D8] text-[11px] font-extrabold text-stone-500 uppercase bg-[#FAF7F2]`}><Component3572 className={`py-3 px-3.5`}>{`Lead Ref`}</Component3572><Component3573 className={`py-3 px-3.5`}>{`Applicant Name & Contact`}</Component3573><Component3574 className={`py-3 px-3.5`}>{`Requested Amount`}</Component3574><Component3575 className={`py-3 px-3.5`}>{`Current Status`}</Component3575><Component3576 className={`py-3 px-3.5`}>{`PAN & Aadhaar`}</Component3576><Component3577 className={`py-3 px-3.5`}>{`Banking & Employer`}</Component3577><Component3578 className={`py-3 px-3.5`}>{`Referred Date`}</Component3578><Component3579 className={`py-3 px-3.5 text-right`}>{`Action`}</Component3579></Component3580></Component3581><Component3621 className={`divide-y divide-[#EBE4D8]`}>{fe ? <Component3592><Component3591 colSpan={8} className={`py-12 px-4 text-center bg-white`}><Component3590 className={`flex flex-col items-center justify-center max-w-sm mx-auto`}><Component3585 className={`w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#15803D] mb-3 shadow-xs`}><Component3584 className={`w-5 h-5 animate-spin`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component3582 cx={`12`} cy={`12`} r={`10`} stroke={`currentColor`} strokeOpacity={`0.25`} /><Component3583 d={`M12 2a10 10 0 0 1 10 10`} stroke={`currentColor`} /></Component3584></Component3585><Component3586 className={`text-[13px] font-bold text-stone-800`}>{`Loading Credit Team Pipeline...`}</Component3586><Component3587 className={`text-[11px] font-medium text-stone-500 mt-0.5`}>{`Synchronizing forwarded underwriting files directly from DB`}</Component3587><Component3589 className={`w-44 h-1.5 bg-stone-100 rounded-full overflow-hidden mt-3 relative`}><Component3588 className={`h-full bg-gradient-to-r from-[#15803D] to-[#059669] rounded-full animate-progress-indeterminate`} /></Component3589></Component3590></Component3591></Component3592> : oe.length > 0 ? oe.map(e => <Component3618 onClick={() => Ue(e)} className={`hover:bg-[#FAF7F2] transition-colors cursor-pointer group`} key={e.id}><Component3594 className={`py-3.5 px-3.5 font-bold mono text-[#1E3A8A]`}><Component3593 className={`px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE]`}>{e.id}</Component3593></Component3594><Component3599 className={`py-3.5 px-3.5`}><Component3595 className={`font-extrabold text-stone-900 group-hover:text-[#EA580C] transition-colors`}>{e.name}</Component3595><Component3598 className={`text-[11px] text-stone-500 mt-0.5 flex items-center gap-1.5`}><Component3596>{e.phone}</Component3596>{e.city && e.city !== `—` && <Component3597>{`• `}{e.city}</Component3597>}</Component3598></Component3599><Component3601 className={`py-3.5 px-3.5`}><Component3600 className={`text-[14px] font-black mono text-stone-900`}>{e.amount}</Component3600></Component3601><Component3602 className={`py-3.5 px-3.5`}>{bB(e.status)}</Component3602><Component3605 className={`py-3.5 px-3.5`}><Component3603 className={`mono font-bold text-stone-800`}>{e.pan && e.pan !== `—` ? e.pan : `—`}</Component3603><Component3604 className={`text-[10px] text-stone-500`}>{e.aadhaarNumber && e.aadhaarNumber !== `—` ? e.aadhaarNumber : `Aadhaar on file`}</Component3604></Component3605><Component3608 className={`py-3.5 px-3.5 text-stone-600`}><Component3606 className={`font-bold text-stone-800`}>{e.bankName && e.bankName !== `—` ? e.bankName : `—`}</Component3606><Component3607 className={`text-[11px] text-stone-500 truncate max-w-[150px]`}>{e.employer && e.employer !== `—` ? e.employer : `—`}</Component3607></Component3608><Component3609 className={`py-3.5 px-3.5 font-medium text-stone-500`}>{e.date || `—`}</Component3609><Component3617 className={`py-3.5 px-3.5 text-right`} onClick={e => e.stopPropagation()}>{(() => {
                        let t = (e.rawStatus || e.status || ``).toLowerCase().includes(`sent_to_fcu_by_credit`) || (e.rawStatus || e.status || ``).toLowerCase().includes(`fcu by credit`);
                        const Component3610 = `path`;
                        const Component3611 = `path`;
                        const Component3612 = `path`;
                        const Component3613 = `circle`;
                        const Component3614 = `svg`;
                        const Component3615 = `span`;
                        const Component3616 = `button`;
                        return <Component3616 onClick={() => Ue(e)} className={`px-3.5 py-1.5 rounded-xl text-[11px] font-extrabold text-white bg-[#0D9488] hover:bg-[#0F766E] shadow-sm transition-all cursor-pointer inline-flex items-center gap-1.5`} style={{
                          backgroundColor: `#0D9488`,
                          color: `#FFFFFF`,
                          minWidth: `95px`,
                          justifyContent: `center`
                        }}><Component3614 width={`12`} height={`12`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}>{t ? <A.Fragment><Component3610 d={`M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7`} /><Component3611 d={`M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z`} /></A.Fragment> : <A.Fragment><Component3612 d={`M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z`} /><Component3613 cx={`12`} cy={`12`} r={`3`} /></A.Fragment>}</Component3614><Component3615>{t ? `Review & Edit CAM` : `View Dossier`}</Component3615></Component3616>;
                      })()}</Component3617></Component3618>) : <Component3620><Component3619 colSpan={8} className={`py-10 text-center text-stone-500 font-medium`}>{`No leads currently in the Credit Underwriting Queue.`}</Component3619></Component3620>}</Component3621></Component3622></Component3623><Component3637 className={`pt-2`}><Component3636 className={`group rounded-xl border border-[#EBE4D8] bg-white p-3.5 shadow-2xs`}><Component3626 className={`text-[12px] font-extrabold text-stone-700 cursor-pointer flex items-center justify-between`}><Component3624>{`View Underwriter & Credit Officer Roster (`}{ce.length}{` Officers)`}</Component3624><Component3625 className={`text-[10px] font-bold text-stone-500 group-open:rotate-180 transition-transform`}>{`▼`}</Component3625></Component3626><Component3635 className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mt-3 pt-3 border-t border-[#EBE4D8]`}>{ce.map(e => <Component3634 className={`p-3 rounded-xl bg-[#FAF7F2] border border-[#EBE4D8]`} key={e.name}><Component3631 className={`flex items-center gap-2.5 mb-2`}><Component3627 className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-white text-[11px]`} style={{
                        background: e.color
                      }}>{e.avatar}</Component3627><Component3630><Component3628 className={`text-[12px] font-black text-stone-900`}>{e.name}</Component3628><Component3629 className={`text-[10px] text-stone-500`}>{e.role}</Component3629></Component3630></Component3631><Component3633 className={`text-[10px] font-bold text-stone-600`}>{`Workload: `}<Component3632 className={`mono font-extrabold text-stone-900`}>{e.cleared}{`/`}{e.cases}</Component3632>{` (`}{e.pct}{`%)`}</Component3633></Component3634>)}</Component3635></Component3636></Component3637></Component3638>}</A.Fragment>}</Component3639>{g && <Component3664 className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-fade-in`}><Component3663 className={`creamy-card w-full max-w-2xl rounded-3xl p-6 shadow-2xl border border-[#DECFC0] animate-toast max-h-[90vh] overflow-y-auto`}><Component3647 className={`flex items-start justify-between pb-4 border-b border-[#EBE4D8]`}><Component3645><Component3642 className={`flex items-center gap-2 mb-1`}><Component3640 className={`text-[10px] mono font-extrabold px-2 py-0.5 rounded-md`} style={{
                  color: g.risk === `CRITICAL` ? `#991B1B` : g.risk === `HIGH` ? `#C2410C` : g.risk === `MEDIUM` ? `#92400E` : `#065F46`,
                  background: g.risk === `CRITICAL` ? `#FEF2F2` : g.risk === `HIGH` ? `#FFF7ED` : g.risk === `MEDIUM` ? `#FFFBEB` : `#ECFDF5`,
                  border: `1px solid ${g.risk === `CRITICAL` ? `#FECACA` : g.risk === `HIGH` ? `#FFEDD5` : g.risk === `MEDIUM` ? `#FDE68A` : `#A7F3D0`}`
                }}>{g.risk}{` RISK • SCORE `}{g.score}{`/100`}</Component3640><Component3641 className={`text-[12px] mono font-bold text-stone-500`}>{g.id}</Component3641></Component3642><Component3643 className={`text-[20px] font-black text-stone-900`}>{g.name}</Component3643><Component3644 className={`text-[12px] font-medium text-stone-600`}>{g.city}{` • `}{g.phone}</Component3644></Component3645><Component3646 onClick={() => _(null)} className={`w-8 h-8 rounded-full bg-[#FAF7F2] border border-[#EBE4D8] flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-[#F3EBE0] cursor-pointer`}>{`✕`}</Component3646></Component3647><Component3650 className={`my-4 p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A]`}><Component3648 className={`text-[11px] font-extrabold uppercase text-[#92400E] mb-1`}>{`Trigger Reason`}</Component3648><Component3649 className={`text-[13px] font-bold text-stone-900`}>{g.reason}</Component3649></Component3650><Component3656 className={`my-4`}><Component3651 className={`text-[13px] font-extrabold text-stone-900 mb-2`}>{`Automated Credit Verification Checks`}</Component3651><Component3655 className={`grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]`}>{[{
                label: `Income Tax PAN Registry Check`,
                status: g.checks.panVerified
              }, {
                label: `UIDAI Aadhaar OTP Authentication`,
                status: g.checks.aadhaarOtp
              }, {
                label: `Bank Statement OCR & Cheque Match`,
                status: g.checks.bankOcr
              }, {
                label: `Live Selfie Liveness Match (98%)`,
                status: g.checks.selfieMatch
              }, {
                label: `Geolocation IP & Device Fingerprint`,
                status: g.checks.geoIpCheck
              }].map(e => <Component3654 className={`flex items-center justify-between p-2.5 rounded-xl bg-[#FAF7F2] border border-[#EBE4D8]`} key={e.label}><Component3652 className={`font-semibold text-stone-700`}>{e.label}</Component3652><Component3653 className={`font-black text-[11px] px-2 py-0.5 rounded ${e.status ? `bg-[#ECFDF5] text-[#065F46]` : `bg-[#FEF2F2] text-[#991B1B]`}`}>{e.status ? `✓ PASS` : `✗ FAILED`}</Component3653></Component3654>)}</Component3655></Component3656><Component3662 className={`pt-4 border-t border-[#EBE4D8] flex items-center justify-between gap-3 flex-wrap`}><Component3657 className={`text-[14px] font-black mono text-stone-900`}>{`Loan Request: ₹`}{g.amount.toLocaleString()}</Component3657><Component3661 className={`flex items-center gap-2`}><Component3658 onClick={() => {
                Re(`Physical field verification triggered for ${g.name}`);
                _(null);
              }} className={`px-3.5 py-2 rounded-xl text-[12px] font-bold text-stone-800 bg-[#F4EFE6] border border-[#DECFC0] hover:bg-[#EAE2D5] cursor-pointer`}>{`Request Field Visit`}</Component3658><Component3659 onClick={() => {
                Re(`Device & PAN for ${g.name} added to Blacklist Registry`);
                _(null);
              }} className={`px-3.5 py-2 rounded-xl text-[12px] font-bold text-white bg-[#DC2626] hover:bg-[#B91C1C] cursor-pointer shadow-xs`}>{`Block & Blacklist`}</Component3659><Component3660 onClick={() => {
                Re(`Case cleared by senior analyst. Forwarded to Credit Approval.`);
                _(null);
              }} className={`px-4 py-2 rounded-xl text-[12px] font-bold text-white bg-[#059669] hover:bg-[#047857] cursor-pointer shadow-xs`}>{`Approve Clearance`}</Component3660></Component3661></Component3662></Component3663></Component3664>}{Te !== null && <Component3670 className={`fixed bottom-24 right-6 z-[99999] max-w-sm p-4 bg-amber-500 text-white rounded-2xl shadow-2xl border-2 border-white flex items-start gap-3 animate-bounce`}><Component3665 className={`text-2xl flex-none`}>{`⏱️`}</Component3665><Component3669 className={`space-y-0.5`}><Component3666 className={`font-black text-[13px] tracking-tight`}>{`Session Inactivity Warning`}</Component3666><Component3668 className={`text-[11px] font-semibold text-amber-100 leading-snug`}>{`Auto-logout in `}<Component3667 className={`underline font-black mono text-[13px] bg-black/20 px-1.5 py-0.5 rounded text-white`}>{Te}{`s`}</Component3667>{` due to 10 minutes of inactivity. Click or move cursor to keep session active.`}</Component3668></Component3669></Component3670>}{De && (0, v.createPortal)(<Component3684 className={`fixed inset-0 z-[999999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in`}><Component3683 className={`bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 shadow-2xl border border-[#DECFC0] animate-toast`}><Component3671 className={`w-16 h-16 rounded-2xl bg-amber-100 text-amber-600 text-3xl font-black flex items-center justify-center mx-auto shadow-inner`}>{`⏱️`}</Component3671><Component3674 className={`space-y-1`}><Component3672 className={`text-[18px] font-black text-stone-900`}>{`Session Expired`}</Component3672><Component3673 className={`text-[12px] font-medium text-stone-600`}>{B}</Component3673></Component3674><Component3681 className={`p-3 bg-[#FAF7F2] rounded-xl text-[11px] text-stone-600 border border-[#EBE4D8] text-left space-y-1`}><Component3676>{`• `}<Component3675>{`Security Rule:`}</Component3675>{` Access token invalid or inactivity threshold reached`}</Component3676><Component3678>{`• `}<Component3677>{`Audit Trail:`}</Component3677>{` Audit record saved & session tokens safely purged`}</Component3678><Component3680>{`• `}<Component3679>{`Next Step:`}</Component3679>{` Please sign in again with your officer credentials`}</Component3680></Component3681><Component3682 type={`button`} onClick={() => {
            Oe(false);
            try {
              if (typeof window < `u`) {
                window.history.replaceState({}, ``, window.location.pathname);
              }
            } catch {}
          }} className={`w-full py-3 rounded-2xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-black text-[13px] transition-all cursor-pointer shadow-md`}>{`Sign In to Credit Panel →`}</Component3682></Component3683></Component3684>, document.body)}{y && <Component3687 className={`fixed bottom-12 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white border border-[#DECFC0] shadow-xl animate-toast`}><Component3685 className={`w-2.5 h-2.5 rounded-full bg-[#EA580C]`} /><Component3686 className={`text-[12px] font-bold text-stone-900`}>{y}</Component3686></Component3687>}<Component3698 className={`flex-none px-4 md:px-8 py-2.5 flex flex-col sm:flex-row items-center justify-between text-[11px] mono font-bold text-stone-500 border-t border-[#EAE2D5] bg-[#F7F2EA] gap-2`}><Component3693 className={`flex items-center gap-4`}><Component3690 className={`flex items-center gap-1.5`}><Component3688 className={`w-2 h-2 rounded-full bg-[#059669] live-dot`} /><Component3689 className={`text-[#047857]`}>{`Credit Underwriting Engine Online`}</Component3689></Component3690><Component3691>{`Rules Engine: v11.4-creamy`}</Component3691><Component3692>{`Model: fraud-lgbm-2026`}</Component3692></Component3693><Component3697 className={`flex items-center gap-4`}><Component3694>{`Friendly Salary Credit Security`}</Component3694><Component3695>{`ISO 27001 Certified`}</Component3695><Component3696>{`Sync: `}{u.toLocaleTimeString()}</Component3696></Component3697></Component3698></Component3699>;
  }
}
y.createRoot(document.getElementById(`root`)).render(<b.StrictMode><_Component12 /></b.StrictMode>);