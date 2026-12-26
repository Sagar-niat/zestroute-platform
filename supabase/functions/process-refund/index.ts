import { z } from 'https://esm.sh/zod@3.24.2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';

const RefundSchema = z.object({
  order_id: z.string().uuid(),
  amount: z.number().positive(),
  reason: z.string().min(3).max(300),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { user, roles, admin } = await requireAuthenticatedUser(req);
    if (!roles.includes('admin') && !roles.includes('super_admin')) {
      return errorResponse('Admin authorization required to process refunds', 403);
    }

    const parsed = RefundSchema.safeParse(await req.json());
    if (!parsed.success) return errorResponse('Invalid refund request', 400);

    const { data: payment } = await admin
      .from('payments')
      .select('*')
      .eq('order_id', parsed.data.order_id)
      .eq('status', 'captured')
      .single();

    if (!payment) return errorResponse('No captured payment found for order', 404);
    if (parsed.data.amount > Number(payment.amount)) {
      return errorResponse('Refund amount exceeds captured payment', 400);
    }

    const { data: refund } = await admin.from('refunds').insert({
      payment_id: payment.id,
      order_id: parsed.data.order_id,
      requested_by: payment.customer_id,
      approved_by: user.id,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      status: 'processed',
      processed_at: new Date().toISOString(),
    }).select().single();

    await admin.from('orders').update({ status: 'refunded' }).eq('id', parsed.data.order_id);
    await admin.from('payments').update({
      status: parsed.data.amount < Number(payment.amount) ? 'partially_refunded' : 'refunded',
    }).eq('id', payment.id);

    const { data: custProf } = await admin.from('profiles').select('wallet_balance').eq('id', payment.customer_id).maybeSingle();
    if (custProf) {
      await admin.from('profiles').update({
        wallet_balance: Number((Number(custProf.wallet_balance ?? 0) + parsed.data.amount).toFixed(2)),
      }).eq('id', payment.customer_id);
    }

    await admin.from('transactions').insert({
      order_id: parsed.data.order_id,
      user_id: payment.customer_id,
      tx_type: 'refund_debit',
      direction: 'debit',
      amount: parsed.data.amount,
      description: `Refund processed: ${parsed.data.reason}`,
    });

    await admin.from('notifications').insert({
      user_id: payment.customer_id,
      title: `Refund Processed · Rs.${parsed.data.amount.toFixed(2)}`,
      body: `Refund credited to your ZestWallet (${parsed.data.reason})`,
      category: 'payout',
      action_url: '/wallet',
    });

    await admin.from('audit_logs').insert({
      actor_id: user.id,
      actor_role: roles.includes('super_admin') ? 'super_admin' : 'admin',
      action: 'refund_processed',
      entity_type: 'order',
      entity_id: parsed.data.order_id,
      after_state: refund,
    });

    return jsonResponse({ refund });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
