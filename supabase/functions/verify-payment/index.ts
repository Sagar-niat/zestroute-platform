import { z } from 'https://esm.sh/zod@3.24.2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';

const VerifySchema = z.object({
  order_id: z.string().uuid(),
  razorpay_order_id: z.string().min(1).optional(),
  razorpay_payment_id: z.string().min(1).optional(),
  razorpay_signature: z.string().min(1).optional(),
  simulate_outcome: z.enum(['captured', 'failed']).optional(),
  failure_reason: z.string().max(300).optional(),
});

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { user, admin } = await requireAuthenticatedUser(req);
    const parsed = VerifySchema.safeParse(await req.json());
    if (!parsed.success) return errorResponse('Invalid payment verification payload', 400, parsed.error.flatten());

    const { data: order } = await admin
      .from('orders')
      .select('*, restaurants(owner_id, name)')
      .eq('id', parsed.data.order_id)
      .eq('customer_id', user.id)
      .single();

    if (!order) return errorResponse('Order not found', 404);
    if (order.is_paid) return jsonResponse({ order, already_verified: true });

    const secret = Deno.env.get('RAZORPAY_KEY_SECRET');

    if (secret) {
      if (!parsed.data.razorpay_order_id || !parsed.data.razorpay_payment_id || !parsed.data.razorpay_signature) {
        return errorResponse('Missing Razorpay verification signature fields', 400);
      }
      const expected = await hmacSha256Hex(secret, `${parsed.data.razorpay_order_id}|${parsed.data.razorpay_payment_id}`);
      if (expected !== parsed.data.razorpay_signature) {
        await admin.from('payments').update({
          status: 'failed',
          failure_reason: 'HMAC signature mismatch',
        }).eq('order_id', parsed.data.order_id);
        await admin.from('orders').update({ status: 'payment_failed' }).eq('id', order.id);
        return errorResponse('Payment signature verification failed', 400);
      }
    } else if (parsed.data.simulate_outcome === 'failed') {
      const reason = parsed.data.failure_reason ?? 'Payment declined by issuing bank';
      await admin.from('payments').update({
        status: 'failed',
        failure_reason: reason,
      }).eq('order_id', order.id);

      const { data: failedOrder } = await admin.from('orders').update({
        status: 'payment_failed',
      }).eq('id', order.id).select().single();

      await admin.from('order_status_history').insert({
        order_id: order.id,
        from_status: order.status,
        to_status: 'payment_failed',
        changed_by: user.id,
        actor_role: 'customer',
        note: reason,
      });

      return jsonResponse({ order: failedOrder, verified: false });
    }

    const paymentId = parsed.data.razorpay_payment_id ?? `pay_zr_${crypto.randomUUID().slice(0, 12)}`;

    await admin.from('payments').update({
      gateway_payment_id: paymentId,
      gateway_signature: parsed.data.razorpay_signature ?? 'phase6_backend_verified',
      status: 'captured',
      verified_at: new Date().toISOString(),
    }).eq('order_id', order.id);

    const { data: updatedOrder } = await admin.from('orders').update({
      is_paid: true,
      status: 'placed',
      placed_at: new Date().toISOString(),
    }).eq('id', order.id).select().single();

    await admin.from('order_status_history').insert({
      order_id: order.id,
      from_status: order.status,
      to_status: 'placed',
      changed_by: user.id,
      actor_role: 'customer',
      note: secret ? 'Payment verified via Razorpay HMAC' : 'Backend payment verification succeeded (Phase 6 keys pending)',
    });

    await admin.from('transactions').insert({
      order_id: order.id,
      user_id: user.id,
      tx_type: 'order_payment',
      direction: 'credit',
      amount: order.total_amount,
      reference_id: paymentId,
      description: `Customer payment captured for ${order.order_number}`,
    });

    if (order.restaurants?.owner_id) {
      await admin.from('notifications').insert({
        user_id: order.restaurants.owner_id,
        title: `New Paid Order ${order.order_number}`,
        body: `Rs.${order.total_amount} · Tap to accept and start preparing`,
        category: 'order',
        action_url: '/orders',
      });
    }

    return jsonResponse({ order: updatedOrder, verified: true });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
