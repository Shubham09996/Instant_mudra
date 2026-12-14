import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import logoImg from "../../assets/friendlysalary-logo.png";

export function LoginScreen() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const from = (location.state as any)?.from?.pathname || "/dashboard";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [authStep, setAuthStep] = useState<"credentials" | "otp">("credentials");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [resendTimer, setResendTimer] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  React.useEffect(() => {
    let t: any;
    if (resendTimer > 0) {
      t = setTimeout(() => setResendTimer(r => r - 1), 1000);
    }
    return () => clearTimeout(t);
  }, [resendTimer]);

  // If already authenticated, redirect immediately
  React.useEffect(() => {
    if (isAuthenticated) {
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, navigate, from]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError("Please enter your Branch Manager email and password.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const result = await login(identifier.trim(), password);

      if (result.requires_otp) {
        setAuthStep("otp");
        setMaskedEmail(result.masked_email || identifier);
        setResendTimer(60);
        return;
      }

      if (result.success && result.admin) {
        navigate(from, { replace: true });
      } else {
        setError(result.message || "Invalid credentials. Access restricted to authorized Branch Managers.");
      }
    } catch (err: any) {
      setError(err.message || "Connection error. Please check if the Friendly Salary backend server is running.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp.trim()) {
      setError("Please enter the 6-digit OTP code");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const result = await login(identifier.trim(), password, otp.trim());

      if (result.success && result.admin) {
        navigate(from, { replace: true });
      } else {
        setError(result.message || "Invalid OTP code. Please check and try again.");
      }
    } catch (err: any) {
      setError(err.message || "Connection error during OTP verification.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0) return;
    setError("");
    try {
      const res = await (await import("../../services/authService")).authService.resendOtp(identifier);
      if (res.success) {
        setResendTimer(60);
      } else {
        setError(res.message || "Failed to resend code");
      }
    } catch (e: any) {
      setError(e.message || "Failed to resend code");
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100vw",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "radial-gradient(ellipse at 50% 15%, #042f2e 0%, #071e1d 50%, #021414 100%)",
        padding: "24px 16px",
        boxSizing: "border-box",
        position: "relative",
        overflow: "hidden",
        fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Background Ambient Aura Glow Elements */}
      <div
        style={{
          position: "absolute",
          top: "10%",
          left: "25%",
          width: "420px",
          height: "420px",
          background: "radial-gradient(circle, rgba(13, 148, 136, 0.22) 0%, rgba(0,0,0,0) 70%)",
          filter: "blur(70px)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "10%",
          right: "25%",
          width: "400px",
          height: "400px",
          background: "radial-gradient(circle, rgba(5, 150, 105, 0.18) 0%, rgba(0,0,0,0) 70%)",
          filter: "blur(70px)",
          pointerEvents: "none",
        }}
      />

      <div
        style={{
          position: "relative",
          zIndex: 2,
          width: "100%",
          maxWidth: 440,
        }}
      >
        {/* Brand Header */}
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ display: "inline-block", marginBottom: 10 }}>
            <img
              src={logoImg}
              alt="Friendly Salary"
              style={{
                height: 52,
                maxWidth: 260,
                objectFit: "contain",
                filter: "drop-shadow(0 6px 20px rgba(0,0,0,0.5))",
              }}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 4 }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                background: "rgba(13, 148, 136, 0.16)",
                border: "1px solid rgba(20, 184, 166, 0.35)",
                color: "#2DD4BF",
                fontSize: "0.72rem",
                fontWeight: 700,
                padding: "4px 12px",
                borderRadius: 99,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#14B8A6", boxShadow: "0 0 8px #14B8A6" }} />
              Branch Manager Portal
            </span>
          </div>
        </div>

        {/* Glassmorphism Auth Card */}
        <div
          style={{
            background: "rgba(4, 47, 46, 0.88)",
            backdropFilter: "blur(24px)",
            WebkitBackdropFilter: "blur(24px)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            borderRadius: 20,
            padding: "32px 28px",
            boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(13, 148, 136, 0.18)",
          }}
        >
          <div style={{ marginBottom: 20, textAlign: "left" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <h2
                style={{
                  margin: 0,
                  color: "#FFFFFF",
                  fontSize: "1.2rem",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                }}
              >
                Manager Sign In
              </h2>
              <span
                style={{
                  fontSize: "0.6875rem",
                  color: "#34D399",
                  background: "rgba(16, 185, 129, 0.12)",
                  border: "1px solid rgba(16, 185, 129, 0.25)",
                  padding: "3px 8px",
                  borderRadius: 6,
                  fontWeight: 700,
                }}
              >
                🔒 SECURE
              </span>
            </div>
            <p style={{ margin: "6px 0 0", color: "#94A3B8", fontSize: "0.8125rem", lineHeight: 1.45 }}>
              {authStep === "credentials"
                ? "Enter your credentials to access branch routing, staff controls, and lead queues."
                : `Enter the 6-digit OTP code dispatched to ${maskedEmail || identifier}.`}
            </p>
          </div>

          {/* Error Message Alert */}
          {error && (
            <div
              style={{
                background: "rgba(220, 38, 38, 0.15)",
                border: "1px solid rgba(239, 68, 68, 0.35)",
                color: "#FCA5A5",
                padding: "9px 12px",
                borderRadius: 8,
                fontSize: "0.75rem",
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                lineHeight: 1.4,
                marginBottom: 14,
              }}
            >
              <span style={{ fontSize: "1rem" }}>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          {authStep === "credentials" ? (
            <form onSubmit={handleSubmit} autoComplete="off" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Email / Username Field */}
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <label
                  style={{
                    color: "#E2E8F0",
                    fontSize: "0.78125rem",
                    fontWeight: 600,
                    letterSpacing: "0.01em",
                  }}
                >
                  Manager Email or Username
                </label>
                <div style={{ position: "relative" }}>
                  <span
                    style={{
                      position: "absolute",
                      left: 12,
                      top: "50%",
                      transform: "translateY(-50%)",
                      fontSize: "0.9rem",
                      color: "#94A3B8",
                      pointerEvents: "none",
                    }}
                  >
                    👤
                  </span>
                  <input
                    type="text"
                    autoComplete="off"
                    value={identifier}
                    onChange={e => {
                      setIdentifier(e.target.value);
                      setError("");
                    }}
                    placeholder="Enter manager email or username"
                    required
                    disabled={loading}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      background: "rgba(2, 20, 20, 0.65)",
                      border: "1px solid rgba(255, 255, 255, 0.12)",
                      borderRadius: 8,
                      color: "#FFFFFF",
                      padding: "10px 14px 10px 36px",
                      fontSize: "0.85rem",
                      outline: "none",
                      transition: "all 0.15s ease",
                    }}
                    onFocus={e => (e.target.style.borderColor = "#0d9488")}
                    onBlur={e => (e.target.style.borderColor = "rgba(255, 255, 255, 0.12)")}
                  />
                </div>
              </div>

              {/* Password Field */}
              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label
                    style={{
                      color: "#E2E8F0",
                      fontSize: "0.78125rem",
                      fontWeight: 600,
                      letterSpacing: "0.01em",
                    }}
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPass(p => !p)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "#2DD4BF",
                      fontSize: "0.72rem",
                      cursor: "pointer",
                      padding: 0,
                      fontWeight: 600,
                    }}
                  >
                    {showPass ? "Hide" : "Show"}
                  </button>
                </div>
                <div style={{ position: "relative" }}>
                  <span
                    style={{
                      position: "absolute",
                      left: 12,
                      top: "50%",
                      transform: "translateY(-50%)",
                      fontSize: "0.9rem",
                      color: "#94A3B8",
                      pointerEvents: "none",
                    }}
                  >
                    🔑
                  </span>
                  <input
                    type={showPass ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={e => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                    placeholder="Enter your password"
                    required
                    disabled={loading}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      background: "rgba(2, 20, 20, 0.65)",
                      border: "1px solid rgba(255, 255, 255, 0.12)",
                      borderRadius: 8,
                      color: "#FFFFFF",
                      padding: "10px 14px 10px 36px",
                      fontSize: "0.85rem",
                      outline: "none",
                      transition: "all 0.15s ease",
                    }}
                    onFocus={e => (e.target.style.borderColor = "#0d9488")}
                    onBlur={e => (e.target.style.borderColor = "rgba(255, 255, 255, 0.12)")}
                  />
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "11px",
                  fontSize: "0.875rem",
                  fontWeight: 700,
                  color: "#FFFFFF",
                  background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                  borderRadius: 8,
                  boxShadow: "0 4px 16px rgba(13, 148, 136, 0.35)",
                  cursor: loading ? "not-allowed" : "pointer",
                  transition: "all 0.15s ease",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  marginTop: 4,
                }}
              >
                {loading ? "Signing In…" : "Sign In as Manager →"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} autoComplete="off" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div
                style={{
                  background: "rgba(13, 148, 136, 0.16)",
                  border: "1px solid rgba(20, 184, 166, 0.35)",
                  borderRadius: 8,
                  padding: "10px 12px",
                  color: "#2DD4BF",
                  fontSize: "0.78125rem",
                }}
              >
                Password verified! Enter the 6-digit OTP code sent to your registered manager email.
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                <label
                  style={{
                    color: "#E2E8F0",
                    fontSize: "0.78125rem",
                    fontWeight: 600,
                    letterSpacing: "0.01em",
                  }}
                >
                  6-Digit OTP Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  autoFocus
                  autoComplete="off"
                  value={otp}
                  onChange={e => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••••"
                  required
                  disabled={loading}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    background: "rgba(2, 20, 20, 0.65)",
                    border: "1px solid #14B8A6",
                    borderRadius: 8,
                    color: "#FFFFFF",
                    padding: "12px 14px",
                    fontSize: "1.2rem",
                    textAlign: "center",
                    letterSpacing: "8px",
                    fontWeight: 700,
                    outline: "none",
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={loading || otp.length < 4}
                style={{
                  width: "100%",
                  padding: "11px",
                  fontSize: "0.875rem",
                  fontWeight: 700,
                  color: "#FFFFFF",
                  background: "linear-gradient(135deg, #059669 0%, #0d9488 100%)",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                  borderRadius: 8,
                  boxShadow: "0 4px 16px rgba(16, 185, 129, 0.35)",
                  cursor: loading ? "not-allowed" : "pointer",
                  marginTop: 4,
                }}
              >
                {loading ? "Verifying OTP…" : "Verify OTP & Enter Operations Desk →"}
              </button>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.75rem", marginTop: 4 }}>
                <button
                  type="button"
                  onClick={() => {
                    setAuthStep("credentials");
                    setOtp("");
                    setError("");
                  }}
                  style={{ background: "none", border: "none", color: "#94A3B8", cursor: "pointer", padding: 0, textDecoration: "underline" }}
                >
                  ← Back to Login
                </button>

                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resendTimer > 0}
                  style={{
                    background: "none",
                    border: "none",
                    color: resendTimer > 0 ? "#64748B" : "#2DD4BF",
                    fontWeight: 600,
                    cursor: resendTimer > 0 ? "default" : "pointer",
                    padding: 0,
                  }}
                >
                  {resendTimer > 0 ? `Resend in ${resendTimer}s` : "Resend OTP Code"}
                </button>
              </div>
            </form>
          )}


        </div>

        <div style={{ textAlign: "center", marginTop: 20 }}>
          <p style={{ margin: 0, fontSize: "0.75rem", color: "#64748B" }}>
            Friendly Salary Financial Technologies · Operations &amp; LOS Management
          </p>
          <p style={{ margin: "3px 0 0", fontSize: "0.6875rem", color: "#475569" }}>
            Authorized Branch Manager Access Only · IP &amp; Device Monitored
          </p>
        </div>
      </div>
    </div>
  );
}

export default LoginScreen;
