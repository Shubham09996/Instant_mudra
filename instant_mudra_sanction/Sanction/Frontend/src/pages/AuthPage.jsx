import React, { useState } from 'react';
import { Mail, Lock, ShieldCheck, Loader2, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { loginUser } from '../services/api';
import friendlySalaryLogo, { LOGO_DATA_URI } from '../assets/logo';

export default function AuthPage({ onLoginSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);

    try {
      const res = await loginUser(email.trim(), password);
      setLoading(false);

      if (res.success && (res.data?.token || res.data?.data?.token)) {
        const user = res.data?.user || res.data?.data?.user || res.data?.data;
        if (onLoginSuccess) {
          onLoginSuccess(user);
        }
      } else {
        // STRICT ROLE ENFORCEMENT: Block unauthorized or non-sanction accounts
        setErrorMsg(
          res.error ||
          'Access Denied: Only Sanction Managers and Sanction Officers with role SANCTION are authorized.'
        );
      }
    } catch (err) {
      setLoading(false);
      console.error('[AuthPage] Login error:', err);
      setErrorMsg(err.message || 'Unable to connect to authentication server.');
    }
  };

  return (
    <div
      style={{
        backgroundColor: '#022c22',
        backgroundImage: 'radial-gradient(ellipse at top, #064e3b 0%, #022c22 75%)'
      }}
      className="min-h-screen text-white flex flex-col items-center justify-center px-4 py-8"
    >
      {/* Centered Auth Card */}
      <div className="w-full max-w-[460px] rounded-3xl border border-teal-500/25 bg-[#091e1b]/95 p-7 sm:p-9 shadow-2xl shadow-black/80 backdrop-blur-xl">
        {/* Top Logo & Title */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center px-5 py-2.5 rounded-2xl bg-white mb-3 shadow-[0_0_25px_rgba(0,223,154,0.35)] min-w-[150px] min-h-[44px]">
            <img
              src={friendlySalaryLogo || LOGO_DATA_URI}
              alt="Friendly Salary"
              className="h-8 w-auto max-w-[180px] object-contain block"
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = LOGO_DATA_URI;
              }}
            />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Friendly Salary CRM
          </h1>
          <p className="text-teal-400 mt-1 text-xs font-semibold tracking-wide">
            Sanction Desk & Underwriting Portal
          </p>
        </div>

        {/* Error Alert Banner */}
        {errorMsg && (
          <div className="mb-5 p-3.5 bg-rose-500/15 border border-rose-500/40 rounded-xl text-rose-300 text-xs font-semibold flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-rose-400 flex-shrink-0 mt-0.5" />
            <div className="leading-snug">{errorMsg}</div>
          </div>
        )}

        {/* Credentials Form */}
        <form onSubmit={handleLoginSubmit} className="space-y-4">
          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1.5 uppercase tracking-wider">
              Sanction Official Email
            </label>
            <div className="relative">
              <Mail
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sanction.officer@friendlysalary.com"
                className="w-full bg-[#eef4ff] text-slate-900 border border-slate-200/60 rounded-xl pl-10 pr-4 py-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500 shadow-inner"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-300 mb-1.5 uppercase tracking-wider">
              Password
            </label>
            <div className="relative">
              <Lock
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••••••"
                className="w-full bg-[#eef4ff] text-slate-900 border border-slate-200/60 rounded-xl pl-10 pr-10 py-2.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500 shadow-inner"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1 cursor-pointer focus:outline-none"
                title={showPassword ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#00df9a] hover:bg-[#00c588] text-slate-950 font-black py-3 rounded-xl text-sm transition-all shadow-[0_4px_20px_rgba(0,223,154,0.3)] hover:shadow-[0_6px_25px_rgba(0,223,154,0.45)] active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Authenticating Sanction Staff...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={16} />
                  <span>Access Sanction Portal</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Footer info */}
        <div className="mt-6 text-center text-[10px] text-slate-500 font-medium">
          Friendly Salary Sanction Operations Platform • 256-Bit SSL Encrypted
        </div>
      </div>
    </div>
  );
}
