import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { DeliveryPartner, Profile } from '@zestroute/shared';
import { Badge, Button, Card, EmptyState, useToast } from '@zestroute/ui';
import { MapPin, Navigation, Phone, ShieldCheck } from 'lucide-react';
import { deliveryService, useDeliverySnapshot } from '../services/deliveryApi';

export const ActiveDeliveryPage: React.FC<{ partner: DeliveryPartner; profile: Profile }> = ({ partner, profile }) => {
  const { id } = useParams<{ id: string }>();
  const db = useDeliverySnapshot();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [pickupOtpInput, setPickupOtpInput] = useState('');
  const [deliveryOtpInput, setDeliveryOtpInput] = useState('');
  const [failReason, setFailReason] = useState('');

  const order = db.orders.find((o) => o.id === id && o.delivery_partner_id === partner.id);
  if (!order) {
    return <EmptyState title="No active delivery found" description="Select an active delivery from your dashboard." />;
  }

  const restaurant = db.restaurants.find((r) => r.id === order.restaurant_id);
  const customer = db.profiles.find((p) => p.id === order.customer_id);

  const sendLiveGpsPing = async () => {
    const targetLat = ['picked_up', 'out_for_delivery'].includes(order.status)
      ? order.delivery_address_snapshot.latitude
      : (restaurant?.latitude ?? 12.9716);
    const targetLng = ['picked_up', 'out_for_delivery'].includes(order.status)
      ? order.delivery_address_snapshot.longitude
      : (restaurant?.longitude ?? 77.6412);
    await deliveryService.pushPartnerLocation(partner.id, order.id, targetLat, targetLng);
    pushToast('GPS location synced to live customer tracking');
  };

  const handlePickup = async () => {
    try {
      await deliveryService.updateOrderStatus({
        order_id: order.id,
        to_status: 'picked_up',
        actor_id: profile.id,
        actor_role: 'delivery_partner',
        otp: pickupOtpInput.trim(),
      });
      pushToast('Pickup confirmed! Navigate to customer.');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Pickup OTP invalid', 'error');
    }
  };

  const handleOutForDelivery = async () => {
    await deliveryService.updateOrderStatus({
      order_id: order.id,
      to_status: 'out_for_delivery',
      actor_id: profile.id,
      actor_role: 'delivery_partner',
    });
    pushToast('Status updated: Out for delivery');
  };

  const handleDeliver = async () => {
    try {
      await deliveryService.updateOrderStatus({
        order_id: order.id,
        to_status: 'delivered',
        actor_id: profile.id,
        actor_role: 'delivery_partner',
        otp: deliveryOtpInput.trim(),
      });
      pushToast(`Order ${order.order_number} delivered! Rs.${order.partner_earning_amount.toFixed(2)} credited.`);
      navigate('/');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delivery OTP invalid', 'error');
    }
  };

  const handleFailedDelivery = async () => {
    await deliveryService.updateOrderStatus({
      order_id: order.id,
      to_status: 'delivery_failed',
      actor_id: profile.id,
      actor_role: 'delivery_partner',
      reason: failReason || 'Customer unreachable after multiple attempts',
    });
    pushToast('Marked delivery_failed — Admin notified', 'error');
    navigate('/');
  };

  return (
    <div className="space-y-5 pb-24 max-w-2xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold text-[var(--zr-brand)]">{order.order_number}</p>
          <h1 className="text-xl font-extrabold">{order.restaurant_name}</h1>
        </div>
        <Badge tone="brand">{order.status.replace(/_/g, ' ').toUpperCase()}</Badge>
      </div>

      {/* Stage 1: Restaurant Pickup */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--zr-text-muted)]">1. Pickup Location</h2>
          <Button size="sm" variant="outline" onClick={() => void sendLiveGpsPing()}>
            <Navigation className="size-3.5" /> Sync GPS Ping
          </Button>
        </div>
        <p className="font-bold text-sm">{restaurant?.name}</p>
        <p className="text-xs text-[var(--zr-text-muted)]">{restaurant?.address_line1}</p>

        {['accepted', 'preparing', 'ready_for_pickup'].includes(order.status) && (
          <div className="pt-3 border-t border-[var(--zr-border)] space-y-3">
            {order.status !== 'ready_for_pickup' && (
              <p className="text-xs text-amber-600 font-semibold">Kitchen is still preparing — wait for Ready for Pickup (or verify Pickup OTP when handed over).</p>
            )}
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={pickupOtpInput}
                onChange={(e) => setPickupOtpInput(e.target.value)}
                placeholder="Enter 4-digit Pickup OTP"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm font-mono tracking-widest"
              />
              <Button size="lg" onClick={() => void handlePickup()} disabled={order.status !== 'ready_for_pickup'}>
                Confirm Pickup
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Stage 2: Customer Dropoff */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--zr-text-muted)]">2. Customer Dropoff</h2>
          {customer?.phone && (
            <a href={`tel:${customer.phone}`} className="inline-flex items-center gap-1 text-xs font-bold text-[var(--zr-brand)]">
              <Phone className="size-3.5" /> Call Customer
            </a>
          )}
        </div>
        <p className="font-bold text-sm flex items-center gap-1.5">
          <MapPin className="size-4 text-[var(--zr-brand)]" />
          {order.delivery_address_snapshot.address_line1}, {order.delivery_address_snapshot.city}
        </p>
        {order.delivery_instructions && (
          <p className="text-xs p-2.5 rounded-xl bg-[var(--zr-surface-muted)]">Note: {order.delivery_instructions}</p>
        )}
        {order.payment_method === 'cod' && (
          <p className="text-sm font-extrabold text-amber-600">Collect Cash on Delivery: Rs.{order.total_amount.toFixed(2)}</p>
        )}

        {order.status === 'picked_up' && (
          <Button size="lg" className="w-full" onClick={() => void handleOutForDelivery()}>
            Start Navigation · Out for Delivery
          </Button>
        )}

        {['picked_up', 'out_for_delivery'].includes(order.status) && (
          <div className="pt-3 border-t border-[var(--zr-border)] space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={deliveryOtpInput}
                onChange={(e) => setDeliveryOtpInput(e.target.value)}
                placeholder="Customer Delivery OTP"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm font-mono tracking-widest"
              />
              <Button size="lg" onClick={() => void handleDeliver()}>
                <ShieldCheck className="size-4" /> Complete Delivery
              </Button>
            </div>
            <div className="flex gap-2 pt-2">
              <input
                type="text"
                value={failReason}
                onChange={(e) => setFailReason(e.target.value)}
                placeholder="Issue reason (if undeliverable)"
                className="flex-1 px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-xs"
              />
              <Button size="sm" variant="danger" onClick={() => void handleFailedDelivery()}>
                Report Failed
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
