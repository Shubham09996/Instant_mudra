import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import {
  Mail,
  Phone,
  Building2,
  ShieldCheck,
  LogOut,
  Sparkles,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { MobileNav } from "./MobileNav";
import { storage } from "../utils/storage";
import { toast } from "sonner";

export function Profile() {
  const navigate = useNavigate();
  const [user, setUser] = useState<any | null>(null);
  const [profile, setProfile] = useState<any | null>(null);

  useEffect(() => {
    const u = storage.getUser();
    const p = storage.getProfile();
    if (!u) {
      navigate("/");
      return;
    }
    setUser(u);
    setProfile(p);
  }, [navigate]);

  const handleLogout = () => {
    storage.clearUser();
    toast.info("Signed out of FriendlySalary successfully");
    navigate("/");
  };

  if (!user) return null;

  const initials = (user.name || "Borrower")
    .split(" ")
    .map((n: string) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className="flex-1 flex flex-col justify-between text-white min-h-full select-none"
      style={{
        background: "radial-gradient(ellipse at 50% 0%, #200E35 0%, #120924 50%, #0A0515 100%)",
      }}
    >
      <div
        className="flex-1 px-4 pb-20 space-y-4 overflow-y-auto no-scrollbar"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 12px)" }}
      >
        {/* Top Header with Admin Logo */}
        <div className="flex items-center justify-between pt-1 pb-2 border-b border-white/10">
          <img
            src="/logo.png"
            alt="Friendly Salary"
            className="h-7 w-auto object-contain"
            style={{ filter: "drop-shadow(0 2px 6px rgba(0, 0, 0, 0.5))" }}
          />
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>KYC Verified</span>
          </div>
        </div>

        {/* Profile Hero Card */}
        <div
          className="rounded-3xl p-5 relative overflow-hidden transition-all"
          style={{
            background: "linear-gradient(145deg, #1A0D33 0%, #120924 60%, #0A0515 100%)",
            border: "1px solid rgba(213, 70, 142, 0.35)",
            boxShadow: "0 15px 40px -10px rgba(213, 70, 142, 0.25)",
          }}
        >
          {/* Subtle Ambient Glow */}
          <div className="absolute top-0 right-0 w-36 h-36 bg-[#D5468E]/20 rounded-full blur-2xl pointer-events-none" />

          <div className="flex items-center gap-4 relative z-10">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-black text-2xl shadow-xl flex-shrink-0"
              style={{
                background: "linear-gradient(135deg, #D5468E 0%, #7E22CE 100%)",
                boxShadow: "0 8px 25px rgba(213, 70, 142, 0.45)",
              }}
            >
              {initials}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-extrabold text-white text-base truncate tracking-tight">
                  {user.name}
                </h2>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0" />
              </div>
              <p className="text-xs text-slate-300 font-mono mt-0.5 truncate">{user.phone}</p>
              <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                <Sparkles className="w-3 h-3 text-emerald-400" />
                <span>Sanctioned Borrower</span>
              </div>
            </div>
          </div>
        </div>

        {/* Verified Account Information Card */}
        <div
          className="rounded-3xl p-5 space-y-4"
          style={{
            background: "rgba(22, 12, 42, 0.8)",
            backdropFilter: "blur(20px)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
            boxShadow: "0 10px 30px rgba(0, 0, 0, 0.4)",
          }}
        >
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
            Verified Account Details
          </span>

          <div className="flex items-center gap-3 py-1">
            <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#D5468E]">
              <Phone className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-medium text-slate-400 block">Registered Mobile</span>
              <span className="text-xs font-bold text-white">{user.phone || "—"}</span>
            </div>
            <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
              Verified
            </span>
          </div>

          <div className="flex items-center gap-3 py-1 border-t border-white/10">
            <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#D5468E]">
              <Mail className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-medium text-slate-400 block">Registered Email</span>
              <span className="text-xs font-bold text-white truncate block">
                {user.email || profile?.email || "—"}
              </span>
            </div>
            <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
              Verified
            </span>
          </div>

          <div className="flex items-center gap-3 py-1 border-t border-white/10">
            <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#D5468E]">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-medium text-slate-400 block">Disbursal Bank Account</span>
              <span className="text-xs font-bold text-white">
                {user.bankName || profile?.bankName || "Kotak Mahindra Bank"} ••••{" "}
                {user.accountNumber ? user.accountNumber.slice(-4) : "8570"}
              </span>
            </div>
            <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
              Active
            </span>
          </div>
        </div>

        {/* Security & Regulatory Compliance Card */}
        <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex items-center gap-3 text-xs text-slate-300">
          <Lock className="w-5 h-5 text-fuchsia-400 flex-shrink-0" />
          <div className="text-[11px] leading-relaxed">
            <span className="font-bold text-white block">256-Bit Bank Grade Encryption</span>
            Licensed NBFC Lending Partner • 100% RBI Fair Practices Code Compliant
          </div>
        </div>

        {/* Sign Out Button */}
        <button
          onClick={handleLogout}
          className="w-full py-3.5 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 hover:text-rose-200 font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all shadow-sm"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out of App</span>
        </button>

        {/* Version Footer */}
        <div className="text-center text-[10px] text-slate-500 pt-1 pb-2">
          <p>FriendlySalary Mobile Borrower Portal v2.0 • Live Admin Linked</p>
        </div>
      </div>

      <MobileNav />
    </div>
  );
}
