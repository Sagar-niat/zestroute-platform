import { z } from 'https://esm.sh/zod@3.24.2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';

const VerifySchema = z.object({
  order_id: z.string().uuid(),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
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
    if (!parsed.success) return errorResponse('Invalid payment verification payload', 400);

    const secret = Deno.env.get('RAZORPAY_KEY_SECRET');
    if (!secret) {
      return errorResponse('Razorpay credentials are not configured (Phase 6 hold).', 503);
    }

    const expected = await hmacSha256Hex(secret, `${parsed.data.razorpay_order_id}|${parsed.data.razorpay_payment_id}`);
    if (expected !== parsed.data.razorpay_signature) {
      await admin.from('payments').update({
        status: 'failed',
        failure_reason: 'HMAC signature mismatch',
      }).eq('order_id', parsed.data.order_id);
      return errorResponse('Payment signature verification failed', 400);
    }

    const { data: order } = await admin
      .from('orders')
      .select('*')
      .eq('id', parsed.data.order_id)
      .eq('customer_id', user.id)
      .single();

    if (!order) return errorResponse('Order not found', 404);
    if (order.is_paid) return jsonResponse({ order, already_verified: true });

    await admin.from('payments').update({
      gateway_payment_id: parsed.data.razorpay_payment_id,
      gateway_signature: parsed.data.razorpay_signature,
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
      note: 'Payment verified via Razorpay HMAC',
    });

    await admin.from('transactions').insert({
      order_id: order.id,
      user_id: user.id,
      tx_type: 'order_payment',
      direction: 'credit',
      amount: order.total_amount,
      reference_id: parsed.data.razorpay_payment_id,
      description: `Customer payment captured for ${order.order_number}`,
    });

    return jsonResponse({ order: updatedOrder, verified: true });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
