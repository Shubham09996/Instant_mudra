import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { MainLayout } from "./components/layout/MainLayout";
import { LoginScreen } from "./components/auth/LoginScreen";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { AuthProvider } from "./context/AuthContext";
import { LanguageProvider } from "./context/LanguageContext";

const DashboardPage = lazy(() => import("./pages/DashboardPage").then(m => ({ default: m.DashboardPage })));
const UsersPage = lazy(() => import("./pages/UsersPage").then(m => ({ default: m.UsersPage })));
const CustomersPage = lazy(() => import("./pages/CustomersPage").then(m => ({ default: m.CustomersPage })));
const BranchesPage = lazy(() => import("./pages/BranchesPage").then(m => ({ default: m.BranchesPage })));
const LoansPage = lazy(() => import("./pages/LoansPage").then(m => ({ default: m.LoansPage })));
const ClosedLoansPage = lazy(() => import("./pages/ClosedLoansPage").then(m => ({ default: m.ClosedLoansPage })));
const ReloansPage = lazy(() => import("./pages/ReloansPage").then(m => ({ default: m.ReloansPage })));
const RejectedLoansPage = lazy(() => import("./pages/RejectedLoansPage").then(m => ({ default: m.RejectedLoansPage })));
const DSAPage = lazy(() => import("./pages/DSAPage").then(m => ({ default: m.DSAPage })));
const FCUPage = lazy(() => import("./pages/FCUPage").then(m => ({ default: m.FCUPage })));
const CreditPage = lazy(() => import("./pages/CreditPage").then(m => ({ default: m.CreditPage })));
const TelecallerPage = lazy(() => import("./pages/TelecallerPage").then(m => ({ default: m.TelecallerPage })));
const AccountantPage = lazy(() => import("./pages/AccountantPage").then(m => ({ default: m.AccountantPage })));
const TelecallerAttendancePage = lazy(() => import("./pages/TelecallerAttendancePage").then(m => ({ default: m.TelecallerAttendancePage })));
const TeamPanelPage = lazy(() => import("./pages/TeamPanelPage").then(m => ({ default: m.TeamPanelPage })));
const AuditPage = lazy(() => import("./pages/AuditPage").then(m => ({ default: m.AuditPage })));
const ReportsPage = lazy(() => import("./pages/ReportsPage").then(m => ({ default: m.ReportsPage })));
const ApiLogsPage = lazy(() => import("./pages/ApiLogsPage").then(m => ({ default: m.ApiLogsPage })));
const LoanCalculatorPage = lazy(() => import("./pages/LoanCalculatorPage").then(m => ({ default: m.LoanCalculatorPage })));
const DocumentPreviewPage = lazy(() => import("./pages/DocumentPreviewPage").then(m => ({ default: m.DocumentPreviewPage })));

import { getAppBasename } from "./services/apiConfig";

export default function App() {
  const basename = getAppBasename() || undefined;

  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter basename={basename}>
          <Suspense fallback={null}>
            <Routes>
              {/* Public Manager Login Route */}
              <Route path="/login" element={<LoginScreen />} />

            {/* Standalone Zero-Trust Secure Document Preview Routes (Internal Zero-Trust Gate) */}
            <Route path="/document-preview" element={<DocumentPreviewPage />} />
            <Route path="/preview-doc" element={<DocumentPreviewPage />} />
            <Route path="/view-document" element={<DocumentPreviewPage />} />

            {/* Authenticated Manager Panel Routes (Guarded by ProtectedRoute) */}
            <Route element={<ProtectedRoute />}>
              <Route element={<MainLayout />}>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/calculator" element={<LoanCalculatorPage />} />
                <Route path="/loan-calculator" element={<LoanCalculatorPage />} />
                <Route path="/loan_calculator" element={<LoanCalculatorPage />} />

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
                <Route path="/closed" element={<ClosedLoansPage />} />
                <Route path="/reloans" element={<ReloansPage />} />
                <Route path="/repeat-loans" element={<ReloansPage />} />
                <Route path="/repeat_loans" element={<ReloansPage />} />
                <Route path="/loans/reloans" element={<ReloansPage />} />
                <Route path="/reloan_loans" element={<ReloansPage />} />
                <Route path="/reloan-loans" element={<ReloansPage />} />
                <Route path="/reloan" element={<ReloansPage />} />

                {/* LCS (Loan Collection System) Routes */}
                <Route path="/collection" element={<TeamPanelPage panelKey="collection" />} />
                <Route path="/collection_manager" element={<TeamPanelPage panelKey="collection_manager" />} />
                <Route path="/collection-manager" element={<TeamPanelPage panelKey="collection_manager" />} />
                <Route path="/recovery" element={<TeamPanelPage panelKey="collection" />} />

                {/* Master Directories & Admin */}
                <Route path="/branches" element={<BranchesPage />} />
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/dsa" element={<Navigate to="/dashboard" replace />} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/staff" element={<UsersPage />} />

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
                <Route path="/panels/dsa" element={<DSAPage />} />
                <Route path="/panels/accountant" element={<AccountantPage />} />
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

                {/* Catch-all redirect to Dashboard */}
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
