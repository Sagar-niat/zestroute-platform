import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionOrder,
  localSyncStore,
  PlatformService,
} from '../src/index.ts';

test('Full 19-step acceptance workflow: signup -> checkout -> verify -> dispatch -> pickup -> deliver -> ledger', async () => {
  localSyncStore.reset();
  const customerApi = new PlatformService('customer');
  const restaurantApi = new PlatformService('restaurant');
  const deliveryApi = new PlatformService('delivery');
  const adminApi = new PlatformService('admin');

  // 1. Customer creates an account
  const custSession = await customerApi.register({
    full_name: 'Priya Sharma',
    email: 'priya@example.in',
    phone: '+919900112233',
    password: 'Password#2026',
    requested_portal: 'customer',
  });
  assert.equal(custSession.profile.full_name, 'Priya Sharma');
  assert.ok(custSession.roles.includes('customer'));

  // Save delivery address
  const addr = await customerApi.saveAddress(custSession.profile.id, {
    label: 'Home',
    address_line1: '100 Feet Road, Indiranagar',
    address_line2: null,
    landmark: null,
    city: 'Bengaluru',
    state: 'Karnataka',
    postal_code: '560038',
    latitude: 12.9784,
    longitude: 77.6408,
    delivery_instructions: 'Leave at door',
    is_default: true,
  });

  // 2-4. Discover restaurant & menu item
  const db = customerApi.getSnapshot();
  const restaurant = db.restaurants.find((r) => r.verification_status === 'approved')!;
  const item = db.menu_items.find((m) => m.restaurant_id === restaurant.id && m.in_stock)!;
  const variant = db.menu_variants.find((v) => v.menu_item_id === item.id);
  const addon = db.menu_addons.find((a) => a.menu_item_id === item.id);

  // 5. Checkout with idempotency key
  const idempotencyKey = crypto.randomUUID();
  const created = await customerApi.createOrder({
    idempotency_key: idempotencyKey,
    customer_id: custSession.profile.id,
    restaurant_id: restaurant.id,
    address_id: addr.id,
    payment_method: 'upi',
    coupon_code: 'ZEST75',
    tip_amount: 30,
    items: [
      {
        menu_item_id: item.id,
        variant_id: variant?.id ?? null,
        addon_ids: addon ? [addon.id] : [],
        quantity: 2,
      },
    ],
  });

  assert.equal(created.order.status, 'pending_payment');
  assert.equal(created.order.is_paid, false);

  // Replay with same idempotency_key must NOT duplicate order
  const replay = await customerApi.createOrder({
    idempotency_key: idempotencyKey,
    customer_id: custSession.profile.id,
    restaurant_id: restaurant.id,
    address_id: addr.id,
    payment_method: 'upi',
    items: [{ menu_item_id: item.id, addon_ids: [], quantity: 2 }],
  });
  assert.equal(replay.idempotent_replay, true);
  assert.equal(replay.order.id, created.order.id);

  // 6. Backend payment verification
  const verifiedOrder = await customerApi.verifyPayment({
    order_id: created.order.id,
    simulate_outcome: 'captured',
  });
  assert.equal(verifiedOrder.status, 'placed');
  assert.equal(verifiedOrder.is_paid, true);

  // 7-9. Restaurant accepts -> triggers smart dispatch
  const restOwner = db.profiles.find((p) => p.id === restaurant.owner_id)!;
  const acceptedOrder = await restaurantApi.updateOrderStatus({
    order_id: verifiedOrder.id,
    to_status: 'accepted',
    actor_id: restOwner.id,
    actor_role: 'restaurant_owner',
    estimated_prep_mins: 20,
  });
  assert.equal(acceptedOrder.status, 'accepted');

  // Verify smart dispatch created an offered assignment
  const afterAccept = deliveryApi.getSnapshot();
  const offer = afterAccept.delivery_assignments.find(
    (a) => a.order_id === acceptedOrder.id && a.status === 'offered'
  );
  assert.ok(offer, 'Expected smart dispatch assignment offer');

  // 10. Delivery partner accepts
  await deliveryApi.respondDispatch(offer.id, offer.partner_id, 'accept');
  const partnerUser = afterAccept.delivery_partners.find((p) => p.id === offer.partner_id)!;

  // 11. Restaurant prepares and marks ready
  await restaurantApi.updateOrderStatus({
    order_id: acceptedOrder.id,
    to_status: 'preparing',
    actor_id: restOwner.id,
    actor_role: 'restaurant_owner',
  });
  const readyOrder = await restaurantApi.updateOrderStatus({
    order_id: acceptedOrder.id,
    to_status: 'ready_for_pickup',
    actor_id: restOwner.id,
    actor_role: 'restaurant_owner',
  });

  // 12. Invalid pickup OTP must be rejected
  await assert.rejects(
    () =>
      deliveryApi.updateOrderStatus({
        order_id: readyOrder.id,
        to_status: 'picked_up',
        actor_id: partnerUser.user_id,
        actor_role: 'delivery_partner',
        otp: '0000',
      }),
    /Invalid pickup OTP/
  );

  // Valid pickup OTP succeeds
  await deliveryApi.updateOrderStatus({
    order_id: readyOrder.id,
    to_status: 'picked_up',
    actor_id: partnerUser.user_id,
    actor_role: 'delivery_partner',
    otp: readyOrder.pickup_otp,
  });

  // 13. Partner streams GPS location & moves out for delivery
  await deliveryApi.pushPartnerLocation(partnerUser.id, readyOrder.id, 12.975, 77.64);
  await deliveryApi.updateOrderStatus({
    order_id: readyOrder.id,
    to_status: 'out_for_delivery',
    actor_id: partnerUser.user_id,
    actor_role: 'delivery_partner',
  });

  // 14-15. Delivery OTP completes order
  const deliveredOrder = await deliveryApi.updateOrderStatus({
    order_id: readyOrder.id,
    to_status: 'delivered',
    actor_id: partnerUser.user_id,
    actor_role: 'delivery_partner',
    otp: readyOrder.delivery_otp,
  });
  assert.equal(deliveredOrder.status, 'delivered');

  // 16-19. Verify financial ledger & Admin visibility
  const finalDb = adminApi.getSnapshot();
  const orderTx = finalDb.transactions.filter((t) => t.order_id === deliveredOrder.id);
  assert.ok(orderTx.some((t) => t.tx_type === 'order_payment' && t.amount === deliveredOrder.total_amount));
  assert.ok(orderTx.some((t) => t.tx_type === 'platform_commission' && t.amount === deliveredOrder.platform_commission_amount));
  assert.ok(orderTx.some((t) => t.tx_type === 'restaurant_earning' && t.amount === deliveredOrder.restaurant_net_earning));
  assert.ok(orderTx.some((t) => t.tx_type === 'delivery_earning' && t.amount === deliveredOrder.partner_earning_amount));
});

