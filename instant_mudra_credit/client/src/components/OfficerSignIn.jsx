import React, { useState } from 'react';
import { Mail, Eye, EyeOff, ExternalLink, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import logoIcon from '../assets/friendly-salary-icon.png';

export default function OfficerSignIn({ onLoginSuccess }) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepActive, setKeepActive] = useState(true);
  const [logoFailed, setLogoFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Please enter your work email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    const result = await login(email, password, keepActive);
    setLoading(false);

    if (result.success) {
      if (onLoginSuccess) onLoginSuccess();
    } else {
      setError(result.message || 'Authentication failed. Please try again.');
    }
  };

  return (
    <div className="min-h-screen bg-[#EDF7F5] flex flex-col items-center justify-center px-4 py-8 select-none">
      {/* Top Branding Section */}
      <div className="flex flex-col items-center text-center mb-6">
        {/* Logo */}
        <div className="w-16 h-16 mb-3 flex items-center justify-center overflow-hidden">
          {!logoFailed ? (
            <img
              src={logoIcon}
              alt="Friendly Salary Logo"
              className="w-full h-full object-contain"
              onError={(e) => {
                if (e.currentTarget.src !== './friendly-salary-icon.png') {
                  e.currentTarget.src = './friendly-salary-icon.png';
                } else {
                  setLogoFailed(true);
                }
              }}
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#064E3B] to-[#0D9488] flex items-center justify-center text-white font-black text-2xl shadow-md tracking-wider">
              FS
            </div>
          )}
        </div>

        {/* Credit Panel Badge */}
        <div className="inline-block bg-[#004D40] text-white text-[10.5px] font-extrabold tracking-wider px-3 py-0.5 rounded-full uppercase shadow-xs mb-2">
          CREDIT PANEL
        </div>

        {/* Subtitle */}
        <p className="text-[13px] font-semibold text-[#0F766E] tracking-tight">
          Credit Operations • Underwriting &amp; Appraisal
        </p>
      </div>

      {/* Main Sign In Card */}
      <div className="bg-white rounded-3xl shadow-[0_15px_40px_rgba(0,77,64,0.07)] border border-[#E2EFEB] w-full max-w-[460px] p-8 sm:p-9 transition-all">
        {/* Card Header */}
        <div className="mb-6">
          <h1 className="text-[22px] font-bold text-[#0B3B34] tracking-tight">
            Officer Sign In
          </h1>
          <p className="text-[12.5px] text-slate-500 font-normal mt-1 leading-snug">
            Enter your authorized credentials to access the Credit dashboard
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="mb-5 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-[12px] flex items-start gap-2 animate-in fade-in duration-200">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <span className="leading-snug">{error}</span>
          </div>
        )}

        {/* Sign In Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Work Email Field */}
          <div>
            <label className="block text-[10px] font-bold text-slate-600 tracking-wider uppercase mb-1.5">
              WORK EMAIL ADDRESS
            </label>
            <div className="relative flex items-center">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="officer@friendlysalary.com"
                className="w-full bg-white border border-slate-200 focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100 rounded-xl px-3.5 py-2.5 text-[13.5px] text-slate-800 placeholder-slate-400 outline-none transition-all pr-10"
              />
              <Mail className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
            </div>
          </div>

          {/* Password Field */}
          <div>
            <label className="block text-[10px] font-bold text-slate-600 tracking-wider uppercase mb-1.5">
              PASSWORD
            </label>
            <div className="relative flex items-center">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full bg-white border border-slate-200 focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100 rounded-xl px-3.5 py-2.5 text-[13.5px] text-slate-800 placeholder-slate-400 outline-none transition-all pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 text-slate-400 hover:text-slate-600 p-0.5 focus:outline-none cursor-pointer transition-colors"
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {/* Checkbox and SSL indicator row */}
          <div className="flex items-center justify-between text-[12px] pt-1 pb-1">
            <label className="flex items-center gap-2 cursor-pointer select-none text-slate-700 font-medium">
              <input
                type="checkbox"
                checked={keepActive}
                onChange={(e) => setKeepActive(e.target.checked)}
                className="w-4 h-4 rounded text-teal-700 accent-[#004D40] cursor-pointer"
              />
              <span>Keep session active</span>
            </label>

            <div className="flex items-center gap-1.5 text-emerald-600 font-semibold text-[11.5px]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
              <span>SSL Encrypted</span>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl font-bold text-[13.5px] text-white bg-gradient-to-r from-[#004D40] via-[#064E3B] to-[#085F49] hover:from-[#00382E] hover:to-[#054334] shadow-md shadow-teal-950/15 transition-all duration-200 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                </svg>
                Authenticating...
              </span>
            ) : (
              'Sign In to Credit Panel →'
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="relative my-6 flex items-center justify-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200"></div>
          </div>
          <span className="relative bg-white px-3 text-[9.5px] font-bold text-slate-400 uppercase tracking-widest">
            OR CENTRALIZED PORTAL
          </span>
        </div>

        {/* Central SSO Link */}
        <div className="text-center">
          <a
            href={import.meta.env.VITE_PUBLIC_SITE_URL || "/"}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#0D9488] hover:text-[#064E3B] hover:underline transition-colors"
          >
            <span>Sign in via Instant Mudra Central Portal</span>
            <ExternalLink className="w-3.5 h-3.5 inline-block" />
          </a>
        </div>
      </div>
    </div>
  );
}
