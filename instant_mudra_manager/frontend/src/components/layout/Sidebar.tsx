import { Page } from "../../types";
import { NAV } from "../../data/constants";
import logoImg from "../../assets/friendlysalary-logo.png";

export function Sidebar({
  active,
  onNav,
  collapsed,
  onToggle,
  adminUser,
  onOpenProfile,
  mobileOpen,
  onCloseMobile,
}: {
  active: Page;
  onNav: (p: Page) => void;
  collapsed: boolean;
  onToggle: () => void;
  adminUser?: { name: string; email: string } | null;
  onOpenProfile?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}) {
  const adminName = adminUser?.name || "Branch Manager";
  const adminEmail = adminUser?.email || "branchmanager@friendlysalary.com";
  const initials = adminName
    .split(" ")
    .map(w => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() || "BM";

  const handleItemClick = (key: Page) => {
    onNav(key);
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const handleProfileClick = () => {
    if (onOpenProfile) onOpenProfile();
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <aside className={`sidebar${collapsed ? " collapsed" : ""}${mobileOpen ? " mobile-open" : ""}`}>
      {/* Sidebar Header / Logo */}
      <div
        style={{
          padding: collapsed ? "14px 0" : "12px 14px",
          borderBottom: "1px solid rgba(255, 255, 255, 0.07)",
          display: "flex",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "space-between",
          gap: 8,
          transition: "padding 0.22s cubic-bezier(0.16, 1, 0.3, 1)",
          background: "rgba(0, 0, 0, 0.14)",
          minHeight: 70,
          flexShrink: 0,
        }}
      >
        {collapsed ? (
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              background: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 2px 10px rgba(0,0,0,0.25)",
              padding: 4,
              cursor: "pointer",
            }}
            onClick={onToggle}
            title="Expand Sidebar"
          >
            <img src="./favicon.png" alt="FS" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          </div>
        ) : (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                flex: 1,
                minWidth: 0,
                cursor: "pointer",
                padding: "2px 0"
              }}
              onClick={() => handleItemClick("dashboard")}
              title="Friendly Salary · Branch Manager Desk"
            >
              <img
                src={logoImg}
                alt="Friendly Salary"
                style={{
                  height: 44,
                  maxWidth: "100%",
                  width: "auto",
                  objectFit: "contain",
                  display: "block"
                }}
              />
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {/* Close Button on Mobile Drawer */}
              {onCloseMobile && (
                <button
                  onClick={onCloseMobile}
                  className="header-hamburger"
                  title="Close Navigation"
                  style={{
                    display: mobileOpen ? "flex" : undefined,
                    background: "rgba(255,255,255,0.08)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    color: "#FFFFFF",
                    width: 28,
                    height: 28,
                    borderRadius: 6,
                    fontSize: "0.85rem",
                  }}
                >
                  ✕
                </button>
              )}
              {/* Collapse Button for Desktop */}
              <button
                onClick={onToggle}
                className="hide-on-desktop-drawer"
                title="Collapse Sidebar"
                style={{
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  borderRadius: 6,
                  color: "#94A3B8",
                  cursor: "pointer",
                  padding: "4px 6px",
                  fontSize: "0.68rem",
                  transition: "all 0.14s ease",
                }}
                onMouseEnter={e => {
                  const el = e.currentTarget;
                  el.style.background = "rgba(255,255,255,0.12)";
                  el.style.color = "#fff";
                }}
                onMouseLeave={e => {
                  const el = e.currentTarget;
                  el.style.background = "rgba(255,255,255,0.06)";
                  el.style.color = "#94A3B8";
                }}
              >
                ◀
              </button>
            </div>
          </>
        )}
      </div>

      {collapsed && (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            padding: "8px 0",
            borderBottom: "1px solid rgba(255,255,255,0.05)",
            flexShrink: 0,
          }}
        >
          <button
            onClick={onToggle}
            title="Expand Sidebar"
            style={{
              background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 6,
              color: "#94A3B8",
              cursor: "pointer",
              padding: "4px 8px",
              fontSize: "0.68rem",
            }}
          >
            ▶
          </button>
        </div>
      )}

      {/* Navigation Groups */}
      <div
        className="sidebar-nav-container"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
          padding: collapsed ? "8px 0" : "10px 0 20px",
        }}
      >
        {NAV.map(g => (
          <div key={g.group} style={{ marginBottom: 6 }}>
            {!collapsed && (
              <div
                style={{
                  padding: "10px 16px 4px",
                  fontSize: "0.625rem",
                  fontWeight: 700,
                  color: "#64748B",
                  letterSpacing: "0.08em",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
                className="nav-group-label"
              >
                <span>{g.group}</span>
                {g.badge && (
                  <span
                    style={{
                      fontSize: "0.52rem",
                      fontWeight: 800,
                      color: g.badgeColor || "#3B82F6",
                      background: (g.badgeColor || "#3B82F6") + "18",
                      border: `1px solid ${(g.badgeColor || "#3B82F6")}30`,
                      padding: "1px 5px",
                      borderRadius: 4,
                      letterSpacing: "0.04em",
                    }}
                  >
                    {g.badge}
                  </span>
                )}
              </div>
            )}
            {collapsed && <div style={{ height: 6 }} />}
            {g.items.map(item => {
              const isRejected = item.k === "rejected_loans";
              const hasBadge = item.badge || isRejected;
              return (
                <div key={item.k} className="nav-item-wrap">
                  <button
                    className={`nav-item${active === item.k ? " active" : ""}`}
                    onClick={() => handleItemClick(item.k)}
                    style={
                      isRejected && active !== "rejected_loans"
                        ? { color: "#FDA4AF" }
                        : undefined
                    }
                  >
                    <span className="nav-icon">{item.icon}</span>
                    <span
                      className="nav-label"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {item.label}
                      </span>
                      {hasBadge && (
                        <span
                          style={{
                            fontSize: "0.56rem",
                            background: item.badgeColor ? `${item.badgeColor}20` : "rgba(239, 68, 68, 0.2)",
                            color: item.badgeColor || "#EF4444",
                            border: `1px solid ${item.badgeColor ? `${item.badgeColor}40` : "rgba(239, 68, 68, 0.35)"}`,
                            padding: "1px 5px",
                            borderRadius: 4,
                            fontWeight: 800,
                            letterSpacing: "0.04em",
                            marginLeft: 4,
                          }}
                        >
                          {item.badge || (isRejected ? "LIVE" : "LOG")}
                        </span>
                      )}
                    </span>
                  </button>
                  <div className="nav-tooltip">{item.label}</div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Sidebar User Footer */}
      <div
        style={{
          borderTop: "1px solid rgba(255,255,255,0.07)",
          padding: collapsed ? "10px 0" : "12px 14px",
          display: "flex",
          justifyContent: collapsed ? "center" : "flex-start",
          background: "rgba(0,0,0,0.15)",
          flexShrink: 0,
        }}
      >
        {collapsed ? (
          <button
            onClick={handleProfileClick}
            title={`${adminName} (${adminEmail}) — Click to view Profile & Security`}
            style={{
              position: "relative",
              width: 32,
              height: 32,
              background: "linear-gradient(135deg, #4F46E5 0%, #4338CA 100%)",
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              color: "#fff",
              fontSize: "0.72rem",
              border: "1.5px solid rgba(255,255,255,0.18)",
              cursor: "pointer",
              padding: 0,
            }}
          >
            {initials}
            <span
              style={{
                position: "absolute",
                bottom: 0,
                right: 0,
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: "#10B981",
                border: "2px solid #091024",
              }}
            />
          </button>
        ) : (
          <div
            onClick={handleProfileClick}
            title="Click to view Manager Profile & Security Settings"
            style={{
              background: "rgba(255, 255, 255, 0.04)",
              border: "1px solid rgba(255, 255, 255, 0.07)",
              borderRadius: 8,
              padding: "8px 10px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              width: "100%",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = "rgba(13, 148, 136, 0.15)";
              e.currentTarget.style.borderColor = "rgba(13, 148, 136, 0.35)";
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = "rgba(255, 255, 255, 0.04)";
              e.currentTarget.style.borderColor = "rgba(255, 255, 255, 0.07)";
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
              <div
                style={{
                  position: "relative",
                  width: 30,
                  height: 30,
                  background: "linear-gradient(135deg, #0d9488 0%, #0f766e 100%)",
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  color: "#fff",
                  fontSize: "0.72rem",
                  flexShrink: 0,
                  border: "1.5px solid rgba(255,255,255,0.18)",
                }}
              >
                {initials}
                <span
                  style={{
                    position: "absolute",
                    bottom: -1,
                    right: -1,
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "#10B981",
                    border: "2px solid #0B132B",
                  }}
                />
              </div>
              <div className="sidebar-user-info" style={{ minWidth: 0 }}>
                <div style={{ color: "#F8FAFC", fontSize: "0.78rem", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {adminName}
                </div>
                {(adminUser as any)?.branch_name && (
                  <div style={{ color: "#2dd4bf", fontSize: "0.62rem", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    🏛️ {(adminUser as any).branch_name}
                  </div>
                )}
                <div style={{ color: "#64748B", fontSize: "0.65rem", fontFamily: "var(--mono)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {adminEmail}
                </div>
              </div>
            </div>
            <span style={{ fontSize: "0.75rem", color: "#64748B", flexShrink: 0 }}>⚙️</span>
          </div>
        )}
      </div>
    </aside>
  );
}
