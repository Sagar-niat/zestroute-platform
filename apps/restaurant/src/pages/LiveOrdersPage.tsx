import React, { useState } from 'react';
import type { Order, Profile, Restaurant } from '@zestroute/shared';
import { Badge, Button, Card, Dialog, EmptyState, useToast } from '@zestroute/ui';
import { BellRing, Check, Printer, X } from 'lucide-react';
import { restaurantService, useRestaurantSnapshot } from '../services/restaurantApi';

export const LiveOrdersPage: React.FC<{ restaurant: Restaurant; profile: Profile }> = ({ restaurant, profile }) => {
  const db = useRestaurantSnapshot();
  const { pushToast } = useToast();
  const [rejectTarget, setRejectTarget] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('Item out of stock in kitchen');
  const [prepMins, setPrepMins] = useState(restaurant.avg_prep_time_mins);

  const orders = db.orders.filter((o) => o.restaurant_id === restaurant.id);
  const incoming = orders.filter((o) => o.status === 'placed');
  const activeKitchen = orders.filter((o) => ['accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'out_for_delivery'].includes(o.status));
  const history = orders.filter((o) => ['delivered', 'cancelled', 'rejected', 'refunded'].includes(o.status));

  const moveStatus = async (order: Order, to_status: Order['status'], reason?: string) => {
    try {
      await restaurantService.updateOrderStatus({
        order_id: order.id,
        to_status,
        actor_id: profile.id,
        actor_role: 'restaurant_owner',
        reason,
        estimated_prep_mins: to_status === 'accepted' ? prepMins : undefined,
      });
      pushToast(`Order ${order.order_number} -> ${to_status.replace(/_/g, ' ')}`);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const printReceipt = (order: Order) => {
    const w = window.open('', '_blank', 'width=420,height=600');
    if (!w) return;
    w.document.write(`<h2>${restaurant.name} — KOT</h2><p>${order.order_number}</p><hr/><ul>${(order.items ?? []).map((i) => `<li>${i.quantity}x ${i.item_name}</li>`).join('')}</ul><p>Net: Rs.${order.restaurant_net_earning}</p>`);
    w.print();
  };

  return (
    <div className="space-y-8">
      {/* Incoming Alerts */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-extrabold flex items-center gap-2">
            <BellRing className="size-5 text-[var(--zr-brand)]" /> Incoming Orders ({incoming.length})
          </h1>
          <label className="text-xs font-semibold flex items-center gap-2">
            Default Prep (mins):
            <input
              type="number"
              min={5}
              max={90}
              value={prepMins}
              onChange={(e) => setPrepMins(Number(e.target.value))}
              className="w-16 px-2 py-1 rounded-lg border border-[var(--zr-border)] bg-[var(--zr-surface)]"
            />
          </label>
        </div>

        {incoming.length === 0 ? (
          <EmptyState title="No pending order alerts" description="New verified customer orders will appear here in real time." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {incoming.map((ord) => (
              <Card key={ord.id} className="p-5 border-2 border-[var(--zr-brand)] space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-extrabold text-base">{ord.order_number}</p>
                    <p className="text-xs text-[var(--zr-text-muted)]">{new Date(ord.created_at).toLocaleTimeString()}</p>
                  </div>
                  <Badge tone="brand">NEW ORDER · Rs.{ord.total_amount}</Badge>
                </div>
                <ul className="space-y-1 text-sm">
                  {(ord.items ?? []).map((i) => (
                    <li key={i.id} className="flex justify-between">
                      <span><strong>{i.quantity}x</strong> {i.item_name} {i.variant_name ? `(${i.variant_name})` : ''}</span>
                      <span className="tabular-nums">Rs.{i.line_total}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <Button onClick={() => void moveStatus(ord, 'accepted')} className="flex-1">
                    <Check className="size-4" /> Accept ({prepMins}m)
                  </Button>
                  <Button variant="danger" onClick={() => setRejectTarget(ord)}>
                    <X className="size-4" /> Reject
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Active Kitchen Queue */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">Active Kitchen Queue ({activeKitchen.length})</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeKitchen.map((ord) => {
            const partner = ord.delivery_partner_id
              ? db.delivery_partners.find((p) => p.id === ord.delivery_partner_id)
              : null;
            return (
              <Card key={ord.id} className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold">{ord.order_number}</span>
                  <Badge tone="info">{ord.status.replace(/_/g, ' ').toUpperCase()}</Badge>
                </div>
                <p className="text-xs text-[var(--zr-text-muted)]">
                  {(ord.items ?? []).map((i) => `${i.quantity}x ${i.item_name}`).join(' · ')}
                </p>
                <div className="p-2.5 rounded-xl bg-[var(--zr-surface-muted)] text-xs flex items-center justify-between">
                  <span>Partner: {partner ? `${partner.full_name} (${partner.vehicle_number})` : 'Dispatching nearest rider...'}</span>
                  <span className="font-extrabold tabular-nums">Pickup OTP: {ord.pickup_otp}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {ord.status === 'accepted' && (
                    <Button size="sm" onClick={() => void moveStatus(ord, 'preparing')}>Start Preparing</Button>
                  )}
                  {(ord.status === 'accepted' || ord.status === 'preparing') && (
                    <Button size="sm" variant="primary" onClick={() => void moveStatus(ord, 'ready_for_pickup')}>Mark Food Ready</Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => printReceipt(ord)}>
                    <Printer className="size-3.5" /> Receipt
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Order History */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">Completed & Past Orders ({history.length})</h2>
        <div className="space-y-2">
          {history.map((ord) => (
            <Card key={ord.id} className="p-3.5 flex items-center justify-between text-sm">
              <div>
                <span className="font-bold">{ord.order_number}</span>
                <span className="text-xs text-[var(--zr-text-muted)] ml-2">{new Date(ord.created_at).toLocaleString()}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold tabular-nums">Net Rs.{ord.restaurant_net_earning.toFixed(2)}</span>
                <Badge tone={ord.status === 'delivered' ? 'success' : 'danger'}>{ord.status}</Badge>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <Dialog open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} title="Reject Order">
        <div className="space-y-4">
          <input
            type="text"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (rejectTarget) void moveStatus(rejectTarget, 'rejected', rejectReason);
                setRejectTarget(null);
              }}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};
