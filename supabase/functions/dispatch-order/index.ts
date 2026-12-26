import { z } from 'https://esm.sh/zod@3.24.2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { haversineKm, requireAuthenticatedUser } from '../_shared/auth.ts';

const DispatchSchema = z.object({
  order_id: z.string().uuid(),
  manual_partner_id: z.string().uuid().optional(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { user, roles, admin } = await requireAuthenticatedUser(req);
    const parsed = DispatchSchema.safeParse(await req.json());
    if (!parsed.success) return errorResponse('Invalid dispatch request', 400);

    const { data: order } = await admin
      .from('orders')
      .select('*, restaurants(id, owner_id, latitude, longitude, name)')
      .eq('id', parsed.data.order_id)
      .single();

    if (!order) return errorResponse('Order not found', 404);
    const isAdmin = roles.includes('admin') || roles.includes('super_admin');
    const isOwner = order.restaurants?.owner_id === user.id;
    if (!isAdmin && !isOwner) return errorResponse('Not authorized to dispatch this order', 403);

    const { data: configRow } = await admin
      .from('platform_settings')
      .select('value')
      .eq('key', 'dispatch_config')
      .maybeSingle();
    const cfg = (configRow?.value ?? {}) as Record<string, number>;
    const timeoutSecs = Number(cfg.offer_timeout_seconds ?? 45);
    const maxRadiusKm = Number(cfg.max_radius_km ?? 8);

    // Expire stale offers for this order
    await admin
      .from('delivery_assignments')
      .update({ status: 'timed_out' })
      .eq('order_id', order.id)
      .eq('status', 'offered')
      .lt('expires_at', new Date().toISOString());

    const { data: priorAttempts } = await admin
      .from('delivery_assignments')
      .select('partner_id, status')
      .eq('order_id', order.id);

    const excludedIds = new Set(
      (priorAttempts ?? [])
        .filter((a: { status: string }) => ['rejected', 'timed_out', 'offered'].includes(a.status))
        .map((a: { partner_id: string }) => a.partner_id)
    );

    let chosenPartnerId = parsed.data.manual_partner_id ?? null;
    let distanceToRest = 0;

    if (!chosenPartnerId) {
      const { data: candidates } = await admin
        .from('delivery_partners')
        .select('id, user_id, active_orders_count, max_concurrent_orders, rating_avg, acceptance_rate')
        .eq('is_online', true)
        .eq('verification_status', 'approved')
        .eq('is_suspended', false);

      const scored: Array<{ id: string; user_id: string; dist: number; score: number }> = [];
      for (const p of candidates ?? []) {
        if (excludedIds.has(p.id)) continue;
        if (p.active_orders_count >= p.max_concurrent_orders) continue;

        const { data: loc } = await admin
          .from('delivery_locations')
          .select('latitude, longitude, recorded_at')
          .eq('partner_id', p.id)
          .order('recorded_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!loc) continue;
        const dist = haversineKm(loc.latitude, loc.longitude, order.restaurants.latitude, order.restaurants.longitude);
        if (dist > maxRadiusKm) continue;

        const score = dist * 2 + p.active_orders_count * 3 - Number(p.rating_avg) * 0.5;
        scored.push({ id: p.id, user_id: p.user_id, dist: Number(dist.toFixed(2)), score });
      }

      scored.sort((a, b) => a.score - b.score);
      if (scored.length === 0) {
        return jsonResponse({ dispatched: false, unassigned_alert: true, reason: 'No eligible online partners in radius' });
      }
      chosenPartnerId = scored[0].id;
      distanceToRest = scored[0].dist;
    }

    const expiresAt = new Date(Date.now() + timeoutSecs * 1000).toISOString();
    const { data: assignment, error: assignErr } = await admin
      .from('delivery_assignments')
      .insert({
        order_id: order.id,
        partner_id: chosenPartnerId,
        status: 'offered',
        distance_to_restaurant_km: distanceToRest,
        estimated_earning: order.partner_earning_amount,
        assigned_by: parsed.data.manual_partner_id ? 'admin_manual' : 'auto_dispatch',
        assigned_admin_id: parsed.data.manual_partner_id ? user.id : null,
        expires_at: expiresAt,
      })
      .select()
      .single();

    if (assignErr) return errorResponse('Failed to create dispatch assignment', 500, assignErr);

    const { data: partnerRow } = await admin.from('delivery_partners').select('user_id').eq('id', chosenPartnerId).single();
    if (partnerRow) {
      await admin.from('notifications').insert({
        user_id: partnerRow.user_id,
        title: 'New Delivery Request',
        body: `Pickup from ${order.restaurants.name} · Est. earning Rs.${order.partner_earning_amount}`,
        category: 'dispatch',
        metadata: { order_id: order.id, assignment_id: assignment.id },
      });
    }

    return jsonResponse({ dispatched: true, assignment });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
