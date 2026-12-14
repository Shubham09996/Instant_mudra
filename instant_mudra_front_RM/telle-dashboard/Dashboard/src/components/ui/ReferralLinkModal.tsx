import React, { useState, useEffect } from "react";
import { Link2, Copy, Check, Share2, Mail, Users, CheckCircle2, ShieldCheck, Sparkles, ExternalLink, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "./dialog";
import { API_BASE_URL } from "../../utils/api";
import { toast } from "sonner";

interface ReferralModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ReferralLinkModal: React.FC<ReferralModalProps> = ({ isOpen, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedApply, setCopiedApply] = useState(false);
  const [data, setData] = useState<any>(null);
  const [customCode, setCustomCode] = useState("");
  const [isEditingCode, setIsEditingCode] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const initFromSession = () => {
    try {
      const rawUser = sessionStorage.getItem("telecaller_user") || localStorage.getItem("telecaller_user");
      if (rawUser) {
        const u = JSON.parse(rawUser);
        const cleanName = (u.name || "TC").replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 4) || "TC";
        const code = u.referralCode || u.referral_code || `TC-${cleanName}${u.id || ""}`;
        const baseUrl = ((import.meta as any).env?.VITE_PUBLIC_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
        setData((prev: any) => prev || {
          telecallerId: u.id,
          name: u.name,
          email: u.email,
          referralCode: code,
          referralLink: `${baseUrl}/?ref=${code}`,
          applyLink: `${baseUrl}/apply?ref=${code}`,
          stats: { totalReferred: 0, activeReferred: 0, disbursedReferred: 0, rejectedReferred: 0 }
        });
        setCustomCode((prev) => prev || code);
      }
    } catch (_) {}
  };

  const fetchReferralInfo = async () => {
    try {
      setLoading(true);
      setErrorMsg("");
      const token =
        sessionStorage.getItem("telecaller_token") ||
        localStorage.getItem("telecaller_token") ||
        sessionStorage.getItem("token") ||
        localStorage.getItem("token") ||
        sessionStorage.getItem("friendlysalary-auth") || sessionStorage.getItem("friendlysalary-auth") ||
        localStorage.getItem("friendlysalary-auth") || localStorage.getItem("friendlysalary-auth");

      const res = await fetch(`${API_BASE_URL}/telecaller/referral-info`, {
        headers: {
          Authorization: `Bearer ${token}`
        },
        credentials: "include"
      });
      const json = await res.json();
      if (json.status === "success" && json.data) {
        setData(json.data);
        setCustomCode(json.data.referralCode || "");
        try {
          const rawUser = sessionStorage.getItem("telecaller_user") || localStorage.getItem("telecaller_user");
          if (rawUser) {
            const u = JSON.parse(rawUser);
            u.referralCode = json.data.referralCode;
            const updatedStr = JSON.stringify(u);
            sessionStorage.setItem("telecaller_user", updatedStr);
            localStorage.setItem("telecaller_user", updatedStr);
          }
        } catch (_) {}
      } else {
        initFromSession();
      }
    } catch (err: any) {
      console.error("Error fetching referral info", err);
      initFromSession();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      initFromSession();
      fetchReferralInfo();
    }
  }, [isOpen]);

  const publicSiteBase = ((import.meta as any).env?.VITE_PUBLIC_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');

  const handleCopyLink = () => {
    const link = data?.referralLink || (data?.referralCode ? `${publicSiteBase}/?ref=${data.referralCode}` : "");
    if (!link) return;
    navigator.clipboard.writeText(link);
    setCopied(true);
    toast.success("Website referral link copied to clipboard!");
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopyApplyLink = () => {
    const link = data?.applyLink || (data?.referralCode ? `${publicSiteBase}/apply?ref=${data.referralCode}` : "");
    if (!link) return;
    navigator.clipboard.writeText(link);
    setCopiedApply(true);
    toast.success("Direct Apply link copied to clipboard!");
    setTimeout(() => setCopiedApply(false), 2500);
  };

  const handleShareEmail = () => {
    const shareUrl = data?.applyLink || data?.referralLink || `${publicSiteBase}/apply?ref=${data?.referralCode || ""}`;
    const subject = encodeURIComponent("Apply for Personal Loan on Friendly Salary");
    const body = encodeURIComponent(
      `Hello!\n\nApply for an instant personal loan on Friendly Salary using my direct agent referral link:\n${shareUrl}\n\nGet fast approval and instant disbursal!`
    );
    window.open(`mailto:?subject=${subject}&body=${body}`, "_blank");
    toast.info("Opening email client...");
  };

  const handleUpdateCode = async () => {
    if (!customCode.trim()) return;
    try {
      setSaveLoading(true);
      setErrorMsg("");
      const token =
        sessionStorage.getItem("telecaller_token") ||
        localStorage.getItem("telecaller_token") ||
        sessionStorage.getItem("token") ||
        localStorage.getItem("token");

      const res = await fetch(`${API_BASE_URL}/telecaller/referral-code`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ customCode: customCode.trim() }),
        credentials: "include"
      });
      const json = await res.json();
      if (json.status === "success" && json.data) {
        setData((prev: any) => ({
          ...prev,
          referralCode: json.data.referralCode,
          referralLink: json.data.referralLink,
          applyLink: json.data.applyLink
        }));
        setIsEditingCode(false);
        toast.success("Custom referral code updated successfully!");
        try {
          const rawUser = sessionStorage.getItem("telecaller_user") || localStorage.getItem("telecaller_user");
          if (rawUser) {
            const u = JSON.parse(rawUser);
            u.referralCode = json.data.referralCode;
            sessionStorage.setItem("telecaller_user", JSON.stringify(u));
          }
        } catch (_) {}
      } else {
        setErrorMsg(json.message || "Failed to update referral code");
        toast.error(json.message || "Failed to update referral code");
      }
    } catch (err) {
      setErrorMsg("Network error updating referral code");
      toast.error("Network error updating referral code");
    } finally {
      setSaveLoading(false);
    }
  };

  const handleShareWhatsApp = () => {
    const shareUrl = data?.applyLink || data?.referralLink || `${publicSiteBase}/apply?ref=${data?.referralCode || ""}`;
    const text = encodeURIComponent(
      `Apply for an instant Personal Loan on Friendly Salary using my official agent referral link:\n${shareUrl}\n\nFast approval & instant disbursal!`
    );
    window.open(`https://wa.me/?text=${text}`, "_blank");
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl bg-white text-slate-900 border border-slate-200/60 shadow-2xl rounded-[28px] p-6 sm:p-7 overflow-hidden font-sans">
        <DialogHeader className="space-y-2 text-left pt-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-gradient-to-br from-teal-600 to-emerald-700 rounded-2xl shadow-md shadow-teal-950/20 flex items-center justify-center text-white">
                <Link2 size={22} />
              </div>
              <div>
                <DialogTitle className="text-xl md:text-2xl font-black text-slate-900 flex items-center gap-2 tracking-tight">
                  My Exclusive Referral Link
                  <span className="text-[11px] bg-emerald-50 border border-emerald-200 text-emerald-700 font-extrabold px-2.5 py-0.5 rounded-full">
                    Direct Routing
                  </span>
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-500 font-medium mt-0.5">
                  Share this link with customers. All applications will be routed exclusively to your dashboard.
                </DialogDescription>
              </div>
            </div>
          </div>
        </DialogHeader>

        {loading && !data ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3">
            <RefreshCw size={24} className="animate-spin text-teal-600" />
            <p className="text-xs font-bold text-slate-500">Generating referral link...</p>
          </div>
        ) : (
          <div className="space-y-4 pt-2">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-700 font-bold">
                {errorMsg}
              </div>
            )}

            {/* Exclusive Guarantee Notice */}
            <div className="bg-emerald-50/80 border border-emerald-200/90 rounded-2xl p-3.5 flex items-start gap-3 shadow-2xs">
              <ShieldCheck size={20} className="text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-xs text-slate-700 space-y-0.5">
                <span className="font-extrabold text-emerald-900 block text-xs">100% Private Lead Allocation Guarantee</span>
                <p className="text-slate-600 leading-relaxed text-[11px]">
                  Users who click this link will be assigned directly to you (<strong>{data?.name || "Telecaller"}</strong>). No other telecaller can see or claim this lead.
                </p>
              </div>
            </div>

            {/* Referral Code & URL Box */}
            <div className="bg-slate-50/80 border border-slate-200/90 rounded-2xl p-4 space-y-3.5 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-500 font-extrabold uppercase tracking-wider">
                  Your Unique Agent Code
                </span>
                {!isEditingCode ? (
                  <button
                    type="button"
                    onClick={() => setIsEditingCode(true)}
                    className="text-[11px] text-teal-600 hover:text-teal-700 font-bold cursor-pointer hover:underline"
                  >
                    Edit Code
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditingCode(false)}
                      className="text-[11px] text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleUpdateCode}
                      disabled={saveLoading}
                      className="text-[11px] bg-teal-600 hover:bg-teal-700 text-white px-3 py-1 rounded-lg font-bold shadow-xs cursor-pointer"
                    >
                      {saveLoading ? "Saving..." : "Save"}
                    </button>
                  </div>
                )}
              </div>

              {isEditingCode ? (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customCode}
                    onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                    placeholder="E.g. TC-SHUBHAM01"
                    className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-900 font-mono font-bold focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-500"
                  />
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <span className="px-3.5 py-1.5 bg-gradient-to-r from-teal-600 to-emerald-700 rounded-xl font-mono font-black text-white text-sm tracking-wider shadow-xs">
                    {data?.referralCode || "TC-AGENT"}
                  </span>
                  <span className="text-xs font-bold text-slate-600">Agent: {data?.name || "Telecaller"}</span>
                </div>
              )}

              {/* Direct Apply Link Box */}
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-600 font-bold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Direct Apply Link (Recommended for Customers):
                  </span>
                  <span className="text-[10px] text-emerald-700 font-extrabold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    Fastest
                  </span>
                </div>
                <div className="flex items-center gap-2 bg-white border border-emerald-200 rounded-xl p-2 shadow-2xs">
                  <input
                    type="text"
                    readOnly
                    value={data?.applyLink || (data?.referralCode ? `${publicSiteBase}/apply?ref=${data.referralCode}` : "")}
                    className="bg-transparent text-xs text-slate-800 font-mono font-bold flex-1 focus:outline-none select-all px-2"
                  />
                  <button
                    type="button"
                    onClick={handleCopyApplyLink}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${copiedApply
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs"
                      }`}
                  >
                    {copiedApply ? (
                      <>
                        <Check size={13} />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Website Portal URL Box */}
              <div className="space-y-1 pt-1">
                <span className="text-[11px] text-slate-500 font-semibold block">
                  Website Home Referral Link:
                </span>
                <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl p-2 shadow-2xs">
                  <input
                    type="text"
                    readOnly
                    value={data?.referralLink || (data?.referralCode ? `${publicSiteBase}/?ref=${data.referralCode}` : "")}
                    className="bg-transparent text-xs text-slate-600 font-mono flex-1 focus:outline-none select-all px-2"
                  />
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shrink-0 ${copied
                        ? "bg-slate-900 text-white shadow-xs"
                        : "bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 shadow-2xs"
                      }`}
                  >
                    {copied ? (
                      <>
                        <Check size={13} />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Action CTAs */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Share2 size={14} /> WhatsApp
              </button>

              <button
                type="button"
                onClick={handleShareEmail}
                className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Mail size={14} /> Email
              </button>

              <button
                type="button"
                onClick={handleCopyApplyLink}
                className="py-2.5 px-3 bg-gradient-to-r from-teal-600 to-emerald-700 hover:brightness-110 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy size={14} /> {copiedApply ? "Copied!" : "Copy Apply Link"}
              </button>
            </div>

            {/* Referral Performance Stats */}
            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-center">
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 shadow-2xs">
                <span className="text-[10px] text-slate-500 uppercase tracking-wider block font-extrabold">
                  Total Referred
                </span>
                <span className="text-xl font-black text-slate-900 mt-0.5 block">
                  {data?.stats?.totalReferred || 0}
                </span>
              </div>

              <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-3 shadow-2xs">
                <span className="text-[10px] text-blue-700 uppercase tracking-wider block font-extrabold">
                  In Progress
                </span>
                <span className="text-xl font-black text-blue-700 mt-0.5 block">
                  {data?.stats?.activeReferred || 0}
                </span>
              </div>

              <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-3 shadow-2xs">
                <span className="text-[10px] text-emerald-700 uppercase tracking-wider block font-extrabold">
                  Disbursed
                </span>
                <span className="text-xl font-black text-emerald-700 mt-0.5 block">
                  {data?.stats?.disbursedReferred || 0}
                </span>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
