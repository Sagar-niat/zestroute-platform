import React from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Button, NotificationBell, PortalSwitcher, ThemeToggle, ToastProvider } from '@zestroute/ui';
import { Bike, IndianRupee, LogOut, Navigation } from 'lucide-react';
import { deliveryService, useDeliveryAuth, useDeliverySnapshot } from './services/deliveryApi';
import { DeliveryAuthPage, PartnerOnboardingPage } from './pages/AuthAndOnboardingPage';
import { DashboardPage } from './pages/DashboardPage';
import { ActiveDeliveryPage } from './pages/ActiveDeliveryPage';
import { EarningsAndHistoryPage } from './pages/EarningsAndHistoryPage';

const queryClient = new QueryClient();

const DeliveryShell: React.FC = () => {
  const { session, loading, reload } = useDeliveryAuth();
  const db = useDeliverySnapshot();
  const location = useLocation();

  if (loading) return <div className="min-h-dvh flex items-center justify-center text-sm">Loading Rider App...</div>;
  if (!session) {
    return (
      <Routes>
        <Route path="/auth" element={<DeliveryAuthPage onAuthenticated={reload} />} />
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    );
  }

  const partner = db.delivery_partners.find((p) => p.user_id === session.profile.id) ?? null;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--zr-bg)]">
      <header className="sticky top-0 z-30 border-b border-[var(--zr-border)] bg-[var(--zr-surface)] zr-safe-top">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="size-9 rounded-xl bg-[var(--zr-brand)] text-white flex items-center justify-center">
              <Bike className="size-5" />
            </span>
            <span className="font-extrabold">ZestRoute Rider</span>
          </Link>
          <div className="flex items-center gap-2">
            <NotificationBell
              notifications={db.notifications.filter((n) => n.user_id === session.profile.id)}
              onMarkRead={(nid) => void deliveryService.markNotificationRead(nid)}
            />
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={() => void deliveryService.signOut().then(reload)}>
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6">
        {!partner ? (
          <PartnerOnboardingPage profile={session.profile} />
        ) : (
          <Routes>
            <Route path="/" element={<DashboardPage partner={partner} profile={session.profile} />} />
            <Route path="/active/:id" element={<ActiveDeliveryPage partner={partner} profile={session.profile} />} />
            <Route path="/earnings" element={<EarningsAndHistoryPage partner={partner} profile={session.profile} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>

      <div className="pb-14">
        <PortalSwitcher current="delivery" />
      </div>

      {partner && (
        <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-[var(--zr-border)] bg-[var(--zr-surface)] zr-safe-bottom">
          <div className="max-w-4xl mx-auto grid grid-cols-2 py-2">
            <Link to="/" className={`flex flex-col items-center text-xs font-semibold ${location.pathname === '/' ? 'text-[var(--zr-brand)]' : 'text-[var(--zr-text-muted)]'}`}>
              <Navigation className="size-4" />
              <span className="mt-0.5">Dispatch</span>
            </Link>
            <Link to="/earnings" className={`flex flex-col items-center text-xs font-semibold ${location.pathname === '/earnings' ? 'text-[var(--zr-brand)]' : 'text-[var(--zr-text-muted)]'}`}>
              <IndianRupee className="size-4" />
              <span className="mt-0.5">Earnings</span>
            </Link>
          </div>
        </nav>
      )}
    </div>
  );
};

export const App: React.FC = () => (
  <QueryClientProvider client={queryClient}>
    <ToastProvider>
      <BrowserRouter>
        <DeliveryShell />
      </BrowserRouter>
    </ToastProvider>
  </QueryClientProvider>
);
