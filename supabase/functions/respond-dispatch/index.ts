import { z } from 'https://esm.sh/zod@3.24.2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';

const RespondSchema = z.object({
  assignment_id: z.string().uuid(),
  action: z.enum(['accept', 'reject']),
  rejection_reason: z.string().max(200).optional(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { user, admin } = await requireAuthenticatedUser(req);
    const parsed = RespondSchema.safeParse(await req.json());
    if (!parsed.success) return errorResponse('Invalid dispatch response', 400);

    const { data: partner } = await admin
      .from('delivery_partners')
      .select('*')
      .eq('user_id', user.id)
      .single();
    if (!partner) return errorResponse('Delivery partner profile not found', 404);

    const { data: assignment } = await admin
      .from('delivery_assignments')
      .select('*')
      .eq('id', parsed.data.assignment_id)
      .eq('partner_id', partner.id)
      .single();

    if (!assignment) return errorResponse('Assignment not found', 404);
    if (assignment.status !== 'offered') return errorResponse(`Assignment already ${assignment.status}`, 409);

    if (new Date(assignment.expires_at) < new Date() && parsed.data.action === 'accept') {
      await admin.from('delivery_assignments').update({ status: 'timed_out' }).eq('id', assignment.id);
      return errorResponse('Offer expired', 409);
    }

    if (parsed.data.action === 'accept') {
      await admin.from('delivery_assignments').update({
        status: 'accepted',
        responded_at: new Date().toISOString(),
      }).eq('id', assignment.id);

      await admin.from('orders').update({ delivery_partner_id: partner.id }).eq('id', assignment.order_id);
      await admin.from('delivery_partners').update({
        active_orders_count: partner.active_orders_count + 1,
      }).eq('id', partner.id);

      return jsonResponse({ accepted: true, order_id: assignment.order_id });
    }

    await admin.from('delivery_assignments').update({
      status: 'rejected',
      rejection_reason: parsed.data.rejection_reason ?? 'Partner declined',
      responded_at: new Date().toISOString(),
    }).eq('id', assignment.id);

    return jsonResponse({ accepted: false, rejected: true, trigger_redispatch: true });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
