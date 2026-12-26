import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Order, Profile } from '@zestroute/shared';
import { Badge, Button, Card, Dialog, EmptyState, OrderTimeline, useToast } from '@zestroute/ui';
import { Download, MapPin, Navigation, Phone, RefreshCw, Star } from 'lucide-react';
import { customerService, usePlatformSnapshot } from '../services/customerApi';
import { useCartStore } from '../store/cartStore';

function downloadInvoice(order: Order) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${order.order_number}</title></head><body style="font-family:sans-serif;padding:32px;max-width:680px;margin:auto">
  <h1>ZestRoute Tax Invoice</h1>
  <p><strong>Order:</strong> ${order.order_number} | <strong>Date:</strong> ${new Date(order.created_at).toLocaleString()}</p>
  <p><strong>Restaurant:</strong> ${order.restaurant_name ?? order.restaurant_id}</p>
  <hr/>
  <ul>${(order.items ?? []).map((i) => `<li>${i.quantity}x ${i.item_name} — Rs.${i.line_total.toFixed(2)}</li>`).join('')}</ul>
  <hr/>
  <p>Subtotal: Rs.${order.item_subtotal.toFixed(2)} | Packaging: Rs.${order.packaging_fee.toFixed(2)} | Delivery: Rs.${order.delivery_fee.toFixed(2)} | Platform Fee: Rs.${order.platform_fee.toFixed(2)} | GST: Rs.${order.tax_amount.toFixed(2)} | Discount: -Rs.${order.discount_amount.toFixed(2)}</p>
  <h2>Total Paid: Rs.${order.total_amount.toFixed(2)}</h2></body></html>`;
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${order.order_number}-invoice.html`;
  a.click();
  URL.revokeObjectURL(url);
}

