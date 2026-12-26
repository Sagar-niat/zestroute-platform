import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AddressSchema,
  calculatePriceBreakdown,
  type CustomerAddress,
  type PaymentMethod,
  type Profile,
} from '@zestroute/shared';
import { Badge, Button, Card, Dialog, EmptyState, VegIndicator, useToast } from '@zestroute/ui';
import { CreditCard, Minus, Plus, ShieldCheck, Tag, Trash2, Wallet } from 'lucide-react';
import { customerService, usePlatformSnapshot } from '../services/customerApi';
import { useCartStore } from '../store/cartStore';

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  upi: 'UPI (GPay / PhonePe / Paytm)',
  card: 'Credit / Debit Card',
  netbanking: 'Net Banking',
  wallet: 'Third-Party Wallets',
  cod: 'Cash on Delivery',
  zest_wallet: 'ZestWallet Balance',
};

export const CheckoutPage: React.FC<{
  profile: Profile;
  selectedAddress: CustomerAddress | null;
  onSelectAddress: (addr: CustomerAddress) => void;
}> = ({ profile, selectedAddress, onSelectAddress }) => {
  const db = usePlatformSnapshot();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const {
    restaurantId,
    items,
    couponCode,
    tipAmount,
    useWallet,
    contactlessDelivery,
    deliveryInstructions,
    updateQty,
    clearCart,
    setCouponCode,
    setTipAmount,
    setUseWallet,
    setContactless,
    setInstructions,
  } = useCartStore();

  const [couponInput, setCouponInput] = useState(couponCode ?? '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledFor, setScheduledFor] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [newAddr, setNewAddr] = useState({
    label: 'Other',
    address_line1: '',
    address_line2: '',
    landmark: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    postal_code: '560038',
    latitude: 12.9716,
    longitude: 77.6412,
    delivery_instructions: '',
    is_default: false,
  });

  const userAddresses = db.addresses.filter((a) => a.user_id === profile.id);
  const activeAddress = selectedAddress ?? userAddresses.find((a) => a.is_default) ?? userAddresses[0] ?? null;
  const restaurant = db.restaurants.find((r) => r.id === restaurantId) ?? null;

  const activeCoupon = useMemo(() => {
    if (!couponCode) return null;
    return db.coupons.find((c) => c.code.toUpperCase() === couponCode.toUpperCase() && c.is_active) ?? null;
  }, [db.coupons, couponCode]);

  const hasActivePass = db.subscriptions.some((s) => s.user_id === profile.id && s.status === 'active');

  const breakdown = useMemo(() => {
    if (!restaurant || !activeAddress || items.length === 0) return null;
    return calculatePriceBreakdown({
      items: items.map((i) => ({
        unitPrice: i.unitPrice,
        addonsTotal: i.addons.reduce((s, a) => s + a.price, 0),
        quantity: i.quantity,
      })),
      restaurant,
      customerCoords: { latitude: activeAddress.latitude, longitude: activeAddress.longitude },
      settings: db.settings,
      coupon: activeCoupon,
      tipAmount,
      useWallet,
      walletBalance: profile.wallet_balance,
      hasActivePass,
    });
  }, [restaurant, activeAddress, items, db.settings, activeCoupon, tipAmount, useWallet, profile.wallet_balance, hasActivePass]);

  if (!restaurant || items.length === 0) {
    return (
      <div className="py-10">
        <EmptyState
          title="Your cart is empty"
          description="Explore nearby restaurants and add delicious dishes to get started."
          actionLabel="Browse Restaurants"
          onAction={() => navigate('/')}
        />
      </div>
    );
  }

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponCode(null);
      return;
    }
    const found = db.coupons.find((c) => c.code.toUpperCase() === code && c.is_active);
    if (!found) {
      pushToast('Invalid or expired coupon code', 'error');
      return;
    }
    if (breakdown && breakdown.itemSubtotal < found.min_order_amount) {
      pushToast(`Add Rs.${(found.min_order_amount - breakdown.itemSubtotal).toFixed(0)} more to use ${found.code}`, 'error');
      return;
    }
    setCouponCode(found.code);
    pushToast(`Coupon ${found.code} applied!`);
  };

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = AddressSchema.safeParse(newAddr);
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message ?? 'Invalid address', 'error');
      return;
    }
    const saved = await customerService.saveAddress(profile.id, {
      ...parsed.data,
      address_line2: parsed.data.address_line2 || null,
      landmark: parsed.data.landmark || null,
      delivery_instructions: parsed.data.delivery_instructions || null,
    });
    onSelectAddress(saved);
    setAddressModalOpen(false);
    pushToast('Delivery address saved');
  };

  const handlePlaceOrder = async () => {
    if (!activeAddress) {
      pushToast('Please select or add a delivery address', 'error');
      return;
    }
    if (breakdown && breakdown.itemSubtotal < restaurant.min_order_amount) {
      pushToast(`Minimum order amount for ${restaurant.name} is Rs.${restaurant.min_order_amount}`, 'error');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = crypto.randomUUID();
      const result = await customerService.createOrder({
        idempotency_key: idempotencyKey,
        customer_id: profile.id,
        restaurant_id: restaurant.id,
        address_id: activeAddress.id,
        payment_method: paymentMethod,
        coupon_code: couponCode,
        tip_amount: tipAmount,
        use_wallet: useWallet,
        delivery_instructions: deliveryInstructions,
        contactless_delivery: contactlessDelivery,
        is_scheduled: isScheduled,
        scheduled_for: isScheduled && scheduledFor ? new Date(scheduledFor).toISOString() : null,
        items: items.map((i) => ({
          menu_item_id: i.menuItemId,
          variant_id: i.variantId,
          addon_ids: i.addons.map((a) => a.id),
          quantity: i.quantity,
          special_instructions: i.specialInstructions,
        })),
      });

      const createdOrder = result.order;
      if (createdOrder.status === 'placed' || createdOrder.is_paid) {
        clearCart();
        pushToast(`Order ${createdOrder.order_number} placed!`);
        navigate(`/orders/${createdOrder.id}`);
      } else {
        setPendingOrderId(createdOrder.id);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Could not create order', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPayment = async (outcome: 'captured' | 'failed') => {
    if (!pendingOrderId) return;
    setSubmitting(true);
    try {
      const updated = await customerService.verifyPayment({
        order_id: pendingOrderId,
        simulate_outcome: outcome,
        failure_reason: outcome === 'failed' ? 'Bank declined payment authorization' : undefined,
      });
      setPendingOrderId(null);
      if (outcome === 'captured') {
        clearCart();
        pushToast(`Payment verified! Order ${updated.order_number} sent to kitchen.`);
        navigate(`/orders/${updated.id}`);
      } else {
        pushToast('Payment verification failed. Order marked payment_failed — you can retry.', 'error');
        navigate(`/orders/${updated.id}`);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Verification error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const enabledMethods = (Object.keys(PAYMENT_LABELS) as PaymentMethod[]).filter(
    (m) => db.settings.payment_methods[m] !== false
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-24">
      {/* Left 2 Columns: Cart, Address, Preferences, Payment */}
      <div className="lg:col-span-2 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Checkout</h1>
            <p className="text-xs text-[var(--zr-text-muted)]">Ordering from {restaurant.name}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={clearCart}>
            <Trash2 className="size-4" /> Clear Cart
          </Button>
        </div>

        {/* Cart Items */}
        <Card className="p-4 sm:p-5 space-y-4">
          <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--zr-text-muted)]">Your Items</h2>
          <div className="divide-y divide-[var(--zr-border)]">
            {items.map((item) => {
              const unitPlusAddons = item.unitPrice + item.addons.reduce((s, a) => s + a.price, 0);
              return (
                <div key={item.cartItemId} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <VegIndicator type={item.dietaryType} />
                      <span className="font-bold text-sm">{item.name}</span>
                    </div>
                    {item.variantName && <p className="text-xs text-[var(--zr-text-muted)]">{item.variantName}</p>}
                    {item.addons.length > 0 && (
                      <p className="text-xs text-[var(--zr-text-muted)]">
                        + {item.addons.map((a) => a.name).join(', ')}
                      </p>
                    )}
                    {item.specialInstructions && (
                      <p className="text-xs italic text-[var(--zr-text-muted)]">“{item.specialInstructions}”</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--zr-border)] px-2 py-1">
                      <button type="button" onClick={() => updateQty(item.cartItemId, -1)} aria-label="Remove one">
                        <Minus className="size-3.5" />
                      </button>
                      <span className="text-xs font-extrabold tabular-nums">{item.quantity}</span>
                      <button type="button" onClick={() => updateQty(item.cartItemId, 1)} aria-label="Add one">
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-bold tabular-nums w-20 text-right">
                      Rs.{(unitPlusAddons * item.quantity).toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Delivery Address */}
        <Card className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--zr-text-muted)]">Delivery Address</h2>
            <Button variant="outline" size="sm" onClick={() => setAddressModalOpen(true)}>
              + Add Address
            </Button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {userAddresses.map((addr) => (
              <button
                key={addr.id}
                type="button"
                onClick={() => onSelectAddress(addr)}
                className={`p-3.5 rounded-xl border text-left cursor-pointer ${
                  activeAddress?.id === addr.id
                    ? 'border-[var(--zr-brand)] bg-[var(--zr-brand)]/8'
                    : 'border-[var(--zr-border)]'
                }`}
              >
                <p className="font-bold text-sm">{addr.label}</p>
                <p className="text-xs text-[var(--zr-text-muted)] mt-1">{addr.address_line1}, {addr.city}</p>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={contactlessDelivery}
                onChange={(e) => setContactless(e.target.checked)}
              />
              Leave at door (Contactless Delivery)
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input type="checkbox" checked={isScheduled} onChange={(e) => setIsScheduled(e.target.checked)} />
              Schedule delivery for later
            </label>
          </div>
          {isScheduled && (
            <input
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
            />
          )}
          <input
            type="text"
            value={deliveryInstructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Delivery instructions for rider (e.g. Gate code, call upon arrival)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
          />
        </Card>

        {/* Payment Method */}
        <Card className="p-4 sm:p-5 space-y-3">
          <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--zr-text-muted)] flex items-center gap-2">
            <CreditCard className="size-4" /> Payment Method
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {enabledMethods.map((m) => (
              <label
                key={m}
                className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer text-sm font-semibold ${
                  paymentMethod === m ? 'border-[var(--zr-brand)] bg-[var(--zr-brand)]/8' : 'border-[var(--zr-border)]'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === m}
                  onChange={() => setPaymentMethod(m)}
                />
                <span>{PAYMENT_LABELS[m]}</span>
              </label>
            ))}
          </div>
        </Card>
      </div>

      {/* Right Column: Offers, Tip, Wallet & Complete Price Breakdown */}
      <div className="space-y-5">
        <Card className="p-4 sm:p-5 space-y-4">
          <h2 className="font-bold text-sm uppercase tracking-wider text-[var(--zr-text-muted)] flex items-center gap-2">
            <Tag className="size-4" /> Offers & Coupons
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="Enter promo code"
              className="flex-1 px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm uppercase"
            />
            <Button size="sm" variant="secondary" onClick={handleApplyCoupon}>
              Apply
            </Button>
          </div>
          <div className="space-y-1.5">
            {db.coupons.filter((c) => c.is_active).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCouponInput(c.code);
                  setCouponCode(c.code);
                  pushToast(`Coupon ${c.code} selected`);
                }}
                className="w-full text-left p-2.5 rounded-xl bg-[var(--zr-surface-muted)] hover:opacity-90 text-xs cursor-pointer"
              >
                <span className="font-extrabold text-[var(--zr-brand)]">{c.code}</span> — {c.title}
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-4 sm:p-5 space-y-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--zr-text-muted)] mb-2">
              Tip Your Delivery Partner
            </p>
            <div className="flex gap-2">
              {[0, 20, 30, 50].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTipAmount(amt)}
                  className={`flex-1 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
                    tipAmount === amt
                      ? 'border-[var(--zr-brand)] bg-[var(--zr-brand)] text-white'
                      : 'border-[var(--zr-border)]'
                  }`}
                >
                  {amt === 0 ? 'None' : `Rs.${amt}`}
                </button>
              ))}
            </div>
          </div>

          {profile.wallet_balance > 0 && (
            <label className="flex items-center justify-between p-3 rounded-xl bg-[var(--zr-surface-muted)] cursor-pointer text-xs font-semibold">
              <span className="flex items-center gap-2">
                <Wallet className="size-4 text-[var(--zr-brand)]" />
                Use ZestWallet (Rs.{profile.wallet_balance.toFixed(2)} available)
              </span>
              <input type="checkbox" checked={useWallet} onChange={(e) => setUseWallet(e.target.checked)} />
            </label>
          )}

          {breakdown && (
            <div className="space-y-2 pt-3 border-t border-[var(--zr-border)] text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--zr-text-muted)]">Item Subtotal</span>
                <span className="tabular-nums font-semibold">Rs.{breakdown.itemSubtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--zr-text-muted)]">Packaging Charges</span>
                <span className="tabular-nums">Rs.{breakdown.packagingFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--zr-text-muted)]">Delivery Fee ({breakdown.distanceKm} km)</span>
                <span className="tabular-nums">
                  {breakdown.deliveryFee === 0 ? <Badge tone="success">FREE</Badge> : `Rs.${breakdown.deliveryFee.toFixed(2)}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--zr-text-muted)]">Platform Fee</span>
                <span className="tabular-nums">Rs.{breakdown.platformFee.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--zr-text-muted)]">GST & Restaurant Taxes</span>
                <span className="tabular-nums">Rs.{breakdown.taxAmount.toFixed(2)}</span>
              </div>
              {breakdown.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>Coupon Discount ({activeCoupon?.code})</span>
                  <span className="tabular-nums">-Rs.{breakdown.discountAmount.toFixed(2)}</span>
                </div>
              )}
              {breakdown.tipAmount > 0 && (
                <div className="flex justify-between">
                  <span className="text-[var(--zr-text-muted)]">Partner Tip</span>
                  <span className="tabular-nums">Rs.{breakdown.tipAmount.toFixed(2)}</span>
                </div>
              )}
              {breakdown.walletUsed > 0 && (
                <div className="flex justify-between text-emerald-600 font-semibold">
                  <span>ZestWallet Applied</span>
                  <span className="tabular-nums">-Rs.{breakdown.walletUsed.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between pt-3 border-t border-[var(--zr-border)] text-base font-extrabold">
                <span>To Pay</span>
                <span className="tabular-nums">Rs.{breakdown.totalAmount.toFixed(2)}</span>
              </div>
            </div>
          )}

          <Button onClick={handlePlaceOrder} loading={submitting} className="w-full" size="lg">
            {paymentMethod === 'cod' ? 'Place Order (Cash on Delivery)' : `Proceed to Pay Rs.${breakdown?.totalAmount.toFixed(2) ?? '0.00'}`}
          </Button>
          <p className="text-[11px] text-[var(--zr-text-muted)] flex items-center gap-1.5">
            <ShieldCheck className="size-3.5 text-emerald-600 shrink-0" />
            Payment is never marked paid until verified on the backend.
          </p>
        </Card>
      </div>

      {/* Backend Payment Verification Dialog (Phase 6 Razorpay ready) */}
      <Dialog
        open={Boolean(pendingOrderId)}
        onClose={() => setPendingOrderId(null)}
        title="Backend Payment Verification"
        description="Razorpay live keys are held for Phase 6. Trigger backend verification outcome to test real payment capture vs failure handling."
      >
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[var(--zr-surface-muted)] text-xs space-y-1">
            <p className="font-bold">Payment Method: {PAYMENT_LABELS[paymentMethod]}</p>
            <p className="text-[var(--zr-text-muted)]">
              Edge Function <code>verify-payment</code> verifies HMAC-SHA256 signature and records immutable ledger transactions.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <Button onClick={() => void handleVerifyPayment('captured')} loading={submitting} className="flex-1">
              Verify & Capture Payment
            </Button>
            <Button variant="danger" onClick={() => void handleVerifyPayment('failed')} loading={submitting}>
              Simulate Failed Payment
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Add Address Dialog */}
      <Dialog open={addressModalOpen} onClose={() => setAddressModalOpen(false)} title="Add Delivery Address">
        <form onSubmit={handleSaveNewAddress} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Label</label>
              <input
                type="text"
                required
                value={newAddr.label}
                onChange={(e) => setNewAddr({ ...newAddr, label: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Postal Code</label>
              <input
                type="text"
                required
                value={newAddr.postal_code}
                onChange={(e) => setNewAddr({ ...newAddr, postal_code: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Street Address</label>
            <input
              type="text"
              required
              value={newAddr.address_line1}
              onChange={(e) => setNewAddr({ ...newAddr, address_line1: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">City</label>
              <input
                type="text"
                required
                value={newAddr.city}
                onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">State</label>
              <input
                type="text"
                required
                value={newAddr.state}
                onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-[var(--zr-border)] bg-[var(--zr-surface)] text-sm"
              />
            </div>
          </div>
          <Button type="submit" className="w-full">Save Address</Button>
        </form>
      </Dialog>
    </div>
  );
};
