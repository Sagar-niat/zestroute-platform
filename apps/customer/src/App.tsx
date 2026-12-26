import React, { useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { CustomerAddress } from '@zestroute/shared';
import { NotificationBell, PortalSwitcher, ToastProvider } from '@zestroute/ui';
import { Home, Search, ShoppingBag, Receipt, User, Wallet, Utensils } from 'lucide-react';
import { customerService, useCustomerAuth, usePlatformSnapshot } from './services/customerApi';
import { useCartStore } from './store/cartStore';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { SearchPage } from './pages/SearchPage';
import { RestaurantPage } from './pages/RestaurantPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrdersPage, OrderTrackingPage } from './pages/OrdersAndTrackingPages';
import { WalletRewardsPage } from './pages/WalletRewardsPage';
import { ProfileAndSupportPage } from './pages/ProfileAndSupportPage';

const queryClient = new QueryClient();

const CustomerShell: React.FC = () => {
  const { session, loading, reload } = useCustomerAuth();
  const db = usePlatformSnapshot();
  const [selectedAddress, setSelectedAddress] = useState<CustomerAddress | null>(null);
  const cartCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const location = useLocation();

  if (loading) {
    return <div className="min-h-dvh flex items-center justify-center text-sm font-semibold">Loading ZestRoute...</div>;
  }

  if (!session) {
    return (
      <Routes>
        <Route path="/auth" element={<AuthPage onAuthenticated={reload} />} />
        <Route path="*" element={<Navigate to="/auth" replace />} />
      </Routes>
    );
  }

  const navLinks = [
    { to: '/', label: 'Explore', icon: <Home className="size-4" /> },
    { to: '/search', label: 'Search', icon: <Search className="size-4" /> },
    { to: '/orders', label: 'Orders', icon: <Receipt className="size-4" /> },
    { to: '/wallet', label: 'Wallet', icon: <Wallet className="size-4" /> },
    { to: '/checkout', label: `Cart${cartCount > 0 ? ` (${cartCount})` : ''}`, icon: <ShoppingBag className="size-4" /> },
    { to: '/profile', label: 'Account', icon: <User className="size-4" /> },
  ];

  const handleSignOut = async () => {
    await customerService.signOut();
    await reload();
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--zr-bg)]">
      {/* Top Desktop/Tablet Navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--zr-border)] bg-[var(--zr-surface)]/92 backdrop-blur-md zr-safe-top">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="size-9 rounded-xl bg-[var(--zr-brand)] text-white flex items-center justify-center">
              <Utensils className="size-5" />
            </span>
            <span className="font-extrabold text-lg tracking-tight">ZestRoute</span>
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
            {navLinks.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--zr-brand)]/12 text-[var(--zr-brand)]'
                      : 'text-[var(--zr-text-muted)] hover:text-[var(--zr-text)] hover:bg-[var(--zr-surface-muted)]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <NotificationBell
            notifications={db.notifications.filter((n) => n.user_id === session.profile.id)}
            onMarkRead={(nid) => void customerService.markNotificationRead(nid)}
          />
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">
        <Routes>
          <Route
            path="/"
            element={
              <HomePage
                profile={session.profile}
                selectedAddress={selectedAddress}
                onSelectAddress={setSelectedAddress}
              />
            }
          />
          <Route path="/search" element={<SearchPage />} />
          <Route
            path="/restaurant/:id"
            element={<RestaurantPage profile={session.profile} selectedAddress={selectedAddress} />}
          />
          <Route
            path="/checkout"
            element={
              <CheckoutPage
                profile={session.profile}
                selectedAddress={selectedAddress}
                onSelectAddress={setSelectedAddress}
              />
            }
          />
          <Route path="/orders" element={<OrdersPage profile={session.profile} />} />
          <Route path="/orders/:id" element={<OrderTrackingPage profile={session.profile} />} />
          <Route path="/wallet" element={<WalletRewardsPage profile={session.profile} />} />
          <Route path="/profile" element={<ProfileAndSupportPage profile={session.profile} onSignOut={handleSignOut} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <div className="hidden md:block">
        <PortalSwitcher current="customer" />
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--zr-border)] bg-[var(--zr-surface)]/95 backdrop-blur-md zr-safe-bottom"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 px-2 pt-1.5">
          {navLinks.slice(0, 5).map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center py-1 text-[11px] font-semibold ${
                  active ? 'text-[var(--zr-brand)]' : 'text-[var(--zr-text-muted)]'
                }`}
              >
                {item.icon}
                <span className="mt-0.5 truncate max-w-full">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export const App: React.FC = () => (
  <QueryClientProvider client={queryClient}>
    <ToastProvider>
      <BrowserRouter>
        <CustomerShell />
      </BrowserRouter>
    </ToastProvider>
  </QueryClientProvider>
);
