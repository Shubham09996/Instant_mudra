import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";
import { MainLayout } from "./components/layout/MainLayout";
import { LoginScreen } from "./components/auth/LoginScreen";
import authService, { AdminUser } from "./services/authService";
import { LanguageProvider } from "./context/LanguageContext";

import { DashboardPage } from "./pages/DashboardPage";
import { UsersPage } from "./pages/UsersPage";
import { CustomersPage } from "./pages/CustomersPage";
import { LoansPage } from "./pages/LoansPage";
import { ClosedLoansPage } from "./pages/ClosedLoansPage";
import { ReloansPage } from "./pages/ReloansPage";
import { RejectedLoansPage } from "./pages/RejectedLoansPage";
import { CreditPage } from "./pages/CreditPage";
import { TelecallerPage } from "./pages/TelecallerPage";
import { AccountantPage } from "./pages/AccountantPage";
import { TelecallerAttendancePage } from "./pages/TelecallerAttendancePage";
import { TeamPanelPage } from "./pages/TeamPanelPage";
import { AuditPage } from "./pages/AuditPage";
import { ReportsPage } from "./pages/ReportsPage";
import { ApiLogsPage } from "./pages/ApiLogsPage";
import { DocumentPreviewPage } from "./pages/DocumentPreviewPage";
import { BranchesPage } from "./pages/BranchesPage";
import { ActionTrackerPage } from "./pages/ActionTrackerPage";
import { StaffLoginActivityPage } from "./pages/StaffLoginActivityPage";

function LoginWrapper() {
  const navigate = useNavigate();

  const handleLoginSuccess = (user: AdminUser) => {
    navigate("/dashboard", { replace: true });
  };

  if (authService.isAuthenticated()) {
    return <Navigate to="/dashboard" replace />;
  }

  return <LoginScreen onLogin={handleLoginSuccess} />;
}

