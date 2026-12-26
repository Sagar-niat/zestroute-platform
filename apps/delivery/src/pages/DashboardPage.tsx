import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DeliveryPartner, Profile } from '@zestroute/shared';
import { Badge, Button, Card, EmptyState, StatCard, useToast } from '@zestroute/ui';
import { AlertTriangle, BellRing, Check, MapPin, Navigation, Power, X } from 'lucide-react';
import { deliveryService, useDeliverySnapshot } from '../services/deliveryApi';

export const DashboardPage: React.FC<{ partner: DeliveryPartner; profile: Profile }> = ({ partner }) => {
  const db = useDeliverySnapshot();
  const { pushToast } = useToast();
  const [gpsStatus, setGpsStatus] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [tick, setTick] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.permissions) {
      navigator.permissions.query({ name: 'geolocation' }).then((res) => {
        setGpsStatus(res.state === 'granted' ? 'granted' : res.state === 'denied' ? 'denied' : 'unknown');
      }).catch(() => {});
    }
  }, []);

  const incomingOffers = db.delivery_assignments.filter(
    (a) => a.partner_id === partner.id && a.status === 'offered'
  );
  const activeOrders = db.orders.filter(
    (o) =>
      o.delivery_partner_id === partner.id &&
      ['accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'out_for_delivery'].includes(o.status)
  );
  const deliveredToday = db.orders.filter(
    (o) => o.delivery_partner_id === partner.id && o.status === 'delivered'
  );
  const earningsSum = deliveredToday.reduce((s, o) => s + o.partner_earning_amount, 0);

  const toggleOnline = async () => {
    try {
      let coords: { latitude: number; longitude: number } | undefined;
      if (!partner.is_online) {
        coords = { latitude: 12.9738, longitude: 77.6382 };
        if (typeof navigator !== 'undefined' && navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              setGpsStatus('granted');
              void deliveryService.pushPartnerLocation(partner.id, null, pos.coords.latitude, pos.coords.longitude);
            },
            () => setGpsStatus('denied'),
            { timeout: 4000 }
          );
        }
      }
      await deliveryService.setPartnerOnline(partner.id, !partner.is_online, coords);
      pushToast(!partner.is_online ? 'You are now ONLINE and ready for offers' : 'You are now OFFLINE');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not switch availability', 'error');
    }
  };

  return (
    <div className="space-y-6 pb-24">
      {/* Online / Offline Hero Toggle */}
      <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-extrabold">{partner.full_name ?? 'Partner'}</h1>
            <Badge tone={partner.is_online ? 'success' : 'neutral'}>
              {partner.is_online ? 'ONLINE' : 'OFFLINE'}
            </Badge>
          </div>
          <p className="text-xs text-[var(--zr-text-muted)]">
            {partner.vehicle_type.toUpperCase()} · {partner.vehicle_number} · KYC: {partner.verification_status}
          </p>
        </div>

        <Button
          size="lg"
          variant={partner.is_online ? 'secondary' : 'primary'}
          onClick={() => void toggleOnline()}
          className="w-full sm:w-auto"
        >
          <Power className="size-5" />
          {partner.is_online ? 'Go Offline' : 'Go Online to Receive Orders'}
        </Button>
      </Card>

      {/* Transparent Location Permission Notice (Never pretends background GPS works if blocked) */}
      <Card className="p-4 flex items-start gap-3 bg-[var(--zr-surface-muted)]">
        <AlertTriangle className="size-5 text-amber-500 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <p className="font-bold">
            Location Telemetry Status: {gpsStatus === 'granted' ? 'Foreground GPS Active' : gpsStatus === 'denied' ? 'Permission Denied — Enable GPS in Device Settings' : 'Browser Foreground / Native Capacitor Ready'}
          </p>
          <p className="text-[var(--zr-text-muted)]">
            Live tracking runs only while the app is open with location permission granted, or in the Capacitor native Android/iOS build with background location permission approved.
          </p>
        </div>
      </Card>

      {/* KPI Summary */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Earnings" value={`Rs.${earningsSum.toFixed(0)}`} />
        <StatCard label="Active" value={activeOrders.length} />
        <StatCard label="Rating" value={`${partner.rating_avg.toFixed(1)} ★`} />
      </div>

      {/* Incoming Assignment Offers */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold flex items-center gap-2">
          <BellRing className="size-5 text-[var(--zr-brand)]" /> Delivery Requests ({incomingOffers.length})
        </h2>

        {incomingOffers.length === 0 ? (
          <EmptyState
            title={partner.is_online ? 'Listening for nearby dispatch offers' : 'You are currently offline'}
            description={partner.is_online ? 'When a nearby restaurant accepts an order, your assignment card will appear here.' : 'Tap Go Online above to start receiving delivery requests.'}
          />
        ) : (
          <div className="space-y-4">
            {incomingOffers.map((offer) => {
              const ord = db.orders.find((o) => o.id === offer.order_id);
              const rest = db.restaurants.find((r) => r.id === ord?.restaurant_id);
              const secsLeft = Math.max(0, Math.ceil((new Date(offer.expires_at).getTime() - tick) / 1000));

              return (
                <Card key={offer.id} className="p-5 border-2 border-[var(--zr-brand)] space-y-4">
                  <div className="flex items-center justify-between">
                    <Badge tone="brand">Offer expires in {secsLeft}s</Badge>
                    <span className="text-lg font-extrabold text-emerald-600 tabular-nums">
                      Est. Rs.{offer.estimated_earning.toFixed(2)}
                    </span>
                  </div>
                  <div className="space-y-1 text-sm">
                    <p className="font-bold flex items-center gap-1.5">
                      <MapPin className="size-4 text-[var(--zr-brand)]" /> Pickup: {rest?.name} ({offer.distance_to_restaurant_km} km away)
                    </p>
                    <p className="text-xs text-[var(--zr-text-muted)]">
                      Dropoff: {ord?.delivery_address_snapshot.address_line1}, {ord?.delivery_address_snapshot.city} ({ord?.distance_km} km trip)
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Button
                      size="lg"
                      onClick={() => void deliveryService.respondDispatch(offer.id, partner.id, 'accept').then(() => pushToast('Delivery accepted! Navigate to restaurant.'))}
                    >
                      <Check className="size-5" /> Accept
                    </Button>
                    <Button
                      size="lg"
                      variant="danger"
                      onClick={() => void deliveryService.respondDispatch(offer.id, partner.id, 'reject', 'Too far').then(() => pushToast('Declined — reassigned to next partner'))}
                    >
                      <X className="size-5" /> Decline
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Assigned Deliveries */}
      {activeOrders.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-extrabold">Active Deliveries ({activeOrders.length})</h2>
          {activeOrders.map((ord) => (
            <Link key={ord.id} to={`/active/${ord.id}`}>
              <Card className="p-4 border-l-4 border-l-emerald-600 flex items-center justify-between">
                <div>
                  <p className="font-extrabold">{ord.order_number} · {ord.restaurant_name}</p>
                  <p className="text-xs text-[var(--zr-text-muted)]">Status: {ord.status.replace(/_/g, ' ').toUpperCase()}</p>
                </div>
                <Button size="sm">
                  <Navigation className="size-4" /> Open Trip
                </Button>
              </Card>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
};
