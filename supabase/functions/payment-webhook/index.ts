import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { getSupabaseAdmin } from '../_shared/supabaseAdmin.ts';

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

  const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
  if (!webhookSecret) {
    return errorResponse('Razorpay webhook secret not configured (Phase 6 hold)', 503);
  }

  const rawBody = await req.text();
  const signature = req.headers.get('x-razorpay-signature') ?? '';
  const expected = await hmacSha256Hex(webhookSecret, rawBody);
  if (expected !== signature) {
    return errorResponse('Invalid webhook signature', 401);
  }

  const event = JSON.parse(rawBody);
  const admin = getSupabaseAdmin();
  const paymentEntity = event?.payload?.payment?.entity;

  if (event.event === 'payment.captured' && paymentEntity?.order_id) {
    const { data: payment } = await admin
      .from('payments')
      .select('*, orders(*)')
      .eq('gateway_order_id', paymentEntity.order_id)
      .maybeSingle();

    if (payment && payment.status !== 'captured') {
      await admin.from('payments').update({
        status: 'captured',
        gateway_payment_id: paymentEntity.id,
        verified_at: new Date().toISOString(),
        raw_payload: event,
      }).eq('id', payment.id);

      await admin.from('orders').update({
        is_paid: true,
        status: 'placed',
        placed_at: new Date().toISOString(),
      }).eq('id', payment.order_id).eq('status', 'pending_payment');
    }
  } else if (event.event === 'payment.failed' && paymentEntity?.order_id) {
    await admin.from('payments').update({
      status: 'failed',
      failure_reason: paymentEntity.error_description ?? 'Gateway payment failed',
      raw_payload: event,
    }).eq('gateway_order_id', paymentEntity.order_id);
  }

  return jsonResponse({ received: true });
});
