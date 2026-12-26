import { z } from 'https://esm.sh/zod@3.24.2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { haversineKm, requireAuthenticatedUser } from '../_shared/auth.ts';

const CreateOrderSchema = z.object({
  idempotency_key: z.string().uuid(),
  restaurant_id: z.string().uuid(),
  address_id: z.string().uuid(),
  payment_method: z.enum(['upi', 'card', 'netbanking', 'wallet', 'cod', 'zest_wallet']),
  coupon_code: z.string().max(40).optional().nullable(),
  tip_amount: z.number().min(0).max(2000).default(0),
  use_wallet: z.boolean().default(false),
  delivery_instructions: z.string().max(300).optional().nullable(),
  contactless_delivery: z.boolean().default(false),
  is_scheduled: z.boolean().default(false),
  scheduled_for: z.string().datetime().optional().nullable(),
  items: z.array(z.object({
    menu_item_id: z.string().uuid(),
    variant_id: z.string().uuid().optional().nullable(),
    addon_ids: z.array(z.string().uuid()).default([]),
    quantity: z.number().int().min(1).max(50),
    special_instructions: z.string().max(200).optional().nullable(),
  })).min(1),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { user, admin } = await requireAuthenticatedUser(req);
    const parsed = CreateOrderSchema.safeParse(await req.json());
    if (!parsed.success) {
      return errorResponse('Invalid order payload', 400, parsed.error.flatten());
    }
    const payload = parsed.data;

    // 1. Idempotency Check
    const { data: existingOrder } = await admin
      .from('orders')
      .select('*, order_items(*), payments(*)')
      .eq('idempotency_key', payload.idempotency_key)
      .maybeSingle();
    if (existingOrder) {
      return jsonResponse({ order: existingOrder, idempotent_replay: true });
    }

    // 2. Verify Restaurant & Address
    const [{ data: restaurant }, { data: address }, { data: settingsRows }, { data: profile }] = await Promise.all([
      admin.from('restaurants').select('*').eq('id', payload.restaurant_id).single(),
      admin.from('customer_addresses').select('*').eq('id', payload.address_id).eq('user_id', user.id).single(),
      admin.from('platform_settings').select('key, value'),
      admin.from('profiles').select('wallet_balance, status').eq('id', user.id).single(),
    ]);

    if (!restaurant || restaurant.verification_status !== 'approved' || !restaurant.is_active) {
      return errorResponse('Restaurant is currently unavailable', 400);
    }
    if (!restaurant.is_open || restaurant.is_temporarily_closed) {
      return errorResponse('Restaurant is currently closed for orders', 400);
    }
    if (!address) return errorResponse('Delivery address not found', 404);
    if (profile?.status === 'suspended') return errorResponse('Account suspended', 403);

    const settings = Object.fromEntries((settingsRows ?? []).map((r: { key: string; value: Record<string, unknown> }) => [r.key, r.value]));
    const feeRules = (settings.delivery_fee_rules ?? {}) as Record<string, number>;
    const platformFees = (settings.platform_fees ?? {}) as Record<string, number | boolean>;

    const distanceKm = Number(haversineKm(restaurant.latitude, restaurant.longitude, address.latitude, address.longitude).toFixed(2));
    const maxRadius = Number(feeRules.max_delivery_radius_km ?? 12);
    if (distanceKm > maxRadius) {
      return errorResponse(`Delivery address is ${distanceKm} km away (max serviceable ${maxRadius} km)`, 400);
    }

    // 3. Authoritative Menu Pricing Lookup
    const itemIds = payload.items.map((i) => i.menu_item_id);
    const [{ data: menuItems }, { data: variants }, { data: addons }] = await Promise.all([
      admin.from('menu_items').select('*').in('id', itemIds).eq('restaurant_id', restaurant.id),
      admin.from('menu_item_variants').select('*').in('menu_item_id', itemIds),
      admin.from('menu_addons').select('*').in('menu_item_id', itemIds),
    ]);

    const itemMap = new Map((menuItems ?? []).map((m: Record<string, unknown>) => [m.id, m]));
    const variantMap = new Map((variants ?? []).map((v: Record<string, unknown>) => [v.id, v]));
    const addonMap = new Map((addons ?? []).map((a: Record<string, unknown>) => [a.id, a]));

    let itemSubtotal = 0;
    const computedOrderItems: Array<Record<string, unknown>> = [];

    for (const reqItem of payload.items) {
      const dbItem = itemMap.get(reqItem.menu_item_id) as Record<string, unknown> | undefined;
      if (!dbItem || !dbItem.is_available || !dbItem.in_stock) {
        return errorResponse(`Dish is unavailable or out of stock`, 400);
      }
      const basePrice = Number(dbItem.discounted_price ?? dbItem.price);
      let variantDelta = 0;
      let variantName: string | null = null;
      if (reqItem.variant_id) {
        const dbVariant = variantMap.get(reqItem.variant_id) as Record<string, unknown> | undefined;
        if (!dbVariant || dbVariant.menu_item_id !== reqItem.menu_item_id) {
          return errorResponse('Invalid item variant', 400);
        }
        variantDelta = Number(dbVariant.price_delta ?? 0);
        variantName = String(dbVariant.name);
      }

      let addonsTotal = 0;
      const addonsSnapshot: Array<{ id: string; name: string; price: number }> = [];
      for (const addonId of reqItem.addon_ids) {
        const dbAddon = addonMap.get(addonId) as Record<string, unknown> | undefined;
        if (!dbAddon || dbAddon.menu_item_id !== reqItem.menu_item_id || !dbAddon.is_available) {
          return errorResponse('Invalid or unavailable add-on selected', 400);
        }
        const price = Number(dbAddon.price);
        addonsTotal += price;
        addonsSnapshot.push({ id: addonId, name: String(dbAddon.name), price });
      }

      const unitPrice = Number((basePrice + variantDelta).toFixed(2));
      const lineTotal = Number(((unitPrice + addonsTotal) * reqItem.quantity).toFixed(2));
      itemSubtotal += lineTotal;

      computedOrderItems.push({
        menu_item_id: reqItem.menu_item_id,
        item_name: dbItem.name,
        dietary_type: dbItem.dietary_type,
        variant_name: variantName,
        addons_snapshot: addonsSnapshot,
        unit_price: unitPrice,
        addons_total: addonsTotal,
        quantity: reqItem.quantity,
        line_total: lineTotal,
        special_instructions: reqItem.special_instructions ?? null,
      });
    }

    if (itemSubtotal < Number(restaurant.min_order_amount ?? 0)) {
      return errorResponse(`Minimum order amount is Rs.${restaurant.min_order_amount}`, 400);
    }

    // 4. Fees, Coupon, Taxes & Commission Calculations
    const baseFee = Number(feeRules.base_fee ?? 29);
    const baseDist = Number(feeRules.base_distance_km ?? 3);
    const perKm = Number(feeRules.per_km_fee ?? 9);
    const freeAbove = Number(feeRules.free_delivery_above ?? 499);
    const surgeMult = platformFees.surge_active ? Number(platformFees.surge_multiplier ?? 1) : 1;
    const rawDeliveryFee = itemSubtotal >= freeAbove
      ? 0
      : (baseFee + Math.max(0, distanceKm - baseDist) * perKm) * surgeMult;
    const deliveryFee = Number(rawDeliveryFee.toFixed(2));
    const packagingFee = Number(restaurant.packaging_fee ?? 0);
    const platformFee = Number(platformFees.customer_platform_fee ?? 7);

    let discountAmount = 0;
    let couponId: string | null = null;
    if (payload.coupon_code) {
      const { data: coupon } = await admin
        .from('coupons')
        .select('*')
        .ilike('code', payload.coupon_code.trim())
        .eq('is_active', true)
        .maybeSingle();

      if (!coupon) return errorResponse('Invalid or inactive coupon code', 400);
      if (new Date(coupon.valid_until) < new Date()) return errorResponse('Coupon has expired', 400);
      if (itemSubtotal < Number(coupon.min_order_amount)) {
        return errorResponse(`Coupon requires minimum order of Rs.${coupon.min_order_amount}`, 400);
      }
      if (coupon.restaurant_id && coupon.restaurant_id !== restaurant.id) {
        return errorResponse('Coupon not valid for this restaurant', 400);
      }
      couponId = coupon.id;
      discountAmount = coupon.discount_type === 'percentage'
        ? (itemSubtotal * Number(coupon.discount_value)) / 100
        : Number(coupon.discount_value);
      if (coupon.max_discount) discountAmount = Math.min(discountAmount, Number(coupon.max_discount));
      discountAmount = Number(Math.min(discountAmount, itemSubtotal).toFixed(2));
    }

    const gstPct = Number(platformFees.gst_rate_pct ?? 5);
    const taxableBase = Math.max(0, itemSubtotal - discountAmount + packagingFee);
    const taxAmount = Number(((taxableBase * gstPct) / 100).toFixed(2));
    const totalBeforeWallet = Number(
      (itemSubtotal - discountAmount + packagingFee + deliveryFee + platformFee + taxAmount + payload.tip_amount).toFixed(2)
    );

    const walletAvailable = Number(profile?.wallet_balance ?? 0);
    const walletUsed = payload.use_wallet ? Number(Math.min(walletAvailable, totalBeforeWallet).toFixed(2)) : 0;
    const totalAmount = Number((totalBeforeWallet - walletUsed).toFixed(2));

    const commissionRate = Number(restaurant.commission_rate ?? 18);
    const platformCommission = Number(((itemSubtotal * commissionRate) / 100).toFixed(2));
    const restaurantNetEarning = Number((itemSubtotal + packagingFee - platformCommission).toFixed(2));
    const partnerPayRules = (settings.partner_pay_rules ?? {}) as Record<string, number>;
    const partnerEarning = Number(
      (Number(partnerPayRules.base_pickup_pay ?? 22) + distanceKm * Number(partnerPayRules.per_km_pay ?? 8) + payload.tip_amount).toFixed(2)
    );

    const isCodOrZero = payload.payment_method === 'cod' || totalAmount === 0;
    const initialStatus = isCodOrZero ? 'placed' : 'pending_payment';

    // 5. Insert Order & Items
    const { data: order, error: orderErr } = await admin
      .from('orders')
      .insert({
        idempotency_key: payload.idempotency_key,
        customer_id: user.id,
        restaurant_id: restaurant.id,
        status: initialStatus,
        payment_method: payload.payment_method,
        is_paid: totalAmount === 0,
        is_scheduled: payload.is_scheduled,
        scheduled_for: payload.scheduled_for ?? null,
        delivery_address_snapshot: address,
        delivery_instructions: payload.delivery_instructions ?? address.delivery_instructions,
        contactless_delivery: payload.contactless_delivery,
        coupon_code: payload.coupon_code ?? null,
        item_subtotal: itemSubtotal,
        packaging_fee: packagingFee,
        delivery_fee: deliveryFee,
        platform_fee: platformFee,
        tax_amount: taxAmount,
        discount_amount: discountAmount,
        tip_amount: payload.tip_amount,
        wallet_used: walletUsed,
        total_amount: totalAmount,
        commission_rate_snapshot: commissionRate,
        platform_commission_amount: platformCommission,
        restaurant_net_earning: restaurantNetEarning,
        partner_earning_amount: partnerEarning,
        distance_km: distanceKm,
        estimated_prep_mins: restaurant.avg_prep_time_mins,
        estimated_delivery_at: new Date(Date.now() + (restaurant.avg_prep_time_mins + Math.ceil(distanceKm * 4)) * 60000).toISOString(),
        placed_at: isCodOrZero ? new Date().toISOString() : null,
      })
      .select()
      .single();

    if (orderErr || !order) {
      return errorResponse('Failed to create order', 500, orderErr);
    }

    await admin.from('order_items').insert(
      computedOrderItems.map((item) => ({ ...item, order_id: order.id }))
    );

    await admin.from('order_status_history').insert({
      order_id: order.id,
      from_status: null,
      to_status: initialStatus,
      changed_by: user.id,
      actor_role: 'customer',
      note: isCodOrZero ? 'Order placed' : 'Awaiting payment verification',
    });

    if (walletUsed > 0) {
      await admin.from('profiles').update({
        wallet_balance: Number((walletAvailable - walletUsed).toFixed(2)),
      }).eq('id', user.id);

      await admin.from('transactions').insert({
        order_id: order.id,
        user_id: user.id,
        tx_type: 'wallet_debit',
        direction: 'debit',
        amount: walletUsed,
        reference_id: order.order_number,
        description: `ZestWallet applied to ${order.order_number}`,
      });
    }

    if (isCodOrZero) {
      await admin.from('notifications').insert({
        user_id: restaurant.owner_id,
        title: `New Order ${order.order_number}`,
        body: `Rs.${totalAmount.toFixed(2)} · Tap to accept and start preparing`,
        category: 'order',
        action_url: '/orders',
      });
    }

    if (couponId && discountAmount > 0) {
      await admin.from('coupon_redemptions').insert({
        coupon_id: couponId,
        user_id: user.id,
        order_id: order.id,
        discount_applied: discountAmount,
      });
    }

    // 6. Initialize Payment Record (Razorpay integration hook when keys are configured in Phase 6)
    let razorpayOrderId: string | null = null;
    const rzpKeyId = Deno.env.get('RAZORPAY_KEY_ID');
    const rzpKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');

    if (!isCodOrZero && rzpKeyId && rzpKeySecret) {
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          'Authorization': 'Basic ' + btoa(`${rzpKeyId}:${rzpKeySecret}`),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(totalAmount * 100),
          currency: 'INR',
          receipt: order.order_number,
        }),
      });
      if (rzpRes.ok) {
        const rzpData = await rzpRes.json();
        razorpayOrderId = rzpData.id;
      }
    }

    const { data: payment } = await admin
      .from('payments')
      .insert({
        order_id: order.id,
        customer_id: user.id,
        gateway: isCodOrZero ? 'cod' : 'razorpay',
        gateway_order_id: razorpayOrderId,
        method: payload.payment_method,
        amount: totalAmount,
        status: totalAmount === 0 ? 'captured' : 'created',
      })
      .select()
      .single();

    return jsonResponse({
      order,
      payment,
      razorpay_key_id: rzpKeyId ?? null,
      integration_status: rzpKeyId ? 'live_gateway' : 'phase6_credentials_pending',
    });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