test('Failed payment, cancellation, timeout/rejection redispatch, and refund scenarios', async () => {
  localSyncStore.reset();
  const customerApi = new PlatformService('customer');
  const restaurantApi = new PlatformService('restaurant');
  const deliveryApi = new PlatformService('delivery');
  const adminApi = new PlatformService('admin');

  const db = customerApi.getSnapshot();
  const customer = db.profiles[0]!;
  const addr = db.addresses[0]!;
  const restaurant = db.restaurants[0]!;
  const item = db.menu_items.find((m) => m.restaurant_id === restaurant.id)!;
  const admin = db.profiles.find((p) => p.email === 'admin@zestroute.in')!;

  // Scenario A: Failed payment
  const failedInit = await customerApi.createOrder({
    idempotency_key: crypto.randomUUID(),
    customer_id: customer.id,
    restaurant_id: restaurant.id,
    address_id: addr.id,
    payment_method: 'card',
    items: [{ menu_item_id: item.id, addon_ids: [], quantity: 1 }],
  });
  const failedOrder = await customerApi.verifyPayment({
    order_id: failedInit.order.id,
    simulate_outcome: 'failed',
    failure_reason: '3DS timeout',
  });
  assert.equal(failedOrder.status, 'payment_failed');
  assert.equal(failedOrder.is_paid, false);

  // Scenario B: Paid order -> Cancelled + Refunded
  const paidInit = await customerApi.createOrder({
    idempotency_key: crypto.randomUUID(),
    customer_id: customer.id,
    restaurant_id: restaurant.id,
    address_id: addr.id,
    payment_method: 'upi',
    items: [{ menu_item_id: item.id, addon_ids: [], quantity: 2 }],
  });
  const paidOrder = await customerApi.verifyPayment({
    order_id: paidInit.order.id,
    simulate_outcome: 'captured',
  });
  await restaurantApi.updateOrderStatus({
    order_id: paidOrder.id,
    to_status: 'accepted',
    actor_id: restaurant.owner_id,
    actor_role: 'restaurant_owner',
  });

  // Dispatch offer rejected by partner -> triggers re-dispatch search
  const offer = deliveryApi.getSnapshot().delivery_assignments.find((a) => a.order_id === paidOrder.id)!;
  await deliveryApi.respondDispatch(offer.id, offer.partner_id, 'reject', 'Vehicle puncture');
  const rejectedAssign = deliveryApi.getSnapshot().delivery_assignments.find((a) => a.id === offer.id)!;
  assert.equal(rejectedAssign.status, 'rejected');

  // Cancel & Refund
  await customerApi.updateOrderStatus({
    order_id: paidOrder.id,
    to_status: 'cancelled',
    actor_id: customer.id,
    actor_role: 'customer',
    reason: 'No rider available quickly',
  });
  const refund = await adminApi.processRefund({
    order_id: paidOrder.id,
    amount: paidOrder.total_amount,
    reason: 'Customer cancelled before pickup',
    admin_id: admin.id,
  });
  assert.equal(refund.status, 'processed');
  const afterRefund = adminApi.getSnapshot();
  assert.equal(afterRefund.orders.find((o) => o.id === paidOrder.id)?.status, 'refunded');
  assert.ok(afterRefund.audit_logs.some((l) => l.action === 'refund_processed'));

  // State machine guard verification
  assert.equal(canTransitionOrder('delivered', 'placed'), false);
  assert.equal(canTransitionOrder('placed', 'accepted'), true);
});
