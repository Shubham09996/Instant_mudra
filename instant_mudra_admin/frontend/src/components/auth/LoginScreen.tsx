import React, { useState } from "react";
import logoImg from "../../assets/friendlysalary-logo.png";
import authService, { AdminUser } from "../../services/authService";

export function LoginScreen({
  onLogin,
}: {
  onLogin: (user: AdminUser) => void;
}) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setError("Please enter both email/username and password");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const result = await authService.login(identifier.trim(), password);

      if (result.success && result.admin) {
        onLogin(result.admin);
      } else {
        setError(result.message || "Login failed. Please check your credentials.");
        setLoading(false);
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred during login. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="login-bg">
      <div style={{ position: "relative", zIndex: 1, width: "100%", maxWidth: 420, padding: "0 20px" }}>
        {/* Brand Header */}
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ display: "inline-block", marginBottom: 8 }}>
            <img
              src={logoImg}
              alt="Friendly Salary"
              style={{ height: 60, maxWidth: 280, objectFit: "contain", filter: "drop-shadow(0 4px 16px rgba(0,0,0,0.4))" }}
            />
          </div>
          <p style={{ margin: "2px 0 0", color: "#94A3B8", fontSize: "0.8125rem", fontWeight: 500 }}>
            Master Loan Operations · Admin Portal
          </p>
        </div>

        {/* Glassmorphism Auth Card */}
        <div
          style={{
            background: "rgba(4, 47, 46, 0.88)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            border: "1px solid rgba(255, 255, 255, 0.12)",
            borderRadius: 16,
            padding: "30px 26px",
            boxShadow: "0 24px 64px -12px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(13, 148, 136, 0.15)",
          }}
        >
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <h2 style={{ margin: 0, color: "#FFFFFF", fontSize: "1.125rem", fontWeight: 700 }}>
                Admin Portal Sign In
              </h2>
              <span
                style={{
                  fontSize: "0.625rem",
                  fontWeight: 700,
                  color: "#2DD4BF",
                  background: "rgba(20, 184, 166, 0.15)",
                  border: "1px solid rgba(20, 184, 166, 0.3)",
                  padding: "2px 6px",
                  borderRadius: 4,
                  letterSpacing: "0.04em"
                }}
              >
                MULTI-USER READY
              </span>
            </div>
            <p style={{ margin: 0, color: "#94A3B8", fontSize: "0.8125rem" }}>
              Enter your email or username and password to log in
            </p>
          </div>

          {error && (
            <div
              style={{
                background: "rgba(239, 68, 68, 0.12)",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                borderRadius: 8,
                padding: "9px 12px",
                fontSize: "0.78125rem",
                color: "#FCA5A5",
                fontWeight: 500,
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 14,
              }}
            >
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="on" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="form-group">
              <label className="form-label" style={{ color: "#CBD5E1", fontSize: "0.75rem", fontWeight: 600 }}>
                Email / Username
              </label>
              <input
                className="input"
                style={{
                  background: "rgba(255, 255, 255, 0.05)",
                  border: "1px solid rgba(255, 255, 255, 0.12)",
                  color: "#FFFFFF",
                  padding: "10px 13px",
                  borderRadius: 8,
                  fontSize: "0.85rem",
                }}
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={e => {
                  setIdentifier(e.target.value);
                  setError("");
                }}
                placeholder="e.g. admin@friendlysalary.com or username"
                required
                disabled={loading}
                autoFocus
              />
            </div>

            <div className="form-group">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <label className="form-label" style={{ color: "#CBD5E1", fontSize: "0.75rem", fontWeight: 600, margin: 0 }}>
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPass(p => !p)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#94A3B8",
                    fontSize: "0.6875rem",
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  {showPass ? "Hide" : "Show"}
                </button>
              </div>
              <input
                className="input"
                style={{
                  background: "rgba(255, 255, 255, 0.05)",
                  border: "1px solid rgba(255, 255, 255, 0.12)",
                  color: "#FFFFFF",
                  padding: "10px 13px",
                  borderRadius: 8,
                  fontSize: "0.85rem",
                }}
                type={showPass ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={e => {
                  setPassword(e.target.value);
                  setError("");
                }}
                placeholder="Enter password"
                required
                disabled={loading}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-md"
              disabled={loading}
              style={{
                justifyContent: "center",
                padding: "12px",
                width: "100%",
                fontSize: "0.875rem",
                borderRadius: 8,
                marginTop: 6,
                fontWeight: 700,
                background: "linear-gradient(135deg, #0d9488 0%, #0f766e 60%, #042f2e 100%)",
                boxShadow: "0 4px 16px rgba(13, 148, 136, 0.35)",
                cursor: loading ? "not-allowed" : "pointer",
                opacity: loading ? 0.75 : 1
              }}
            >
              {loading ? "Authenticating Session…" : "Sign In to Admin Portal →"}
            </button>
          </form>

          <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid rgba(255, 255, 255, 0.08)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
              Concurrent multi-user sessions active
            </span>
            <span style={{ fontSize: "0.7rem", color: "#2DD4BF", fontWeight: 600 }}>
              ● 2FA OTP Bypassed
            </span>
          </div>
        </div>

        <p style={{ textAlign: "center", marginTop: 18, fontSize: "0.72rem", color: "#475569" }}>
          Friendly Salary Secure Admin Portal · Enterprise Grade
        </p>
      </div>
    </div>
  );
}

export default LoginScreen;
