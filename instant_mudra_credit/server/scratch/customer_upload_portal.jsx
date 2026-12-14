var _Component = ({
  token: e,
  onBackToPanel: t,
  isPreview: n = false
}) => {
  let [r, i] = (0, b.useState)(true);
  let [a, o] = (0, b.useState)(null);
  let [s, c] = (0, b.useState)(null);
  let [l, u] = (0, b.useState)({});
  let [d, f] = (0, b.useState)({});
  let [p, m] = (0, b.useState)({});
  let [h, g] = (0, b.useState)(false);
  let [_, v] = (0, b.useState)(false);
  let [y, x] = (0, b.useState)([]);
  (0, b.useEffect)(() => {
    async function t() {
      try {
        i(true);
        o(null);
        let t = await O.getPublicDocumentRequest(e);
        c(t);
      } catch (e) {
        o(e.message || `Invalid or expired document upload link.`);
      } finally {
        i(false);
      }
    }
    if (e) {
      t();
    }
  }, [e]);
  let S = (e, t) => {
    if (!t) {
      let t = {
        ...l
      };
      delete t[String(e)];
      u(t);
      return;
    }
    u(n => ({
      ...n,
      [String(e)]: t
    }));
  };
  let C = (e, t) => {
    f(n => ({
      ...n,
      [String(e)]: t
    }));
  };
  let w = async t => {
    t.preventDefault();
    let n = Object.entries(l);
    if (n.length === 0) {
      alert(`Please select at least one document file to upload.`);
      return;
    }
    try {
      g(true);
      let t = new FormData();
      n.forEach(([e, n]) => {
        t.append(`doc_${e}`, n);
      });
      t.append(`passwords`, JSON.stringify(d));
      let r = await O.uploadPublicDocuments(e, t);
      v(true);
      x(r.data?.uploadedDocuments || n.map(([, e]) => e.name));
    } catch (e) {
      alert(e.message || `Failed to upload documents. Please try again.`);
    } finally {
      g(false);
    }
  };
  if (r) {
    const Component75 = `img`;
    const Component76 = `h2`;
    const Component77 = `p`;
    const Component78 = `div`;
    const Component79 = `div`;
    const Component80 = `div`;
    const Component81 = `div`;
    const Component82 = `div`;
    return <Component82 className={`min-h-screen bg-[#F0FDFA] flex flex-col items-center justify-center p-4`}><Component81 className={`bg-white rounded-3xl border border-[#CCFBF1] p-8 max-w-md w-full text-center shadow-lg space-y-4 animate-fade-in`}><Component75 src={`./friendly-salary-icon.png`} alt={`Friendly Salary Credit`} onError={e => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = `./icons/icon.svg`;
        }} className={`w-14 h-14 rounded-2xl mx-auto shadow-md shadow-teal-900/20 object-contain`} /><Component78 className={`space-y-1`}><Component76 className={`text-[17px] font-black text-[#042F2E]`}>{`Friendly Salary Verification Portal`}</Component76><Component77 className={`text-[12px] text-[#585168] font-medium`}>{`Validating secure document upload link...`}</Component77></Component78><Component80 className={`w-40 h-1.5 bg-teal-50 rounded-full overflow-hidden mx-auto`}><Component79 className={`h-full bg-gradient-to-r from-[#0D9488] via-[#0F766E] to-[#059669] rounded-full animate-progress-indeterminate`} /></Component80></Component81></Component82>;
  }
  if (a || !s) {
    const Component83 = `div`;
    const Component84 = `h2`;
    const Component85 = `p`;
    const Component86 = `div`;
    const Component87 = `p`;
    const Component88 = `button`;
    const Component89 = `div`;
    const Component90 = `div`;
    const Component91 = `div`;
    return <Component91 className={`min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-4`}><Component90 className={`bg-white rounded-3xl border border-[#FECACA] p-8 max-w-md w-full text-center shadow-lg space-y-4 animate-fade-in`}><Component83 className={`w-14 h-14 rounded-2xl bg-red-100 text-red-600 font-black text-2xl flex items-center justify-center mx-auto`}>{`⚠️`}</Component83><Component86 className={`space-y-1`}><Component84 className={`text-[18px] font-black text-stone-900`}>{`Link Inactive or Expired`}</Component84><Component85 className={`text-[12px] text-stone-600 font-medium`}>{a || `This document upload link is either expired, already completed, or invalid.`}</Component85></Component86><Component87 className={`text-[11px] text-stone-400`}>{`Please reach out to your Friendly Salary loan executive to generate a fresh verification link.`}</Component87>{n && t ? <Component88 onClick={t} className={`mt-2 px-4 py-2 rounded-xl text-[12px] font-bold text-stone-700 bg-[#FAF7F2] border border-[#DECFC0] hover:bg-white cursor-pointer`}>{`Close Preview & Return to Panel`}</Component88> : <Component89 className={`mt-2 pt-2 border-t border-stone-100 text-[11px] text-stone-500`}>{`Need assistance? Please contact your Friendly Salary loan manager or support team.`}</Component89>}</Component90></Component91>;
  }
  let {
    lead: T,
    requestedDocuments: E = []
  } = s;
  let D = E.filter(e => e.status === `PENDING`);
  E.filter(e => e.status !== `PENDING`);
  if (_) {
    const Component92 = `div`;
    const Component93 = `span`;
    const Component94 = `h2`;
    const Component95 = `strong`;
    const Component96 = `strong`;
    const Component97 = `p`;
    const Component98 = `div`;
    const Component99 = `div`;
    const Component100 = `span`;
    const Component101 = `span`;
    const Component102 = `li`;
    const Component103 = `ul`;
    const Component104 = `div`;
    const Component105 = `p`;
    const Component106 = `button`;
    const Component107 = `line`;
    const Component108 = `line`;
    const Component109 = `svg`;
    const Component110 = `span`;
    const Component111 = `button`;
    const Component112 = `div`;
    const Component113 = `div`;
    const Component114 = `div`;
    return <Component114 className={`min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-4`}><Component113 className={`bg-white rounded-3xl border border-[#A7F3D0] p-8 sm:p-10 max-w-md w-full text-center shadow-xl space-y-5 animate-fade-in`}><Component92 className={`w-16 h-16 rounded-2xl bg-emerald-100 text-[#059669] text-3xl font-black flex items-center justify-center mx-auto shadow-inner`}>{`✓`}</Component92><Component98 className={`space-y-1`}><Component93 className={`text-[11px] font-black uppercase tracking-wider text-[#059669] bg-[#ECFDF5] px-2.5 py-0.5 rounded-full border border-[#A7F3D0]`}>{`Submission Complete`}</Component93><Component94 className={`text-[20px] font-black text-stone-900 pt-1`}>{`Documents Received!`}</Component94><Component97 className={`text-[12px] text-stone-600 font-medium leading-relaxed`}>{`Thank you, `}<Component95>{T.name}</Component95>{`. Your verification documents have been securely uploaded to our server and attached to Loan Application `}<Component96>{T.leadId}</Component96>{`.`}</Component97></Component98><Component104 className={`p-3.5 bg-[#FAF7F2] rounded-2xl border border-[#EBE4D8] text-left space-y-2 text-[12px]`}><Component99 className={`text-[11px] font-bold text-stone-500 uppercase`}>{`Uploaded Files:`}</Component99><Component103 className={`space-y-1 text-stone-800 font-bold`}>{y.map((e, t) => <Component102 className={`flex items-center gap-2`} key={t}><Component100 className={`text-emerald-600`}>{`✓`}</Component100><Component101>{e}</Component101></Component102>)}</Component103></Component104><Component105 className={`text-[11px] text-stone-500 font-medium`}>{`Our Verification & Underwriting team will review your file shortly. You may safely close this window.`}</Component105>{n && t ? <Component106 onClick={t} className={`w-full py-2.5 rounded-xl bg-stone-900 text-white text-[12px] font-bold hover:bg-black transition-all cursor-pointer`}>{`Close Preview & Return to Credit Workspace`}</Component106> : <Component112 className={`pt-2`}><Component111 type={`button`} onClick={() => {
            window.close();
            setTimeout(() => {
              alert(`Submission complete! You may now safely close this browser tab.`);
            }, 150);
          }} className={`w-full py-2.5 rounded-xl bg-stone-900 text-white text-[12px] font-bold hover:bg-stone-800 transition-all cursor-pointer shadow-xs flex items-center justify-center gap-2`}><Component109 width={`13`} height={`13`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component107 x1={`18`} y1={`6`} x2={`6`} y2={`18`} /><Component108 x1={`6`} y1={`6`} x2={`18`} y2={`18`} /></Component109><Component110>{`Close Window`}</Component110></Component111></Component112>}</Component113></Component114>;
  } else {
    const Component115 = `span`;
    const Component116 = `button`;
    const Component117 = `div`;
    const Component118 = `img`;
    const Component119 = `h1`;
    const Component120 = `span`;
    const Component121 = `div`;
    const Component122 = `p`;
    const Component123 = `div`;
    const Component124 = `div`;
    const Component125 = `span`;
    const Component126 = `span`;
    const Component127 = `div`;
    const Component128 = `div`;
    const Component129 = `span`;
    const Component130 = `div`;
    const Component131 = `div`;
    const Component132 = `span`;
    const Component133 = `div`;
    const Component134 = `div`;
    const Component135 = `div`;
    const Component136 = `div`;
    const Component137 = `h2`;
    const Component138 = `p`;
    const Component139 = `div`;
    const Component168 = `div`;
    const Component169 = `strong`;
    const Component170 = `span`;
    const Component171 = `span`;
    const Component172 = `span`;
    const Component173 = `path`;
    const Component174 = `polyline`;
    const Component175 = `line`;
    const Component176 = `svg`;
    const Component177 = `span`;
    const Component178 = `button`;
    const Component179 = `div`;
    const Component180 = `div`;
    const Component181 = `form`;
    const Component182 = `div`;
    const Component183 = `div`;
    return <Component183 className={`min-h-screen bg-[#F0FDFA] py-8 px-4 sm:px-6 lg:px-8 selection:bg-[#0D9488]/20 selection:text-[#0D9488]`}><Component182 className={`max-w-2xl mx-auto space-y-6 animate-fade-in`}><Component136 className={`bg-white rounded-3xl border border-[#CCFBF1] p-6 sm:p-7 shadow-xs space-y-4`}>{n && <Component117 className={`p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-bold flex items-center justify-between`}><Component115>{`👁️ Officer Live Preview Mode (This is exactly what the customer sees)`}</Component115>{t && <Component116 onClick={t} className={`px-2 py-0.5 rounded bg-white text-stone-800 border border-teal-300 hover:bg-teal-50 cursor-pointer`}>{`Close Preview`}</Component116>}</Component117>}<Component128 className={`flex items-center justify-between flex-wrap gap-3`}><Component124 className={`flex items-center gap-3`}><Component118 src={`./friendly-salary-icon.png`} alt={`Friendly Salary`} onError={e => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = `./icons/icon.svg`;
              }} className={`w-12 h-12 rounded-2xl shadow-md shadow-teal-900/20 flex-none object-contain`} /><Component123><Component121 className={`flex items-center gap-2`}><Component119 className={`text-[17px] font-black text-[#042F2E]`}>{`Friendly Salary Verification Portal`}</Component119><Component120 className={`text-[9px] font-black uppercase px-2 py-0.5 rounded bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0]`}>{`256-Bit SSL`}</Component120></Component121><Component122 className={`text-[12px] text-[#585168] font-medium mt-0.5`}>{`Official Friendly Salary Loan Verification & Document Upload Portal`}</Component122></Component123></Component124><Component127 className={`text-right`}><Component125 className={`text-[10px] uppercase font-bold text-stone-400 block`}>{`APPLICATION REF`}</Component125><Component126 className={`text-[13px] font-black mono text-[#042F2E]`}>{T.leadId}</Component126></Component127></Component128><Component135 className={`p-4 rounded-2xl bg-[#F0FDFA] border border-[#99F6E4] flex items-center justify-between gap-4`}><Component131><Component129 className={`text-[10px] uppercase font-extrabold text-[#0F766E] block tracking-wider`}>{`APPLICANT`}</Component129><Component130 className={`text-[15px] font-black text-[#042F2E]`}>{T.name}</Component130></Component131><Component134 className={`text-right`}><Component132 className={`text-[10px] uppercase font-extrabold text-[#0F766E] block tracking-wider`}>{`DOCUMENTS NEEDED`}</Component132><Component133 className={`text-[15px] font-black text-[#0D9488] mono`}>{D.length}{` Pending`}</Component133></Component134></Component135></Component136><Component181 onSubmit={w} className={`space-y-4`}><Component180 className={`bg-white rounded-3xl border border-[#E2E8F0] p-6 sm:p-7 shadow-xs space-y-6`}><Component139><Component137 className={`text-[15px] font-black text-stone-900`}>{`Requested Documents Checklist (`}{E.length}{`)`}</Component137><Component138 className={`text-[12px] text-stone-500 font-medium mt-0.5`}>{`Please upload clear copies (PDF, JPG, PNG, WEBP). If your file is password protected (such as a bank e-statement or payslip), enter the password below.`}</Component138></Component139><Component168 className={`space-y-4`}>{E.map((e, t) => {
                let n = String(e.id);
                let r = l[n];
                let i = e.status === `UPLOADED`;
                const Component140 = `div`;
                const Component141 = `h3`;
                const Component142 = `span`;
                const Component143 = `div`;
                const Component144 = `div`;
                const Component145 = `span`;
                const Component146 = `div`;
                const Component147 = `path`;
                const Component148 = `polyline`;
                const Component149 = `line`;
                const Component150 = `svg`;
                const Component151 = `span`;
                const Component152 = `input`;
                const Component153 = `label`;
                const Component154 = `span`;
                const Component155 = `span`;
                const Component156 = `button`;
                const Component157 = `div`;
                const Component158 = `span`;
                const Component159 = `div`;
                const Component160 = `span`;
                const Component161 = `div`;
                const Component162 = `input`;
                const Component163 = `button`;
                const Component164 = `div`;
                const Component165 = `div`;
                const Component166 = `div`;
                const Component167 = `div`;
                return <Component167 className={`p-4 rounded-2xl border transition-all ${i ? `bg-[#F8FAFC] border-slate-200 opacity-80` : r ? `bg-[#F0FDF4] border-[#86EFAC] ring-1 ring-[#86EFAC]` : `bg-[#FAF7F2] border-[#EBE4D8] hover:border-[#DECFC0]`}`} key={e.id}><Component146 className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3`}><Component144 className={`flex items-center gap-2.5`}><Component140 className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-[12px] flex-none ${i ? `bg-emerald-100 text-emerald-700` : r ? `bg-emerald-600 text-white` : `bg-white text-stone-700 border border-[#DECFC0]`}`}>{i ? `✓` : t + 1}</Component140><Component143><Component141 className={`text-[14px] font-black text-stone-900`}>{e.document_name}</Component141><Component142 className={`text-[10px] font-semibold text-stone-500`}>{i ? `Uploaded on server ✓` : r ? `File selected ✓` : `Upload required`}</Component142></Component143></Component144><Component145 className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border self-start sm:self-auto ${i ? `bg-emerald-50 text-emerald-700 border-emerald-200` : r ? `bg-green-100 text-green-800 border-green-300` : `bg-amber-50 text-amber-800 border-amber-200`}`}>{i ? `Already Submitted` : r ? `Ready to Upload` : `Pending`}</Component145></Component146>{!i && <Component166 className={`space-y-3 pt-2 border-t border-stone-200/60`}><Component159 className={`flex flex-col sm:flex-row items-start sm:items-center gap-3`}><Component153 className={`px-3.5 py-2 rounded-xl bg-white border border-[#DECFC0] hover:bg-[#FAF7F2] text-stone-800 text-[12px] font-extrabold cursor-pointer transition-all shadow-2xs inline-flex items-center gap-2 flex-none`}><Component150 width={`14`} height={`14`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component147 d={`M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4`} /><Component148 points={`17 8 12 3 7 8`} /><Component149 x1={`12`} y1={`3`} x2={`12`} y2={`15`} /></Component150><Component151>{r ? `Change File` : `Choose Document File`}</Component151><Component152 type={`file`} accept={`.pdf,.jpg,.jpeg,.png,.webp,.webm,.mp4`} onChange={e => S(n, e.target.files?.[0] || null)} className={`hidden`} /></Component153>{r ? <Component157 className={`flex items-center gap-2 text-[12px] text-stone-700 font-bold overflow-hidden`}><Component154 className={`truncate max-w-xs`}>{r.name}</Component154><Component155 className={`mono text-[10px] text-stone-400 flex-none`}>{`(`}{(r.size / 1024 / 1024).toFixed(2)}{` MB)`}</Component155><Component156 type={`button`} onClick={() => S(n, null)} className={`text-red-500 hover:text-red-700 text-[11px] font-bold cursor-pointer`}>{`Remove`}</Component156></Component157> : <Component158 className={`text-[11px] font-medium text-stone-400`}>{`PDF, JPG, PNG or WEBP (Max 25MB)`}</Component158>}</Component159><Component165 className={`pt-2`}><Component161 className={`flex items-center gap-2`}><Component160 className={`text-[11px] font-bold text-stone-600`}>{`PDF Password (if file is password locked):`}</Component160></Component161><Component164 className={`relative max-w-xs mt-1`}><Component162 type={p[n] ? `text` : `password`} value={d[n] || ``} onChange={e => C(n, e.target.value)} placeholder={`e.g. 7530980 or DDMMYYYY`} className={`w-full px-3 py-1.5 text-[12px] rounded-xl border border-[#DECFC0] bg-white text-stone-900 placeholder:text-stone-300 focus:outline-none focus:border-[#0F766E]`} /><Component163 type={`button`} onClick={() => m(e => ({
                          ...e,
                          [n]: !e[n]
                        }))} className={`absolute right-2.5 top-2 text-[11px] text-stone-400 hover:text-stone-700 cursor-pointer`}>{p[n] ? `Hide` : `Show`}</Component163></Component164></Component165></Component166>}</Component167>;
              })}</Component168><Component179 className={`pt-4 border-t border-[#EBE4D8] flex flex-col sm:flex-row items-center justify-between gap-3`}><Component170 className={`text-[12px] font-semibold text-stone-500`}>{`Selected: `}<Component169>{Object.keys(l).length}</Component169>{` of `}{D.length}{` files`}</Component170><Component178 type={`submit`} disabled={h || Object.keys(l).length === 0} className={`w-full sm:w-auto px-7 py-3 rounded-2xl bg-gradient-to-r from-[#0D9488] via-[#0F766E] to-[#042F2E] hover:opacity-95 active:scale-95 disabled:opacity-50 text-white font-black text-[13px] shadow-md transition-all cursor-pointer flex items-center justify-center gap-2`}>{h ? <A.Fragment><Component171 className={`w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin`} /><Component172>{`Uploading Documents to Server...`}</Component172></A.Fragment> : <A.Fragment><Component176 width={`15`} height={`15`} viewBox={`0 0 24 24`} fill={`none`} stroke={`currentColor`} strokeWidth={`2.5`}><Component173 d={`M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4`} /><Component174 points={`17 8 12 3 7 8`} /><Component175 x1={`12`} y1={`3`} x2={`12`} y2={`15`} /></Component176><Component177>{`Submit & Upload Documents`}</Component177></A.Fragment>}</Component178></Component179></Component180></Component181></Component182></Component183>;
  }
};
