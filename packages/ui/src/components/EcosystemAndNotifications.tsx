import React, { useState } from 'react';
import type { NotificationItem } from '@zestroute/shared';
import { Bell, ExternalLink } from 'lucide-react';
import { Dialog } from './Dialog';

export type PortalKey = 'customer' | 'restaurant' | 'delivery' | 'admin';

const PORTALS: Array<{ key: PortalKey; label: string; prodUrl: string; localPort: number }> = [
  { key: 'customer', label: 'Customer App', prodUrl: 'https://zestroute-customer.vercel.app', localPort: 5173 },
  { key: 'restaurant', label: 'Kitchen Portal', prodUrl: 'https://zestroute-restaurant.vercel.app', localPort: 5174 },
  { key: 'delivery', label: 'Rider App', prodUrl: 'https://zestroute-delivery.vercel.app', localPort: 5175 },
  { key: 'admin', label: 'Admin HQ', prodUrl: 'https://zestroute-admin.vercel.app', localPort: 5176 },
];

export const PortalSwitcher: React.FC<{ current: PortalKey }> = ({ current }) => {
  const isLocal = typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);

  return (
    <div className="border-t border-[var(--zr-border)] bg-[var(--zr-surface)]/80 py-3 px-4">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[var(--zr-text-muted)]">ZestRoute Connected Ecosystem:</span>
        <div className="flex flex-wrap items-center gap-2">
          {PORTALS.map((p) => {
            const href = isLocal ? `http://localhost:${p.localPort}` : p.prodUrl;
            const active = p.key === current;
            return active ? (
              <span key={p.key} className="px-2.5 py-1 rounded-lg bg-[var(--zr-brand)]/15 text-[var(--zr-brand)] font-bold">
                {p.label} (Current)
              </span>
            ) : (
              <a
                key={p.key}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--zr-border)] hover:border-[var(--zr-brand)] font-semibold transition-colors"
              >
                {p.label} <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const NotificationBell: React.FC<{
  notifications: NotificationItem[];
  onMarkRead: (id: string) => void;
}> = ({ notifications, onMarkRead }) => {
  const [open, setOpen] = useState(false);
  const unread = notifications.filter((n) => !n.is_read).length;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Notifications (${unread} unread)`}
        className="relative p-2 rounded-xl hover:bg-[var(--zr-surface-muted)] cursor-pointer"
      >
        <Bell className="size-4" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-[var(--zr-brand)] text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      <Dialog open={open} onClose={() => setOpen(false)} title="Live Notifications">
        {notifications.length === 0 ? (
          <p className="text-sm text-[var(--zr-text-muted)]">No notifications yet. Order & dispatch updates appear here in real time.</p>
        ) : (
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {notifications.slice(0, 15).map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.is_read) onMarkRead(n.id);
                }}
                className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                  n.is_read ? 'border-[var(--zr-border)] opacity-75' : 'border-[var(--zr-brand)] bg-[var(--zr-brand)]/8'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-xs">{n.title}</p>
                  <span className="text-[10px] text-[var(--zr-text-muted)]">
                    {new Date(n.created_at).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-xs text-[var(--zr-text-muted)] mt-1">{n.body}</p>
              </div>
            ))}
          </div>
        )}
      </Dialog>
    </>
  );
};
