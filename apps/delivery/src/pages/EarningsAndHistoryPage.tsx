import React from 'react';
import type { DeliveryPartner, Profile } from '@zestroute/shared';
import { Badge, Button, Card, DataTable, StatCard, useToast } from '@zestroute/ui';
import { AlertCircle, IndianRupee, ShieldAlert } from 'lucide-react';
import { deliveryService, useDeliverySnapshot } from '../services/deliveryApi';

export const EarningsAndHistoryPage: React.FC<{ partner: DeliveryPartner; profile: Profile }> = ({ partner, profile }) => {
  const db = useDeliverySnapshot();
  const { pushToast } = useToast();

  const completed = db.orders.filter((o) => o.delivery_partner_id === partner.id && o.status === 'delivered');
  const totalEarn = completed.reduce((s, o) => s + o.partner_earning_amount, 0);
  const totalTips = completed.reduce((s, o) => s + o.tip_amount, 0);
  const payouts = db.partner_payouts.filter((p) => p.partner_id === partner.id);

  const triggerSos = async () => {
    await deliveryService.createTicket({
      user_id: profile.id,
      order_id: null,
      actor_role: 'delivery_partner',
      category: 'Emergency SOS',
      subject: `Partner SOS Alert - ${partner.full_name}`,
      description: 'Rider requested urgent safety & dispatch support.',
      priority: 'urgent',
    });
    pushToast('Emergency ticket dispatched to ZestRoute 24x7 Safety Team!');
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Earnings & Performance</h1>
        <Button variant="danger" size="sm" onClick={() => void triggerSos()}>
          <ShieldAlert className="size-4" /> Emergency SOS
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Earnings" value={`Rs.${totalEarn.toFixed(2)}`} icon={<IndianRupee className="size-4 text-emerald-600" />} />
        <StatCard label="Customer Tips" value={`Rs.${totalTips.toFixed(2)}`} />
        <StatCard label="Acceptance Rate" value={`${partner.acceptance_rate}%`} hint={`${partner.total_deliveries} lifetime deliveries`} />
      </div>

      <Card className="p-4 flex items-center gap-3 text-xs bg-[var(--zr-surface-muted)]">
        <AlertCircle className="size-4 text-[var(--zr-brand)] shrink-0" />
        <span>Document Renewal Reminder: Driving license verified. Keep RC & insurance updated before expiry.</span>
      </Card>

      <DataTable
        caption="Completed Deliveries"
        rows={completed}
        rowKey={(r) => r.id}
        columns={[
          { key: 'num', header: 'Order', render: (r) => <span className="font-bold">{r.order_number}</span> },
          { key: 'rest', header: 'Restaurant', render: (r) => <span>{r.restaurant_name}</span> },
          { key: 'dist', header: 'Distance', render: (r) => <span className="tabular-nums">{r.distance_km} km</span> },
          { key: 'earn', header: 'Payout', render: (r) => <span className="font-bold text-emerald-600 tabular-nums">Rs.{r.partner_earning_amount.toFixed(2)}</span> },
        ]}
        emptyState={<Card className="p-6 text-sm text-[var(--zr-text-muted)]">Complete your first delivery to view itemized trip payouts.</Card>}
      />

      {payouts.length > 0 && (
        <Card className="p-5 space-y-2">
          <h2 className="font-bold text-base">Settled Bank Payouts</h2>
          {payouts.map((p) => (
            <div key={p.id} className="flex justify-between text-sm py-2 border-b border-[var(--zr-border)] last:border-none">
              <span className="font-mono text-xs">{p.payout_reference}</span>
              <span className="font-bold tabular-nums">Rs.{p.net_payout.toFixed(2)}</span>
              <Badge tone="success">{p.status}</Badge>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
};
