import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  KeyRound,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const MisLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, resendOtp } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [authStep, setAuthStep] = useState<'credentials' | 'otp'>('credentials');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let t: any;
    if (resendTimer > 0) {
      t = setTimeout(() => setResendTimer((r) => r - 1), 1000);
    }
    return () => clearTimeout(t);
  }, [resendTimer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email || !password) {
      setError('Please enter both email and password');
      return;
    }

    setLoading(true);
    try {
      const res = await login(email, password);
      if (res.requires_otp || res.status === 'otp_required') {
        setAuthStep('otp');
        setMaskedEmail(res.masked_email || email);
        setResendTimer(45);
        setError(null);
      } else if (res.success) {
        navigate('/');
      } else {
        setError(res.message || 'Login failed. Please verify credentials.');
      }
    } catch (err: any) {
      setError(err.message || 'Server connection error');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!otp || otp.length < 4) {
      setError('Please enter the 6-digit OTP code');
      return;
    }

    setLoading(true);
    try {
      const res = await login(email, password, otp);
      if (res.success) {
        navigate('/');
      } else {
        setError(res.message || 'Invalid or expired OTP code. Please try again.');
      }
    } catch (err: any) {
      setError(err.message || 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0) return;
    setError(null);
    try {
      await resendOtp(email);
      setResendTimer(45);
    } catch (err: any) {
      setError(err.message || 'Failed to resend OTP code');
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100vw',
        background: 'radial-gradient(ellipse at top right, #064E3B 0%, #022C22 45%, #0B1329 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Background Subtle Accent Glow */}
      <div
        style={{
          position: 'absolute',
          top: '-15%',
          right: '-10%',
          width: '500px',
          height: '500px',
          borderRadius: '50%',
          background: 'rgba(20, 184, 166, 0.12)',
          filter: 'blur(90px)',
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'absolute',
          bottom: '-15%',
          left: '-10%',
          width: '500px',
          height: '500px',
          borderRadius: '50%',
          background: 'rgba(14, 165, 233, 0.08)',
          filter: 'blur(90px)',
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          width: '100%',
          maxWidth: 440,
          background: '#FFFFFF',
          borderRadius: 20,
          padding: '38px 36px',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255, 255, 255, 0.15)',
          position: 'relative',
          zIndex: 10,
        }}
      >
        {/* Header Branding */}
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: 14,
              background: 'linear-gradient(135deg, #F0FDFA 0%, #CCFBF1 100%)',
              border: '2px solid #99F6E4',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 14px',
              padding: 8,
              boxShadow: '0 4px 14px rgba(13, 148, 136, 0.2)',
            }}
          >
            <img src="./favicon.png" alt="Friendly Salary" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
          <h1 style={{ fontSize: '1.4375rem', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.025em' }}>
            Friendly Salary
          </h1>
          <div style={{ fontSize: '0.8125rem', fontWeight: 800, color: '#0D9488', marginTop: 2, letterSpacing: '0.04em' }}>
            ENTERPRISE MIS PORTAL
          </div>
          <p style={{ fontSize: '0.75rem', color: '#64748B', marginTop: 6 }}>
            Institutional Portfolio Reporting &amp; Executive Command Center
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            style={{
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: 10,
              padding: '10px 14px',
              color: '#DC2626',
              fontSize: '0.78125rem',
              marginBottom: 18,
              display: 'flex',
              alignItems: 'center',
              gap: 9,
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Credentials Step vs OTP Step */}
        {authStep === 'credentials' ? (
          <form onSubmit={handleSubmit} autoComplete="off" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.71875rem', fontWeight: 800, color: '#475569', marginBottom: 6, letterSpacing: '0.04em' }}>
                OFFICIAL MIS EMAIL ADDRESS
              </label>
              <div style={{ position: 'relative' }}>
                <Mail
                  size={16}
                  color="#94A3B8"
                  style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter official MIS email"
                  style={{
                    width: '100%',
                    padding: '10px 14px 10px 36px',
                    borderRadius: 10,
                    border: '1px solid #CBD5E1',
                    fontSize: '0.875rem',
                    color: '#0F172A',
                    outline: 'none',
                    background: '#F8FAFC',
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#0D9488';
                    e.currentTarget.style.background = '#FFFFFF';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = '#CBD5E1';
                    e.currentTarget.style.background = '#F8FAFC';
                  }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.71875rem', fontWeight: 800, color: '#475569', marginBottom: 6, letterSpacing: '0.04em' }}>
                PASSWORD
              </label>
              <div style={{ position: 'relative' }}>
                <Lock
                  size={16}
                  color="#94A3B8"
                  style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  style={{
                    width: '100%',
                    padding: '10px 14px 10px 36px',
                    borderRadius: 10,
                    border: '1px solid #CBD5E1',
                    fontSize: '0.875rem',
                    color: '#0F172A',
                    outline: 'none',
                    background: '#F8FAFC',
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = '#0D9488';
                    e.currentTarget.style.background = '#FFFFFF';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = '#CBD5E1';
                    e.currentTarget.style.background = '#F8FAFC';
                  }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '12px',
                fontSize: '0.875rem',
                marginTop: 6,
                borderRadius: 10,
              }}
            >
              {loading ? (
                'Signing In...'
              ) : (
                <>
                  <span>Sign In to MIS Portal</span>
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div
              style={{
                background: '#F0FDFA',
                border: '1px solid #99F6E4',
                borderRadius: 10,
                padding: '12px 14px',
                color: '#0F766E',
                fontSize: '0.78125rem',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <CheckCircle2 size={16} color="#0D9488" style={{ flexShrink: 0 }} />
              <div>
                Credentials verified! Enter the 6-digit code sent to <strong>{maskedEmail || email}</strong>.
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.71875rem', fontWeight: 800, color: '#475569', marginBottom: 6, letterSpacing: '0.04em' }}>
                6-DIGIT OTP VERIFICATION CODE
              </label>
              <input
                type="text"
                maxLength={6}
                autoFocus
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="• • • • • •"
                style={{
                  width: '100%',
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: '2px solid #0D9488',
                  fontSize: '1.375rem',
                  letterSpacing: '8px',
                  textAlign: 'center',
                  fontWeight: 900,
                  fontFamily: 'monospace',
                  color: '#0F172A',
                  outline: 'none',
                  background: '#F8FAFC',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={loading || otp.length < 4}
              className="btn btn-primary"
              style={{
                width: '100%',
                padding: '12px',
                fontSize: '0.875rem',
                marginTop: 6,
                background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                borderColor: '#059669',
                borderRadius: 10,
              }}
            >
              {loading ? 'Verifying OTP...' : 'Verify OTP & Enter MIS Portal'}
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
              <button
                type="button"
                onClick={() => {
                  setAuthStep('credentials');
                  setOtp('');
                  setError(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#64748B',
                  fontSize: '0.75rem',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                ← Back to Login
              </button>

              <button
                type="button"
                onClick={handleResend}
                disabled={resendTimer > 0}
                style={{
                  background: 'none',
                  border: 'none',
                  color: resendTimer > 0 ? '#94A3B8' : '#0D9488',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: resendTimer > 0 ? 'default' : 'pointer',
                }}
              >
                {resendTimer > 0 ? `Resend in ${resendTimer}s` : 'Resend Code'}
              </button>
            </div>
          </form>
        )}

        {/* Institutional Security Footnote */}
        <div
          style={{
            marginTop: 24,
            paddingTop: 16,
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            fontSize: '0.71875rem',
            color: '#94A3B8',
          }}
        >
          <ShieldCheck size={14} color="#0D9488" />
          <span>256-Bit TLS Encrypted · Institutional Access Only</span>
        </div>
      </div>
    </div>
  );
};

export default MisLoginPage;
