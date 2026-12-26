import { z } from 'https://esm.sh/zod@3.24.2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';

const UpdateStatusSchema = z.object({
  order_id: z.string().uuid(),
  to_status: z.enum([
    'accepted', 'rejected', 'preparing', 'ready_for_pickup',
    'picked_up', 'out_for_delivery', 'delivered', 'delivery_failed', 'cancelled',
  ]),
  otp: z.string().optional(),
  reason: z.string().max(300).optional(),
  estimated_prep_mins: z.number().int().min(5).max(180).optional(),
});

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  placed: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'ready_for_pickup', 'cancelled'],
  preparing: ['ready_for_pickup', 'cancelled'],
  ready_for_pickup: ['picked_up', 'cancelled'],
  picked_up: ['out_for_delivery', 'delivered', 'delivery_failed'],
  out_for_delivery: ['delivered', 'delivery_failed'],
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { user, roles, admin } = await requireAuthenticatedUser(req);
    const parsed = UpdateStatusSchema.safeParse(await req.json());
    if (!parsed.success) return errorResponse('Invalid status transition request', 400);
    const { order_id, to_status, otp, reason, estimated_prep_mins } = parsed.data;

    const { data: order } = await admin
      .from('orders')
      .select('*, restaurants(owner_id, name)')
      .eq('id', order_id)
      .single();

    if (!order) return errorResponse('Order not found', 404);
    const allowed = ALLOWED_TRANSITIONS[order.status] ?? [];
    if (!allowed.includes(to_status)) {
      return errorResponse(`Invalid transition from ${order.status} to ${to_status}`, 409);
    }

    const isAdmin = roles.includes('admin') || roles.includes('super_admin');
    const isRestaurantOwner = order.restaurants?.owner_id === user.id;
    const isCustomer = order.customer_id === user.id;
    const { data: partner } = await admin.from('delivery_partners').select('*').eq('user_id', user.id).maybeSingle();
    const isAssignedPartner = partner && order.delivery_partner_id === partner.id;

    // Role & OTP verification
    if (['accepted', 'rejected', 'preparing', 'ready_for_pickup'].includes(to_status) && !isRestaurantOwner && !isAdmin) {
      return errorResponse('Only restaurant or admin can update preparation status', 403);
    }
    if (['picked_up', 'out_for_delivery', 'delivered', 'delivery_failed'].includes(to_status)) {
      if (!isAssignedPartner && !isAdmin) return errorResponse('Only assigned partner or admin can update delivery status', 403);
      if (to_status === 'picked_up' && !isAdmin && otp !== order.pickup_otp) {
        return errorResponse('Invalid pickup verification OTP', 400);
      }
      if (to_status === 'delivered' && !isAdmin && otp !== order.delivery_otp) {
        return errorResponse('Invalid customer delivery OTP', 400);
      }
    }
    if (to_status === 'cancelled' && !isCustomer && !isRestaurantOwner && !isAdmin) {
      return errorResponse('Not authorized to cancel this order', 403);
    }

    const patch: Record<string, unknown> = { status: to_status };
    const nowIso = new Date().toISOString();
    if (to_status === 'accepted') {
      patch.accepted_at = nowIso;
      if (estimated_prep_mins) patch.estimated_prep_mins = estimated_prep_mins;
    }
    if (to_status === 'rejected') patch.rejection_reason = reason ?? 'Restaurant unable to fulfill';
    if (to_status === 'ready_for_pickup') patch.ready_at = nowIso;
    if (to_status === 'picked_up') patch.picked_up_at = nowIso;
    if (to_status === 'delivered') {
      patch.delivered_at = nowIso;
      patch.is_paid = true;
    }
    if (to_status === 'cancelled') {
      patch.cancellation_reason = reason ?? 'Cancelled';
      patch.cancelled_by = user.id;
    }

    const { data: updated } = await admin.from('orders').update(patch).eq('id', order.id).select().single();

    await admin.from('order_status_history').insert({
      order_id: order.id,
      from_status: order.status,
      to_status,
      changed_by: user.id,
      actor_role: isAdmin ? 'admin' : isRestaurantOwner ? 'restaurant_owner' : isAssignedPartner ? 'delivery_partner' : 'customer',
      note: reason ?? `Order moved to ${to_status}`,
    });

    // Financial ledger entries on successful delivery
    if (to_status === 'delivered') {
      await admin.from('transactions').insert([
        {
          order_id: order.id,
          restaurant_id: order.restaurant_id,
          tx_type: 'platform_commission',
          direction: 'credit',
          amount: order.platform_commission_amount,
          description: `Platform commission for ${order.order_number}`,
        },
        {
          order_id: order.id,
          restaurant_id: order.restaurant_id,
          tx_type: 'restaurant_earning',
          direction: 'credit',
          amount: order.restaurant_net_earning,
          description: `Net restaurant earning for ${order.order_number}`,
        },
        ...(order.delivery_partner_id ? [{
          order_id: order.id,
          partner_id: order.delivery_partner_id,
          tx_type: 'delivery_earning',
          direction: 'credit',
          amount: order.partner_earning_amount,
          description: `Delivery fee + tip for ${order.order_number}`,
        }] : []),
      ]);

      if (partner) {
        await admin.from('delivery_partners').update({
          active_orders_count: Math.max(0, partner.active_orders_count - 1),
          total_deliveries: partner.total_deliveries + 1,
        }).eq('id', partner.id);

        await admin.from('delivery_assignments').update({
          status: 'completed',
          completed_at: nowIso,
        }).eq('order_id', order.id).eq('partner_id', partner.id).eq('status', 'accepted');
      }

      const { data: custProf } = await admin.from('profiles').select('reward_points').eq('id', order.customer_id).maybeSingle();
      if (custProf) {
        const earnedPts = Math.max(5, Math.floor(Number(order.total_amount) / 20));
        await admin.from('profiles').update({
          reward_points: Number(custProf.reward_points ?? 0) + earnedPts,
        }).eq('id', order.customer_id);
      }
    }

    await admin.from('notifications').insert({
      user_id: order.customer_id,
      title: `Order ${order.order_number} · ${to_status.replace(/_/g, ' ').toUpperCase()}`,
      body: reason ?? `Your order is now ${to_status.replace(/_/g, ' ')}`,
      category: 'order',
      action_url: `/orders/${order.id}`,
    });

    return jsonResponse({ order: updated });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
