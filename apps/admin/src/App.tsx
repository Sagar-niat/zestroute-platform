import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Button, PortalSwitcher, ThemeToggle, ToastProvider } from '@zestroute/ui';
import { Activity, IndianRupee, LogOut, Settings, Shield, Store, Truck } from 'lucide-react';
import { adminService, useAdminAuth } from './services/adminApi';
import { AdminAuthPage } from './pages/AuthPage';
import { OverviewPage } from './pages/OverviewPage';
import { OrdersDispatchPage } from './pages/OrdersDispatchPage';
import { EntitiesPage } from './pages/EntitiesPage';
import { FinanceMarketingPage } from './pages/FinanceMarketingPage';
import { SettingsAndAuditPage } from './pages/SettingsAndAuditPage';

const queryClient = new QueryClient();

const AdminShell: React.FC = () => {
  const { session, loading, reload } = useAdminAuth();
  const location = useLocation();

  if (loading) return <div className="min-h-dvh flex items-center justify-center text-sm">Loading ZestRoute HQ...</div>;
  if (!session) {
    return (
      <Routes>
        <Route path="/auth" element={<AdminAuthPage onAuthenticated={reload} />} />
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    );
  }

  const navItems = [
    { to: '/', label: 'Overview', icon: <Activity className="size-4" /> },
    { to: '/dispatch', label: 'Orders & Dispatch', icon: <Truck className="size-4" /> },
    { to: '/directory', label: 'Directory & KYC', icon: <Store className="size-4" /> },
    { to: '/finance', label: 'Finance & Promos', icon: <IndianRupee className="size-4" /> },
    { to: '/settings', label: 'Settings & Audit', icon: <Settings className="size-4" /> },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--zr-bg)]">
      <header className="sticky top-0 z-30 border-b border-[var(--zr-border)] bg-[var(--zr-surface)]">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="size-9 rounded-xl bg-[var(--zr-brand)] text-white flex items-center justify-center">
              <Shield className="size-5" />
            </span>
            <span className="font-extrabold">ZestRoute HQ</span>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold ${
                  location.pathname === item.to ? 'bg-[var(--zr-brand)]/12 text-[var(--zr-brand)]' : 'text-[var(--zr-text-muted)]'
                }`}
              >
                {item.icon} {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={() => void adminService.signOut().then(reload)}>
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/dispatch" element={<OrdersDispatchPage admin={session.profile} />} />
          <Route path="/directory" element={<EntitiesPage admin={session.profile} />} />
          <Route path="/finance" element={<FinanceMarketingPage admin={session.profile} />} />
          <Route path="/settings" element={<SettingsAndAuditPage admin={session.profile} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <PortalSwitcher current="admin" />
    </div>
  );
};

export const App: React.FC = () => (
  <QueryClientProvider client={queryClient}>
    <ToastProvider>
      <BrowserRouter>
        <AdminShell />
      </BrowserRouter>
    </ToastProvider>
  </QueryClientProvider>
);
