import { useState, useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { AdminProfileModal } from "./AdminProfileModal";
import { PAGE_TITLES } from "../../data/constants";
import { Page } from "../../types";
import authService, { AdminUser } from "../../services/authService";

export function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(() => authService.getCurrentUser());
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      navigate("/login", { replace: true });
    } else {
      authService.getProfile().then(user => {
        if (!user) {
          navigate("/login", { replace: true });
        } else {
          setAdminUser(user);
        }
      });
    }
  }, [navigate]);

  // Automatically close mobile drawer upon route navigation
  useEffect(() => {
    setMobileDrawerOpen(false);
  }, [location.pathname]);

  // Derive active page key from pathname (e.g. /customers -> customers)
  const pathKey = location.pathname.replace("/", "") || "dashboard";
  const activePage: Page = (pathKey.split("/")[0] as Page) || "dashboard";

  const meta = PAGE_TITLES[activePage] || {
    title: activePage.charAt(0).toUpperCase() + activePage.slice(1) + " Panel",
    sub: "Friendly Salary Enterprise Operations",
  };

  const handleNav = (p: Page) => {
    navigate(`/${p}`);
    setMobileDrawerOpen(false);
  };

  const handleLogout = () => {
    authService.logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="app-container">
      {/* Mobile Drawer Backdrop */}
      {mobileDrawerOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileDrawerOpen(false)}
          aria-label="Close navigation menu"
        />
      )}

      {/* Responsive Sidebar (Fixed desktop / slide-over mobile drawer) */}
      <Sidebar
        active={activePage}
        onNav={handleNav}
        collapsed={collapsed}
        onToggle={() => setCollapsed(c => !c)}
        adminUser={adminUser}
        onOpenProfile={() => setProfileModalOpen(true)}
        mobileOpen={mobileDrawerOpen}
        onCloseMobile={() => setMobileDrawerOpen(false)}
      />

      {/* Main Content Area */}
      <div className={`main-content${collapsed ? " collapsed" : ""}`}>
        <Header
          title={meta.title}
          sub={meta.sub}
          onLogout={handleLogout}
          onOpenProfile={() => setProfileModalOpen(true)}
          adminUser={adminUser}
          onToggleMobileMenu={() => setMobileDrawerOpen(o => !o)}
        >
          {activePage !== "dashboard" && (
            <button className="btn btn-ghost btn-sm" onClick={() => navigate("/dashboard")}>
              ◼ Dashboard
            </button>
          )}
        </Header>
        <div style={{ flex: 1, overflowY: "auto", minHeight: 0 }}>
          <Outlet context={{ onNav: handleNav }} />
        </div>
      </div>

      {/* Admin Profile & Security Dossier Modal */}
      <AdminProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        adminUser={adminUser}
        onLogout={handleLogout}
        onProfileUpdated={updated => setAdminUser(updated)}
      />
    </div>
  );
}

export default MainLayout;
