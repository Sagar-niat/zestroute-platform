import React, { useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Button, NotificationBell, PortalSwitcher, ThemeToggle, ToastProvider } from '@zestroute/ui';
import { BarChart3, BellRing, ChefHat, IndianRupee, LogOut, PlusCircle, UtensilsCrossed } from 'lucide-react';
import { restaurantService, useRestaurantAuth, useRestaurantSnapshot } from './services/restaurantApi';
import { RestaurantAuthPage, RestaurantOnboardingPage } from './pages/AuthAndOnboardingPage';
import { DashboardPage } from './pages/DashboardPage';
import { LiveOrdersPage } from './pages/LiveOrdersPage';
import { MenuManagerPage } from './pages/MenuManagerPage';
import { OperationsAndEarningsPage } from './pages/OperationsAndEarningsPage';

const queryClient = new QueryClient();

const RestaurantShell: React.FC = () => {
  const { session, loading, reload } = useRestaurantAuth();
  const db = useRestaurantSnapshot();
  const location = useLocation();
  const [selectedRestId, setSelectedRestId] = useState<string | null>(null);

  if (loading) return <div className="min-h-dvh flex items-center justify-center text-sm">Loading Partner Portal...</div>;
  if (!session) {
    return (
      <Routes>
        <Route path="/auth" element={<RestaurantAuthPage onAuthenticated={reload} />} />
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    );
  }

  const myRestaurants = db.restaurants.filter(
    (r) =>
      r.owner_id === session.profile.id ||
      db.restaurant_staff.some((s) => s.restaurant_id === r.id && s.user_id === session.profile.id) ||
      session.roles.includes('super_admin')
  );
  const activeRestaurant = myRestaurants.find((r) => r.id === selectedRestId) ?? myRestaurants[0] ?? null;

  const navItems = [
    { to: '/', label: 'Dashboard', icon: <BarChart3 className="size-4" /> },
    { to: '/orders', label: 'Live Orders', icon: <BellRing className="size-4" /> },
    { to: '/menu', label: 'Menu', icon: <UtensilsCrossed className="size-4" /> },
    { to: '/earnings', label: 'Earnings & Ops', icon: <IndianRupee className="size-4" /> },
    { to: '/onboarding', label: 'Add Branch/KYC', icon: <PlusCircle className="size-4" /> },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--zr-bg)]">
      <header className="sticky top-0 z-30 border-b border-[var(--zr-border)] bg-[var(--zr-surface)]">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="size-9 rounded-xl bg-[var(--zr-brand)] text-white flex items-center justify-center">
              <ChefHat className="size-5" />
            </span>
            <span className="font-extrabold">ZestRoute Kitchen</span>
            {myRestaurants.length > 0 && (
              <select
                aria-label="Active restaurant"
                value={activeRestaurant?.id ?? ''}
                onChange={(e) => setSelectedRestId(e.target.value)}
                className="ml-2 px-3 py-1.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface-muted)] text-xs font-bold"
              >
                {myRestaurants.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            )}
          </div>

          <nav className="hidden md:flex items-center gap-1">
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
            <NotificationBell
              notifications={db.notifications.filter((n) => n.user_id === session.profile.id)}
              onMarkRead={(nid) => void restaurantService.markNotificationRead(nid)}
            />
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={() => void restaurantService.signOut().then(reload)}>
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {!activeRestaurant ? (
          <RestaurantOnboardingPage profile={session.profile} onCreated={() => {}} />
        ) : (
          <Routes>
            <Route path="/" element={<DashboardPage restaurant={activeRestaurant} />} />
            <Route path="/orders" element={<LiveOrdersPage restaurant={activeRestaurant} profile={session.profile} />} />
            <Route path="/menu" element={<MenuManagerPage restaurant={activeRestaurant} />} />
            <Route path="/earnings" element={<OperationsAndEarningsPage restaurant={activeRestaurant} />} />
            <Route path="/onboarding" element={<RestaurantOnboardingPage profile={session.profile} onCreated={() => {}} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
      <PortalSwitcher current="restaurant" />
    </div>
  );
};

export const App: React.FC = () => (
  <QueryClientProvider client={queryClient}>
    <ToastProvider>
      <BrowserRouter>
        <RestaurantShell />
      </BrowserRouter>
    </ToastProvider>
  </QueryClientProvider>
);