export const OrdersPage: React.FC<{ profile: Profile }> = ({ profile }) => {
  const db = usePlatformSnapshot();
  const navigate = useNavigate();
  const { addItem, clearCart } = useCartStore();
  const { pushToast } = useToast();

  const myOrders = db.orders.filter((o) => o.customer_id === profile.id);

  const handleReorder = (order: Order) => {
    const rest = db.restaurants.find((r) => r.id === order.restaurant_id);
    if (!rest) return;
    clearCart();
    for (const item of order.items ?? []) {
      if (!item.menu_item_id) continue;
      addItem(rest.id, rest.name, {
        menuItemId: item.menu_item_id,
        name: item.item_name,
        imageUrl: null,
        dietaryType: item.dietary_type,
        variantId: null,
        variantName: item.variant_name,
        unitPrice: item.unit_price,
        addons: item.addons_snapshot,
        quantity: item.quantity,
        specialInstructions: item.special_instructions,
      });
    }
    pushToast('Items added to cart!');
    navigate('/checkout');
  };

  if (myOrders.length === 0) {
    return (
      <div className="py-10">
        <EmptyState
          title="No orders yet"
          description="Your live orders and order history will appear here once you place your first order."
          actionLabel="Explore Restaurants"
          onAction={() => navigate('/')}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-24">
      <h1 className="text-2xl font-extrabold tracking-tight">Your Orders</h1>
      <div className="space-y-4">
        {myOrders.map((order) => (
          <Card key={order.id} className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Link to={`/orders/${order.id}`} className="font-extrabold text-base hover:underline">
                  {order.restaurant_name ?? 'Restaurant'}
                </Link>
                <p className="text-xs text-[var(--zr-text-muted)]">
                  {order.order_number} · {new Date(order.created_at).toLocaleString()}
                </p>
              </div>
              <Badge tone={order.status === 'delivered' ? 'success' : order.status === 'cancelled' || order.status === 'payment_failed' ? 'danger' : 'brand'}>
                {order.status.replace(/_/g, ' ').toUpperCase()}
              </Badge>
            </div>
            <p className="text-xs text-[var(--zr-text-muted)]">
              {(order.items ?? []).map((i) => `${i.quantity}x ${i.item_name}`).join(' · ')}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--zr-border)]">
              <span className="font-extrabold text-sm tabular-nums">Total: Rs.{order.total_amount.toFixed(2)}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => downloadInvoice(order)}>
                  <Download className="size-3.5" /> Invoice
                </Button>
                <Button size="sm" variant="secondary" onClick={() => handleReorder(order)}>
                  <RefreshCw className="size-3.5" /> Reorder
                </Button>
                <Link to={`/orders/${order.id}`}>
                  <Button size="sm">Track / Details</Button>
                </Link>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
};

export const OrderTrackingPage: React.FC<{ profile: Profile }> = ({ profile }) => {
  const { id } = useParams<{ id: string }>();
  const db = usePlatformSnapshot();
  const { pushToast } = useToast();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [foodRating, setFoodRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [comment, setComment] = useState('');

  const order = db.orders.find((o) => o.id === id && o.customer_id === profile.id);
  if (!order) {
    return <EmptyState title="Order not found" description="We could not locate this order in your account." />;
  }

  const partner = order.delivery_partner_id
    ? db.delivery_partners.find((p) => p.id === order.delivery_partner_id) ?? null
    : null;
  const latestLoc = partner
    ? db.delivery_locations
        .filter((l) => l.partner_id === partner.id)
        .sort((a, b) => new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime())[0] ?? null
    : null;
  const existingReview = db.reviews.find((r) => r.order_id === order.id);

  const canCancel = ['pending_payment', 'payment_failed', 'placed', 'accepted'].includes(order.status);

  const handleCancel = async () => {
    await customerService.updateOrderStatus({
      order_id: order.id,
      to_status: 'cancelled',
      actor_id: profile.id,
      actor_role: 'customer',
      reason: 'Cancelled by customer',
    });
    pushToast('Order cancelled');
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    await customerService.submitReview({
      order_id: order.id,
      customer_id: profile.id,
      customer_name: profile.full_name,
      restaurant_id: order.restaurant_id,
      partner_id: order.delivery_partner_id,
      food_rating: foodRating,
      delivery_rating: deliveryRating,
      comment,
      photo_urls: [],
    });
    setReviewOpen(false);
    pushToast('Thank you for rating your order!');
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--zr-brand)]">{order.order_number}</p>
          <h1 className="text-2xl font-extrabold tracking-tight">{order.restaurant_name}</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => downloadInvoice(order)}>
            <Download className="size-4" /> Invoice
          </Button>
          {canCancel && (
            <Button variant="danger" size="sm" onClick={() => void handleCancel()}>
              Cancel Order
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="p-5 lg:col-span-2 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">Live Order Progress</h2>
            <Badge tone="brand">{order.status.replace(/_/g, ' ').toUpperCase()}</Badge>
          </div>

          <OrderTimeline status={order.status} />

          {/* Delivery OTP */}
          {['picked_up', 'out_for_delivery', 'ready_for_pickup'].includes(order.status) && (
            <div className="p-4 rounded-xl bg-[var(--zr-brand)]/10 border border-[var(--zr-brand)]/30 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-[var(--zr-brand)] uppercase">Customer Delivery OTP</p>
                <p className="text-xs text-[var(--zr-text-muted)]">Share this code with your rider upon arrival</p>
              </div>
              <span className="text-2xl font-extrabold tracking-widest tabular-nums">{order.delivery_otp}</span>
            </div>
          )}

          {/* Live Partner & GPS Telemetry */}
          {partner && (
            <div className="p-4 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface-muted)] space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Navigation className="size-5 text-[var(--zr-brand)]" />
                  <div>
                    <p className="font-bold text-sm">{partner.full_name ?? 'Delivery Partner'}</p>
                    <p className="text-xs text-[var(--zr-text-muted)]">
                      {partner.vehicle_type.toUpperCase()} · {partner.vehicle_number} · ★ {partner.rating_avg.toFixed(1)}
                    </p>
                  </div>
                </div>
                {partner.phone && (
                  <a href={`tel:${partner.phone}`} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[var(--zr-surface)] border border-[var(--zr-border)] text-xs font-bold">
                    <Phone className="size-3.5" /> Call
                  </a>
                )}
              </div>
              <p className="text-xs text-[var(--zr-text-muted)] flex items-center gap-1.5">
                <MapPin className="size-3.5" />
                {latestLoc
                  ? `Live GPS: ${latestLoc.latitude.toFixed(4)}, ${latestLoc.longitude.toFixed(4)} (updated ${new Date(latestLoc.recorded_at).toLocaleTimeString()})`
                  : 'Waiting for partner GPS ping...'}
              </p>
              <p className="text-[11px] text-[var(--zr-text-muted)]">
                Interactive map tile rendering activates with Phase 6 Google Maps / Mappls key.
              </p>
            </div>
          )}

          {order.status === 'delivered' && !existingReview && (
            <Button onClick={() => setReviewOpen(true)}>
              <Star className="size-4" /> Rate Food & Delivery
            </Button>
          )}
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="font-bold text-base">Order Summary</h2>
          <div className="space-y-2 text-sm">
            {(order.items ?? []).map((item) => (
              <div key={item.id} className="flex justify-between gap-2">
                <span>{item.quantity}x {item.item_name}</span>
                <span className="tabular-nums font-semibold">Rs.{item.line_total.toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-[var(--zr-border)] space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">Rs.{order.item_subtotal.toFixed(2)}</span></div>
            <div className="flex justify-between"><span>Delivery + Packaging + Fees</span><span className="tabular-nums">Rs.{(order.delivery_fee + order.packaging_fee + order.platform_fee).toFixed(2)}</span></div>
            <div className="flex justify-between"><span>Taxes</span><span className="tabular-nums">Rs.{order.tax_amount.toFixed(2)}</span></div>
            {order.discount_amount > 0 && <div className="flex justify-between text-emerald-600"><span>Discount</span><span>-Rs.{order.discount_amount.toFixed(2)}</span></div>}
            <div className="flex justify-between font-extrabold text-sm pt-2 border-t border-[var(--zr-border)]">
              <span>Total</span><span className="tabular-nums">Rs.{order.total_amount.toFixed(2)}</span>
            </div>
          </div>
        </Card>
      </div>

      <Dialog open={reviewOpen} onClose={() => setReviewOpen(false)} title="Rate Your Experience">
        <form onSubmit={handleSubmitReview} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1">Food Rating (1-5)</label>
            <input type="number" min={1} max={5} value={foodRating} onChange={(e) => setFoodRating(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)]" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Delivery Rating (1-5)</label>
            <input type="number" min={1} max={5} value={deliveryRating} onChange={(e) => setDeliveryRating(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)]" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Review Comment</label>
            <textarea rows={3} value={comment} onChange={(e) => setComment(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm" placeholder="How was the food and packaging?" />
          </div>
          <Button type="submit" className="w-full">Submit Review</Button>
        </form>
      </Dialog>
    </div>
  );
};
