import { z } from 'https://esm.sh/zod@3.24.2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';

const SettlementSchema = z.object({
  period_start: z.string().datetime(),
  period_end: z.string().datetime(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { user, roles, admin } = await requireAuthenticatedUser(req);
    if (!roles.includes('admin') && !roles.includes('super_admin')) {
      return errorResponse('Admin role required', 403);
    }

    const parsed = SettlementSchema.safeParse(await req.json());
    if (!parsed.success) return errorResponse('Invalid date range', 400);

    const { data: deliveredOrders } = await admin
      .from('orders')
      .select('restaurant_id, delivery_partner_id, item_subtotal, packaging_fee, platform_commission_amount, restaurant_net_earning, partner_earning_amount, tip_amount')
      .eq('status', 'delivered')
      .gte('delivered_at', parsed.data.period_start)
      .lte('delivered_at', parsed.data.period_end);

    const restAgg = new Map<string, { gross: number; commission: number; net: number }>();
    const partnerAgg = new Map<string, { total: number; tips: number }>();

    for (const o of deliveredOrders ?? []) {
      const r = restAgg.get(o.restaurant_id) ?? { gross: 0, commission: 0, net: 0 };
      r.gross += Number(o.item_subtotal) + Number(o.packaging_fee);
      r.commission += Number(o.platform_commission_amount);
      r.net += Number(o.restaurant_net_earning);
      restAgg.set(o.restaurant_id, r);

      if (o.delivery_partner_id) {
        const p = partnerAgg.get(o.delivery_partner_id) ?? { total: 0, tips: 0 };
        p.total += Number(o.partner_earning_amount);
        p.tips += Number(o.tip_amount);
        partnerAgg.set(o.delivery_partner_id, p);
      }
    }

    const restSettlements = Array.from(restAgg.entries()).map(([restaurant_id, v]) => ({
      restaurant_id,
      period_start: parsed.data.period_start,
      period_end: parsed.data.period_end,
      gross_order_amount: Number(v.gross.toFixed(2)),
      commission_deducted: Number(v.commission.toFixed(2)),
      net_payout: Number(v.net.toFixed(2)),
      settled_by: user.id,
      status: 'pending',
    }));

    const partnerPayouts = Array.from(partnerAgg.entries()).map(([partner_id, v]) => ({
      partner_id,
      period_start: parsed.data.period_start,
      period_end: parsed.data.period_end,
      base_earnings: Number((v.total - v.tips).toFixed(2)),
      tips_total: Number(v.tips.toFixed(2)),
      net_payout: Number(v.total.toFixed(2)),
      settled_by: user.id,
      status: 'pending',
    }));

    if (restSettlements.length > 0) await admin.from('restaurant_settlements').insert(restSettlements);
    if (partnerPayouts.length > 0) await admin.from('partner_payouts').insert(partnerPayouts);

    return jsonResponse({
      restaurants_settled: restSettlements.length,
      partners_settled: partnerPayouts.length,
    });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
