import React, { useState } from 'react';
import type { Profile } from '@zestroute/shared';
import { Badge, Button, Card, DataTable, useToast } from '@zestroute/ui';
import { adminService, useAdminSnapshot } from '../services/adminApi';

export const EntitiesPage: React.FC<{ admin: Profile }> = ({ admin }) => {
  const db = useAdminSnapshot();
  const { pushToast } = useToast();
  const [tab, setTab] = useState<'restaurants' | 'partners' | 'customers' | 'tickets'>('restaurants');

  const customers = db.profiles.filter((p) =>
    db.user_roles.some((ur) => ur.user_id === p.id && ur.role === 'customer')
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold">Ecosystem Directory & KYC</h1>
        <div className="flex gap-2">
          {(['restaurants', 'partners', 'customers', 'tickets'] as const).map((t) => (
            <Button key={t} size="sm" variant={tab === t ? 'primary' : 'outline'} onClick={() => setTab(t)}>
              {t.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>

      {tab === 'restaurants' && (
        <DataTable
          caption="Restaurants"
          rows={db.restaurants}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'name',
              header: 'Restaurant',
              render: (r) => (
                <div>
                  <p className="font-bold">{r.name}</p>
                  <p className="text-xs text-[var(--zr-text-muted)]">FSSAI: {r.fssai_license_number}</p>
                </div>
              ),
            },
            {
              key: 'comm',
              header: 'Commission %',
              render: (r) => (
                <div className="flex items-center gap-1.5">
                  <span className="tabular-nums font-bold">{r.commission_rate}%</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      const next = r.commission_rate === 18 ? 15 : 18;
                      void adminService.updateRestaurantCommission(r.id, next, admin.id);
                      pushToast(`Commission set to ${next}%`);
                    }}
                  >
                    Toggle 15/18%
                  </Button>
                </div>
              ),
            },
            { key: 'kyc', header: 'KYC', render: (r) => <Badge tone={r.verification_status === 'approved' ? 'success' : 'warning'}>{r.verification_status}</Badge> },
            {
              key: 'actions',
              header: 'Controls',
              render: (r) => (
                <div className="flex gap-1.5">
                  {r.verification_status !== 'approved' && (
                    <Button size="sm" onClick={() => void adminService.verifyRestaurant(r.id, 'approved', admin.id).then(() => pushToast('Restaurant approved'))}>
                      Approve
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void adminService.toggleRestaurantOpen(r.id, { is_temporarily_closed: !r.is_temporarily_closed }).then(() => pushToast('Updated restaurant status'))}
                  >
                    {r.is_temporarily_closed ? 'Unpause' : 'Pause'}
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === 'partners' && (
        <DataTable
          caption="Delivery Partners"
          rows={db.delivery_partners}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'name',
              header: 'Partner',
              render: (r) => (
                <div>
                  <p className="font-bold">{r.full_name}</p>
                  <p className="text-xs text-[var(--zr-text-muted)]">{r.vehicle_type} · {r.vehicle_number}</p>
                </div>
              ),
            },
            { key: 'online', header: 'Availability', render: (r) => <Badge tone={r.is_online ? 'success' : 'neutral'}>{r.is_online ? 'Online' : 'Offline'}</Badge> },
            { key: 'kyc', header: 'KYC', render: (r) => <Badge tone={r.verification_status === 'approved' ? 'success' : 'warning'}>{r.verification_status}</Badge> },
            {
              key: 'actions',
              header: 'Controls',
              render: (r) => (
                <div className="flex gap-1.5">
                  {r.verification_status !== 'approved' && (
                    <Button size="sm" onClick={() => void adminService.verifyPartner(r.id, 'approved', admin.id).then(() => pushToast('Partner approved'))}>
                      Approve KYC
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant={r.is_suspended ? 'secondary' : 'danger'}
                    onClick={() => void adminService.toggleAccountSuspension(r.user_id, !r.is_suspended, admin.id).then(() => pushToast('Partner suspension updated'))}
                  >
                    {r.is_suspended ? 'Reactivate' : 'Suspend'}
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === 'customers' && (
        <DataTable
          caption="Customers"
          rows={customers}
          rowKey={(r) => r.id}
          columns={[
            { key: 'name', header: 'Customer', render: (r) => <div><p className="font-bold">{r.full_name}</p><p className="text-xs text-[var(--zr-text-muted)]">{r.email}</p></div> },
            { key: 'wallet', header: 'Wallet', render: (r) => <span className="tabular-nums font-bold">Rs.{r.wallet_balance.toFixed(2)}</span> },
            { key: 'status', header: 'Status', render: (r) => <Badge tone={r.status === 'active' ? 'success' : 'danger'}>{r.status}</Badge> },
            {
              key: 'actions',
              header: 'Controls',
              render: (r) => (
                <Button
                  size="sm"
                  variant={r.status === 'suspended' ? 'secondary' : 'danger'}
                  onClick={() => void adminService.toggleAccountSuspension(r.id, r.status !== 'suspended', admin.id).then(() => pushToast('Customer status updated'))}
                >
                  {r.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                </Button>
              ),
            },
          ]}
        />
      )}

      {tab === 'tickets' && (
        <div className="space-y-3">
          {db.support_tickets.length === 0 ? (
            <Card className="p-6 text-sm text-[var(--zr-text-muted)]">No support tickets open.</Card>
          ) : (
            db.support_tickets.map((t) => (
              <Card key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-sm">{t.ticket_number} · {t.subject}</p>
                  <p className="text-xs text-[var(--zr-text-muted)]">{t.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={t.status === 'resolved' ? 'success' : 'warning'}>{t.status}</Badge>
                  {t.status !== 'resolved' && (
                    <Button size="sm" onClick={() => void adminService.resolveTicket(t.id, 'resolved', 'Resolved by Super Admin').then(() => pushToast('Ticket resolved'))}>
                      Mark Resolved
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
};
