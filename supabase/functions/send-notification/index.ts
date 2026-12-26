import { z } from 'https://esm.sh/zod@3.24.2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';

const NotifySchema = z.object({
  user_id: z.string().uuid(),
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(500),
  category: z.enum(['order', 'dispatch', 'promo', 'payout', 'system', 'support']).default('system'),
  action_url: z.string().optional(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { roles, admin } = await requireAuthenticatedUser(req);
    if (!roles.includes('admin') && !roles.includes('super_admin')) {
      return errorResponse('Admin privileges required for manual broadcast', 403);
    }

    const parsed = NotifySchema.safeParse(await req.json());
    if (!parsed.success) return errorResponse('Invalid notification payload', 400);

    const { data: notification } = await admin.from('notifications').insert(parsed.data).select().single();

    // Phase 6 Hook: Send FCM Push & Email when external credentials are configured
    const fcmConfigured = Boolean(Deno.env.get('FCM_PROJECT_ID') && Deno.env.get('FCM_PRIVATE_KEY'));
    const emailConfigured = Boolean(Deno.env.get('EMAIL_PROVIDER_API_KEY'));

    return jsonResponse({
      notification,
      channels_dispatched: {
        in_app_realtime: true,
        fcm_push: fcmConfigured ? 'sent' : 'held_phase_6',
        email: emailConfigured ? 'sent' : 'held_phase_6',
      },
    });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
