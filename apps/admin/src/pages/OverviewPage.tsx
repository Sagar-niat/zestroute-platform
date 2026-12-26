import React from 'react';
import { Badge, Card, StatCard } from '@zestroute/ui';
import { Activity, Bike, IndianRupee, ShoppingBag, Store, Users } from 'lucide-react';
import { useAdminSnapshot } from '../services/adminApi';

export const OverviewPage: React.FC = () => {
  const db = useAdminSnapshot();

  const customerCount = db.user_roles.filter((r) => r.role === 'customer' && r.is_active).length;
  const activeOrders = db.orders.filter((o) =>
    ['placed', 'accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'out_for_delivery'].includes(o.status)
  );
  const completedOrders = db.orders.filter((o) => o.status === 'delivered');
  const cancelledOrders = db.orders.filter((o) => ['cancelled', 'rejected'].includes(o.status));
  const gmv = completedOrders.reduce((s, o) => s + o.total_amount, 0);
  const commissionRev = completedOrders.reduce((s, o) => s + o.platform_commission_amount + o.platform_fee, 0);
  const deliveryExpenses = completedOrders.reduce((s, o) => s + o.partner_earning_amount, 0);
  const pendingRefunds = db.refunds.filter((r) => r.status === 'requested').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Platform Command Center</h1>
          <p className="text-xs text-[var(--zr-text-muted)]">Real-time operational & financial telemetry across all 4 apps</p>
        </div>
        <Badge tone="success">
          <Activity className="size-3.5" /> Live Sync Active
        </Badge>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Gross Order Value" value={`Rs.${gmv.toFixed(0)}`} hint={`${completedOrders.length} delivered orders`} icon={<IndianRupee className="size-4 text-emerald-600" />} />
        <StatCard label="Platform Revenue" value={`Rs.${commissionRev.toFixed(2)}`} hint="Commissions + platform fees" icon={<IndianRupee className="size-4 text-[var(--zr-brand)]" />} />
        <StatCard label="Active Orders" value={activeOrders.length} hint={`${cancelledOrders.length} cancelled/rejected`} icon={<ShoppingBag className="size-4 text-amber-500" />} />
        <StatCard label="Delivery Expenses" value={`Rs.${deliveryExpenses.toFixed(2)}`} hint={`${pendingRefunds} pending refunds`} icon={<Bike className="size-4 text-sky-500" />} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Customers" value={customerCount} icon={<Users className="size-4 text-[var(--zr-brand)]" />} />
        <StatCard label="Restaurants" value={db.restaurants.length} hint={`${db.restaurants.filter((r) => r.verification_status === 'pending').length} pending KYC`} icon={<Store className="size-4 text-emerald-600" />} />
        <StatCard label="Delivery Partners" value={db.delivery_partners.length} hint={`${db.delivery_partners.filter((p) => p.is_online).length} online now`} icon={<Bike className="size-4 text-sky-500" />} />
      </div>

      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-base">Recent Platform Activity</h2>
        {db.orders.length === 0 ? (
          <p className="text-sm text-[var(--zr-text-muted)]">No orders placed yet. Orders created in the Customer App appear here immediately.</p>
        ) : (
          <div className="space-y-2">
            {db.orders.slice(0, 6).map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[var(--zr-surface-muted)] text-sm">
                <div>
                  <span className="font-bold">{o.order_number}</span> · <span>{o.restaurant_name}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold tabular-nums">Rs.{o.total_amount.toFixed(2)}</span>
                  <Badge tone="brand">{o.status}</Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
