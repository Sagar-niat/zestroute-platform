import React from 'react';
import type { Restaurant } from '@zestroute/shared';
import { Badge, Button, Card, DataTable, StatCard, useToast } from '@zestroute/ui';
import { restaurantService, useRestaurantSnapshot } from '../services/restaurantApi';

export const OperationsAndEarningsPage: React.FC<{ restaurant: Restaurant }> = ({ restaurant }) => {
  const db = useRestaurantSnapshot();
  const { pushToast } = useToast();

  const delivered = db.orders.filter((o) => o.restaurant_id === restaurant.id && o.status === 'delivered');
  const gross = delivered.reduce((s, o) => s + o.item_subtotal + o.packaging_fee, 0);
  const commission = delivered.reduce((s, o) => s + o.platform_commission_amount, 0);
  const net = delivered.reduce((s, o) => s + o.restaurant_net_earning, 0);
  const settlements = db.restaurant_settlements.filter((s) => s.restaurant_id === restaurant.id);
  const staff = db.restaurant_staff.filter((st) => st.restaurant_id === restaurant.id);
  const reviews = db.reviews.filter((rv) => rv.restaurant_id === restaurant.id);

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <h1 className="text-2xl font-extrabold">Earnings & Settlements</h1>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Gross Order Sales" value={`Rs.${gross.toFixed(2)}`} />
          <StatCard label="Commission Deducted" value={`Rs.${commission.toFixed(2)}`} hint={`Rate: ${restaurant.commission_rate}%`} />
          <StatCard label="Net Restaurant Earnings" value={`Rs.${net.toFixed(2)}`} />
        </div>

        <DataTable
          caption="Settlement History"
          rows={settlements}
          rowKey={(r) => r.id}
          columns={[
            { key: 'ref', header: 'Reference', render: (r) => <span className="font-mono text-xs">{r.payout_reference ?? r.id.slice(0, 8)}</span> },
            { key: 'gross', header: 'Gross', render: (r) => <span className="tabular-nums">Rs.{r.gross_order_amount.toFixed(2)}</span> },
            { key: 'comm', header: 'Commission', render: (r) => <span className="tabular-nums">Rs.{r.commission_deducted.toFixed(2)}</span> },
            { key: 'net', header: 'Net Payout', render: (r) => <span className="font-bold tabular-nums">Rs.{r.net_payout.toFixed(2)}</span> },
            { key: 'status', header: 'Status', render: (r) => <Badge tone={r.status === 'paid' ? 'success' : 'warning'}>{r.status}</Badge> },
          ]}
          emptyState={<Card className="p-6 text-sm text-[var(--zr-text-muted)]">No settlements processed yet. Super Admin can run a settlement batch after deliveries complete.</Card>}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-base">Kitchen Operations & Temporary Closure</h2>
          <div className="flex items-center justify-between text-sm">
            <span>Temporary Closure Override</span>
            <Button
              size="sm"
              variant={restaurant.is_temporarily_closed ? 'danger' : 'outline'}
              onClick={() => {
                void restaurantService.toggleRestaurantOpen(restaurant.id, {
                  is_temporarily_closed: !restaurant.is_temporarily_closed,
                });
                pushToast('Kitchen closure status updated');
              }}
            >
              {restaurant.is_temporarily_closed ? 'Temporarily Closed (Resume)' : 'Pause Kitchen Temporarily'}
            </Button>
          </div>
          <p className="text-xs text-[var(--zr-text-muted)]">
            Bank Account: {restaurant.bank_account_holder} · ****{restaurant.bank_account_number_last4} ({restaurant.bank_ifsc})
          </p>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="font-bold text-base">Staff Accounts ({staff.length})</h2>
          {staff.map((st) => (
            <div key={st.id} className="flex items-center justify-between text-sm py-1.5 border-b border-[var(--zr-border)] last:border-none">
              <span>{st.staff_name ?? st.user_id}</span>
              <Badge tone="neutral">{st.staff_role}</Badge>
            </div>
          ))}
        </Card>
      </div>

      <Card className="p-5 space-y-3">
        <h2 className="font-bold text-base">Customer Feedback ({reviews.length})</h2>
        {reviews.length === 0 ? (
          <p className="text-xs text-[var(--zr-text-muted)]">Customer reviews for delivered orders will appear here.</p>
        ) : (
          reviews.map((rv) => (
            <div key={rv.id} className="p-3 rounded-xl bg-[var(--zr-surface-muted)] text-sm space-y-2">
              <div className="flex justify-between font-bold">
                <span>{rv.customer_name ?? 'Customer'}</span>
                <span>★ {rv.food_rating}/5</span>
              </div>
              {rv.comment && <p className="text-xs text-[var(--zr-text-muted)]">{rv.comment}</p>}
              {rv.restaurant_reply ? (
                <p className="text-xs text-emerald-600 font-semibold">Reply: {rv.restaurant_reply}</p>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void restaurantService
                      .replyToReview(rv.id, 'Thank you for ordering with us! We appreciate your feedback.')
                      .then(() => pushToast('Reply published'))
                  }
                >
                  Reply to Review
                </Button>
              )}
            </div>
          ))
        )}
      </Card>
    </div>
  );
};
