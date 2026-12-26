import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { requireAuthenticatedUser } from '../_shared/auth.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { user, admin } = await requireAuthenticatedUser(req);

    // Prevent deletion while active orders exist
    const { data: activeOrders } = await admin
      .from('orders')
      .select('id')
      .eq('customer_id', user.id)
      .in('status', ['placed', 'accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'out_for_delivery'])
      .limit(1);

    if (activeOrders && activeOrders.length > 0) {
      return errorResponse('Cannot delete account while you have active orders in progress', 409);
    }

    await admin.from('profiles').update({
      full_name: 'Deleted User',
      phone: null,
      email: null,
      avatar_url: null,
      fcm_token: null,
      status: 'deleted',
    }).eq('id', user.id);

    await admin.from('customer_addresses').delete().eq('user_id', user.id);
    await admin.auth.admin.deleteUser(user.id);

    return jsonResponse({ deleted: true });
  } catch (err) {
    const status = (err as { status?: number })?.status ?? 500;
    const message = (err as { message?: string })?.message ?? 'Internal server error';
    return errorResponse(message, status);
  }
});
