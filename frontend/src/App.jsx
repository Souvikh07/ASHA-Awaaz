import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './store/AuthContext';
import { ToastProvider, useToast } from './store/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NavShell } from './components/NavShell';
import { useOfflineQueue } from './hooks/useOfflineQueue';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';

// Lazy-load secondary tabs (including Recharts on Dashboard) for fast mobile first-load
const BeneficiariesPage = lazy(() =>
  import('./pages/BeneficiariesPage').then((m) => ({ default: m.BeneficiariesPage }))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);

function PageLoader() {
  return (
    <div className="space-y-3 py-4">
      <div className="h-24 rounded-3xl bg-slate-200/70 animate-pulse" />
      <div className="h-44 rounded-3xl bg-slate-200/70 animate-pulse" />
    </div>
  );
}

function AuthenticatedRoutes() {
  const { worker, loading } = useAuth();
  const { pushToast } = useToast();

  const { isOnline, queue, pendingCount, isSyncing, queueVisit, syncNow } = useOfflineQueue({
    onSynced: (synced, failed) => {
      pushToast(
        failed > 0
          ? `Synced ${synced} visit(s), ${failed} failed.`
          : `${synced} offline visit(s) synced successfully!`,
        failed > 0 ? 'info' : 'success'
      );
    },
    onSyncError: (msg) => pushToast(msg, 'error')
  });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <div className="w-12 h-12 rounded-full border-4 border-brand-100 border-t-brand-700 animate-spin" />
      </div>
    );
  }

  if (!worker) {
    return <LoginPage />;
  }

  return (
    <NavShell
      isOnline={isOnline}
      pendingCount={pendingCount}
      isSyncing={isSyncing}
      onSyncNow={syncNow}
    >
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                pendingCount={pendingCount}
                offlineQueue={queue}
                queueVisit={queueVisit}
                isOnline={isOnline}
              />
            }
          />
          <Route path="/beneficiaries" element={<BeneficiariesPage />} />
          <Route path="/history" element={<HistoryPage offlineQueue={queue} />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </NavShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ToastProvider>
          <AuthProvider>
            <AuthenticatedRoutes />
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
