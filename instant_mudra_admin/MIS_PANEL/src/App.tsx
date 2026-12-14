import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { MisLayout } from './components/layout/MisLayout';
import { MisLoginPage } from './pages/MisLoginPage';
import { MisDashboardPage } from './pages/MisDashboardPage';
import { MisCatalogPage } from './pages/MisCatalogPage';
import { MisViewerPage } from './pages/MisViewerPage';
import { DailyMisPage } from './pages/DailyMisPage';
import { ExportCenterPage } from './pages/ExportCenterPage';
import { MisLeadSearchPage } from './pages/MisLeadSearchPage';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#042F2E',
          color: '#FFFFFF',
        }}
      >
        <div style={{ width: 44, height: 44, border: '3px solid #0D9488', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <p style={{ marginTop: 14, fontSize: '0.85rem', color: '#99F6E4', fontWeight: 600 }}>
          Authenticating Friendly Salary MIS Session...
        </p>
        <style>{`
          @keyframes spin {
            to { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  const basename = typeof window !== 'undefined' && window.location.pathname.startsWith('/mispanel')
    ? '/mispanel'
    : '';

  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          {/* Public Login Route */}
          <Route path="/login" element={<MisLoginPage />} />

          {/* Protected Application Routes */}
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <MisLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<MisDashboardPage />} />
            <Route path="daily-mis" element={<DailyMisPage />} />
            <Route path="lead-search" element={<MisLeadSearchPage />} />
            <Route path="catalog" element={<MisCatalogPage />} />
            <Route path="viewer" element={<MisViewerPage />} />
            <Route path="exports" element={<ExportCenterPage />} />
          </Route>

          {/* Wildcard Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;