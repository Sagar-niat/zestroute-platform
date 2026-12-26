import React from 'react';
import type { Restaurant } from '@zestroute/shared';
import { Badge, Button, Card, StatCard } from '@zestroute/ui';
import { CheckCircle2, Clock, IndianRupee, ShoppingBag, Star, XCircle } from 'lucide-react';
import { restaurantService, useRestaurantSnapshot } from '../services/restaurantApi';

export const DashboardPage: React.FC<{ restaurant: Restaurant }> = ({ restaurant }) => {
  const db = useRestaurantSnapshot();
  const restOrders = db.orders.filter((o) => o.restaurant_id === restaurant.id);

  const pending = restOrders.filter((o) => ['placed', 'accepted', 'preparing', 'ready_for_pickup'].includes(o.status));
  const completed = restOrders.filter((o) => o.status === 'delivered');
  const cancelled = restOrders.filter((o) => ['cancelled', 'rejected'].includes(o.status));
  const totalRevenue = completed.reduce((s, o) => s + o.restaurant_net_earning, 0);
  const aov = completed.length > 0 ? totalRevenue / completed.length : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight">{restaurant.name}</h1>
            <Badge tone={restaurant.verification_status === 'approved' ? 'success' : 'warning'}>
              KYC: {restaurant.verification_status}
            </Badge>
          </div>
          <p className="text-xs text-[var(--zr-text-muted)]">{restaurant.address_line1} · Commission {restaurant.commission_rate}%</p>
        </div>

        <Button
          variant={restaurant.is_open ? 'secondary' : 'primary'}
          onClick={() => void restaurantService.toggleRestaurantOpen(restaurant.id, { is_open: !restaurant.is_open })}
        >
          {restaurant.is_open ? 'Open for Orders (Click to Pause)' : 'Closed (Go Online)'}
        </Button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Orders" value={restOrders.length} icon={<ShoppingBag className="size-4 text-[var(--zr-brand)]" />} />
        <StatCard label="Net Revenue" value={`Rs.${totalRevenue.toFixed(0)}`} icon={<IndianRupee className="size-4 text-emerald-600" />} />
        <StatCard label="Active / Pending" value={pending.length} icon={<Clock className="size-4 text-amber-500" />} />
        <StatCard label="Customer Rating" value={`${restaurant.rating_avg.toFixed(1)} ★`} hint={`${restaurant.rating_count} reviews`} icon={<Star className="size-4 text-amber-500" />} />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Completed Orders" value={completed.length} icon={<CheckCircle2 className="size-4 text-emerald-600" />} />
        <StatCard label="Cancelled / Rejected" value={cancelled.length} icon={<XCircle className="size-4 text-red-500" />} />
        <StatCard label="Avg Order Value" value={`Rs.${aov.toFixed(2)}`} />
      </div>

      <Card className="p-5 space-y-2">
        <h2 className="font-bold text-base">Operational Readiness</h2>
        <p className="text-xs text-[var(--zr-text-muted)]">
          New customer orders stream automatically to the Live Orders tab. Accepting an order immediately notifies ZestRoute Smart Dispatch to assign the nearest online delivery partner.
        </p>
      </Card>
    </div>
  );
};