export default function App() {
  // Automatically detect if running inside a subfolder like /admin or /adminpanel
  const getBasename = () => {
    if (typeof window === "undefined") return undefined;
    const pathname = window.location.pathname.toLowerCase();
    if (pathname.startsWith("/adminpanel")) {
      const match = window.location.pathname.match(/^\/([^\/]+)/);
      return match ? `/${match[1]}` : undefined;
    }
    if (pathname.startsWith("/admin")) {
      return "/admin";
    }
    return undefined;
  };

  return (
    <LanguageProvider>
      <BrowserRouter basename={getBasename()}>
        <Routes>
          {/* Public Login Route */}
          <Route path="/login" element={<LoginWrapper />} />

          {/* Standalone Zero-Trust Secure Document Preview Routes */}
          <Route path="/document-preview" element={<DocumentPreviewPage />} />
          <Route path="/preview-doc" element={<DocumentPreviewPage />} />
          <Route path="/view-document" element={<DocumentPreviewPage />} />

          {/* Authenticated Payday Admin Application Layout */}
          <Route element={<MainLayout />}>

            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/live_status" element={<ActionTrackerPage />} />
            <Route path="/action_tracker" element={<ActionTrackerPage />} />
            <Route path="/live-tracker" element={<ActionTrackerPage />} />
            <Route path="/live-status" element={<ActionTrackerPage />} />
            <Route path="/action-tracker" element={<ActionTrackerPage />} />

            {/* LOS (Loan Origination System) Routes */}
            <Route path="/telecaller" element={<TeamPanelPage panelKey="telecaller" />} />
            <Route path="/telecaller_tracking" element={<TelecallerAttendancePage />} />
            <Route path="/telecaller-tracking" element={<TelecallerAttendancePage />} />
            <Route path="/telecaller-attendance" element={<TelecallerAttendancePage />} />
            <Route path="/telecaller_attendance" element={<TelecallerAttendancePage />} />
            <Route path="/telecaller-monitoring" element={<TelecallerAttendancePage />} />
            <Route path="/telecaller/tracking" element={<TelecallerAttendancePage />} />
            <Route path="/telecaller/attendance" element={<TelecallerAttendancePage />} />
            <Route path="/credit" element={<TeamPanelPage panelKey="credit" />} />
            <Route path="/underwriting" element={<TeamPanelPage panelKey="credit" />} />
            <Route path="/fcu" element={<Navigate to="/credit" replace />} />
            <Route path="/field" element={<TeamPanelPage panelKey="field" />} />
            <Route path="/sanction" element={<TeamPanelPage panelKey="sanction" />} />
            <Route path="/sanction_team" element={<TeamPanelPage panelKey="sanction" />} />
            <Route path="/sanction-team" element={<TeamPanelPage panelKey="sanction" />} />
            <Route path="/rejected_loans" element={<RejectedLoansPage />} />
            <Route path="/rejected-loans" element={<RejectedLoansPage />} />
            <Route path="/rejected" element={<RejectedLoansPage />} />

            {/* LMS (Loan Management System) Routes */}
            <Route path="/accountant" element={<AccountantPage />} />
            <Route path="/accounts" element={<AccountantPage />} />
            <Route path="/disbursement" element={<AccountantPage />} />
            <Route path="/payouts" element={<AccountantPage />} />
            <Route path="/loans" element={<LoansPage />} />
            <Route path="/closed_loans" element={<ClosedLoansPage />} />
            <Route path="/closed-loans" element={<ClosedLoansPage />} />
            <Route path="/loans/closed" element={<ClosedLoansPage />} />
            <Route path="/reloans" element={<ReloansPage />} />
            <Route path="/repeat-loans" element={<ReloansPage />} />
            <Route path="/repeat_loans" element={<ReloansPage />} />
            <Route path="/loans/reloans" element={<ReloansPage />} />

            {/* LCS (Loan Collection System) Routes */}
            <Route path="/collection" element={<TeamPanelPage panelKey="collection" />} />
            <Route path="/collection_manager" element={<TeamPanelPage panelKey="collection_manager" />} />
            <Route path="/collection-manager" element={<TeamPanelPage panelKey="collection_manager" />} />
            <Route path="/recovery" element={<TeamPanelPage panelKey="collection" />} />

            {/* Master Directories & Admin */}
            <Route path="/branches" element={<BranchesPage />} />
            <Route path="/branch" element={<BranchesPage />} />
            <Route path="/distribution" element={<BranchesPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/dsa" element={<Navigate to="/dashboard" replace />} />
            <Route path="/users" element={<UsersPage />} />
            <Route path="/staff" element={<UsersPage />} />
            <Route path="/staff_logins" element={<StaffLoginActivityPage />} />
            <Route path="/staff-logins" element={<StaffLoginActivityPage />} />
            <Route path="/staff-activity" element={<StaffLoginActivityPage />} />
            <Route path="/staff_activity" element={<StaffLoginActivityPage />} />
            <Route path="/staff-sessions" element={<StaffLoginActivityPage />} />
            <Route path="/staff_sessions" element={<StaffLoginActivityPage />} />
            <Route path="/login-activity" element={<StaffLoginActivityPage />} />
            <Route path="/login_activity" element={<StaffLoginActivityPage />} />

            {/* Reports & Governance */}
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/audit" element={<AuditPage />} />
            <Route path="/activity" element={<AuditPage />} />
            <Route path="/logs" element={<AuditPage />} />
            <Route path="/api-logs" element={<ApiLogsPage />} />
            <Route path="/api_logs" element={<ApiLogsPage />} />
            <Route path="/apilogs" element={<ApiLogsPage />} />
            <Route path="/api-usage" element={<ApiLogsPage />} />

            {/* Dynamic Panel Routes fallback */}
            <Route path="/panels/dsa" element={<Navigate to="/dashboard" replace />} />
            <Route path="/panels/accountant" element={<AccountantPage />} />
            <Route path="/panels/accounts" element={<AccountantPage />} />
            <Route path="/panels/telecaller" element={<TeamPanelPage panelKey="telecaller" />} />
            <Route path="/panels/credit" element={<TeamPanelPage panelKey="credit" />} />
            <Route path="/panels/sanction" element={<TeamPanelPage panelKey="sanction" />} />
            <Route path="/panels/fcu" element={<Navigate to="/panels/credit" replace />} />
            <Route path="/panels/:panelKey" element={<TeamPanelPage />} />

            {/* Legacy Clean Redirects */}
            <Route path="/search" element={<Navigate to="/dashboard" replace />} />
            <Route path="/applications" element={<Navigate to="/telecaller" replace />} />
            <Route path="/analytics" element={<Navigate to="/dashboard" replace />} />
            <Route path="/products" element={<Navigate to="/dashboard" replace />} />
            <Route path="/workflow" element={<Navigate to="/dashboard" replace />} />
            <Route path="/integrations" element={<Navigate to="/dashboard" replace />} />
            <Route path="/security" element={<Navigate to="/users" replace />} />
            <Route path="/settings" element={<Navigate to="/dashboard" replace />} />

            {/* Catch-all */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
  );
}

