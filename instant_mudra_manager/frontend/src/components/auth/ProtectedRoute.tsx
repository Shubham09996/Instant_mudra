import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import logoImg from "../../assets/friendlysalary-logo.png";

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          width: "100vw",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "radial-gradient(ellipse at 50% 20%, #1E1B4B 0%, #0F0E26 60%, #060512 100%)",
          color: "#FFFFFF",
          gap: 16,
          fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          <img
            src={logoImg}
            alt="Friendly Salary"
            style={{
              height: 52,
              maxWidth: 240,
              objectFit: "contain",
              filter: "drop-shadow(0 6px 20px rgba(0,0,0,0.5))",
            }}
          />
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: "50%",
              border: "3px solid rgba(15, 118, 110, 0.2)",
              borderTopColor: "#0f766e",
              animation: "spin 0.8s linear infinite",
            }}
          />
          <style>{`
            @keyframes spin {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
          `}</style>
          <div style={{ fontSize: "0.8125rem", color: "#A5B4FC", fontWeight: 600, letterSpacing: "0.03em" }}>
            Verifying Manager Session…
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
}

export default ProtectedRoute;
