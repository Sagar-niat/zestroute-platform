import type {
  AppRole,
  Coupon,
  CustomerAddress,
  DeliveryPartner,
  MenuCategory,
  MenuItem,
  Order,
  PlatformSettingsMap,
  Profile,
  PromotionalBanner,
  Restaurant,
  Review,
  SupportTicket,
  VerificationStatus,
} from '../types/database.ts';
import { getEnvConfig, getSupabaseClient } from '../supabase/client.ts';
import { createSeedState, localSyncStore, type LocalDatabaseState } from './localSyncStore.ts';

const SESSION_STORAGE_KEY = 'zestroute_active_session_v1';

export interface AuthSessionUser {
  profile: Profile;
  roles: AppRole[];
}

function getStoredSessionUserId(appScope: string): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(`${SESSION_STORAGE_KEY}_${appScope}`);
}

function setStoredSessionUserId(appScope: string, userId: string | null) {
  if (typeof window === 'undefined') return;
  if (userId) {
    window.localStorage.setItem(`${SESSION_STORAGE_KEY}_${appScope}`, userId);
  } else {
    window.localStorage.removeItem(`${SESSION_STORAGE_KEY}_${appScope}`);
  }
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function createEmptyRemoteState(): LocalDatabaseState {
  const defaults = createSeedState();
  return {
    profiles: [],
    user_roles: [],
    addresses: [],
    restaurants: [],
    branches: [],
    restaurant_documents: [],
    restaurant_staff: [],
    menu_categories: [],
    menu_items: [],
    menu_variants: [],
    menu_addons: [],
    orders: [],
    delivery_partners: [],
    partner_documents: [],
    delivery_assignments: [],
    delivery_locations: [],
    payments: [],
    refunds: [],
    transactions: [],
    restaurant_settlements: [],
    partner_payouts: [],
    coupons: [],
    reviews: [],
    favorites: [],
    notifications: [],
    support_tickets: [],
    subscriptions: [],
    banners: [],
    settings: defaults.settings,
    audit_logs: [],
    passwords: {},
  };
}

export class PlatformService {
  private appScope: string;
  private remoteCache: LocalDatabaseState = createEmptyRemoteState();
  private remoteListeners = new Set<() => void>();
  private syncInFlight: Promise<void> | null = null;
  private hasSyncedOnce = false;

  constructor(appScope: 'customer' | 'restaurant' | 'delivery' | 'admin') {
    this.appScope = appScope;
  }

  get isLocalMode(): boolean {
    return getEnvConfig().useLocalBackend || !getSupabaseClient();
  }

  private emitRemoteUpdate() {
    this.remoteListeners.forEach((fn) => fn());
  }

  private async invokeEdge<T = Record<string, unknown>>(fnName: string, body?: unknown): Promise<T> {
    const sb = getSupabaseClient();
    if (!sb) throw new Error('Supabase client is not initialized');
    const { data, error } = await sb.functions.invoke(fnName, body ? { body } : undefined);
    if (error) {
      let detailed = error.message;
      const ctx = (error as unknown as { context?: Response })?.context;
      if (ctx && typeof ctx.json === 'function') {
        try {
          const parsed = (await ctx.json()) as { error?: string; message?: string };
          if (parsed?.error) detailed = parsed.error;
          else if (parsed?.message) detailed = parsed.message;
        } catch {
          // ignore body parse failure
        }
      }
      throw new Error(detailed);
    }
    return data as T;
  }

  async syncRemote(): Promise<void> {
    const sb = getSupabaseClient();
    if (this.isLocalMode || !sb) return;
    if (this.syncInFlight) return this.syncInFlight;

    this.syncInFlight = (async () => {
      try {
        const [
          restaurantsRes,
          categoriesRes,
          itemsRes,
          variantsRes,
          addonsRes,
          bannersRes,
          couponsRes,
          reviewsRes,
          settingsRes,
          profilesRes,
          rolesRes,
          addressesRes,
          ordersRes,
          partnersRes,
          assignmentsRes,
          locationsRes,
          paymentsRes,
          refundsRes,
          txRes,
          settlementsRes,
          payoutsRes,
          favoritesRes,
          notificationsRes,
          ticketsRes,
          subsRes,
          auditRes,
          staffRes,
        ] = await Promise.all([
          sb.from('restaurants').select('*'),
          sb.from('menu_categories').select('*').order('sort_order'),
          sb.from('menu_items').select('*'),
          sb.from('menu_item_variants').select('*'),
          sb.from('menu_addons').select('*'),
          sb.from('promotional_banners').select('*').order('sort_order'),
          sb.from('coupons').select('*'),
          sb.from('reviews').select('*').order('created_at', { ascending: false }),
          sb.from('platform_settings').select('key, value'),
          sb.from('profiles').select('*'),
          sb.from('user_roles').select('*'),
          sb.from('customer_addresses').select('*'),
          sb.from('orders').select('*, items:order_items(*), history:order_status_history(*)').order('created_at', { ascending: false }),
          sb.from('delivery_partners').select('*'),
          sb.from('delivery_assignments').select('*').order('created_at', { ascending: false }),
          sb.from('delivery_locations').select('*').order('recorded_at', { ascending: false }).limit(100),
          sb.from('payments').select('*').order('created_at', { ascending: false }),
          sb.from('refunds').select('*').order('created_at', { ascending: false }),
          sb.from('transactions').select('*').order('created_at', { ascending: false }),
          sb.from('restaurant_settlements').select('*').order('created_at', { ascending: false }),
          sb.from('partner_payouts').select('*').order('created_at', { ascending: false }),
          sb.from('favorites').select('*'),
          sb.from('notifications').select('*').order('created_at', { ascending: false }),
          sb.from('support_tickets').select('*').order('created_at', { ascending: false }),
          sb.from('subscriptions').select('*').order('created_at', { ascending: false }),
          sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100),
          sb.from('restaurant_staff').select('*'),
        ]);

        const next = createEmptyRemoteState();
        next.restaurants = ((restaurantsRes.data ?? []) as Restaurant[]).map((r) => ({
          ...r,
          commission_rate: num(r.commission_rate, 18),
          min_order_amount: num(r.min_order_amount, 99),
          avg_prep_time_mins: num(r.avg_prep_time_mins, 25),
          packaging_fee: num(r.packaging_fee, 15),
          rating_avg: num(r.rating_avg, 0),
          rating_count: num(r.rating_count, 0),
        }));
        next.menu_categories = (categoriesRes.data ?? []) as MenuCategory[];
        next.menu_items = ((itemsRes.data ?? []) as MenuItem[]).map((m) => ({
          ...m,
          price: num(m.price),
          discounted_price: m.discounted_price != null ? num(m.discounted_price) : null,
          prep_time_mins: num(m.prep_time_mins, 15),
        }));
        next.menu_variants = (variantsRes.data ?? []).map((v: Record<string, unknown>) => ({
          ...v,
          price_delta: num(v.price_delta),
        })) as LocalDatabaseState['menu_variants'];
        next.menu_addons = (addonsRes.data ?? []).map((a: Record<string, unknown>) => ({
          ...a,
          price: num(a.price),
        })) as LocalDatabaseState['menu_addons'];
        next.banners = (bannersRes.data ?? []) as PromotionalBanner[];
        next.coupons = ((couponsRes.data ?? []) as Coupon[]).map((c) => ({
          ...c,
          discount_value: num(c.discount_value),
          max_discount: c.max_discount != null ? num(c.max_discount) : null,
          min_order_amount: num(c.min_order_amount),
        }));
        next.reviews = (reviewsRes.data ?? []) as Review[];
        next.profiles = ((profilesRes.data ?? []) as Profile[]).map((p) => ({
          ...p,
          wallet_balance: num(p.wallet_balance),
          reward_points: num(p.reward_points),
        }));
        next.user_roles = rolesRes.data ?? [];
        next.addresses = (addressesRes.data ?? []) as CustomerAddress[];
        const restMap = new Map(next.restaurants.map((r) => [r.id, r.name]));
        next.orders = ((ordersRes.data ?? []) as Order[]).map((o) => ({
          ...o,
          restaurant_name: o.restaurant_name ?? restMap.get(o.restaurant_id),
          item_subtotal: num(o.item_subtotal),
          packaging_fee: num(o.packaging_fee),
          delivery_fee: num(o.delivery_fee),
          platform_fee: num(o.platform_fee),
          tax_amount: num(o.tax_amount),
          discount_amount: num(o.discount_amount),
          tip_amount: num(o.tip_amount),
          wallet_used: num(o.wallet_used),
          total_amount: num(o.total_amount),
          commission_rate_snapshot: num(o.commission_rate_snapshot),
          platform_commission_amount: num(o.platform_commission_amount),
          restaurant_net_earning: num(o.restaurant_net_earning),
          partner_earning_amount: num(o.partner_earning_amount),
          distance_km: num(o.distance_km),
          items: (o.items ?? []).map((it) => ({
            ...it,
            unit_price: num(it.unit_price),
            addons_total: num(it.addons_total),
            line_total: num(it.line_total),
          })),
        }));
        next.delivery_partners = ((partnersRes.data ?? []) as DeliveryPartner[]).map((p) => ({
          ...p,
          rating_avg: num(p.rating_avg, 5),
          acceptance_rate: num(p.acceptance_rate, 100),
        }));
        next.delivery_assignments = (assignmentsRes.data ?? []).map((a: Record<string, unknown>) => ({
          ...a,
          distance_to_restaurant_km: num(a.distance_to_restaurant_km),
          estimated_earning: num(a.estimated_earning),
        })) as LocalDatabaseState['delivery_assignments'];
        next.delivery_locations = locationsRes.data ?? [];
        next.payments = (paymentsRes.data ?? []).map((p: Record<string, unknown>) => ({
          ...p,
          amount: num(p.amount),
        })) as LocalDatabaseState['payments'];
        next.refunds = (refundsRes.data ?? []).map((r: Record<string, unknown>) => ({
          ...r,
          amount: num(r.amount),
        })) as LocalDatabaseState['refunds'];
        next.transactions = (txRes.data ?? []).map((t: Record<string, unknown>) => ({
          ...t,
          amount: num(t.amount),
        })) as LocalDatabaseState['transactions'];
        next.restaurant_settlements = (settlementsRes.data ?? []).map((s: Record<string, unknown>) => ({
          ...s,
          gross_order_amount: num(s.gross_order_amount),
          commission_deducted: num(s.commission_deducted),
          net_payout: num(s.net_payout),
        })) as LocalDatabaseState['restaurant_settlements'];
        next.partner_payouts = (payoutsRes.data ?? []).map((p: Record<string, unknown>) => ({
          ...p,
          base_earnings: num(p.base_earnings),
          tips_total: num(p.tips_total),
          net_payout: num(p.net_payout),
        })) as LocalDatabaseState['partner_payouts'];
        next.favorites = favoritesRes.data ?? [];
        next.notifications = notificationsRes.data ?? [];
        next.support_tickets = (ticketsRes.data ?? []) as SupportTicket[];
        next.subscriptions = subsRes.data ?? [];
        next.audit_logs = auditRes.data ?? [];
        next.restaurant_staff = staffRes.data ?? [];

        if (settingsRes.data && settingsRes.data.length > 0) {
          const settingsMap = Object.fromEntries(
            settingsRes.data.map((row: { key: string; value: unknown }) => [row.key, row.value])
          );
          next.settings = {
            ...next.settings,
            ...(settingsMap as Partial<PlatformSettingsMap>),
          };
        }

        this.remoteCache = next;
        this.hasSyncedOnce = true;
        this.emitRemoteUpdate();
      } finally {
        this.syncInFlight = null;
      }
    })();

    return this.syncInFlight;
  }

  subscribe(callback: () => void): () => void {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      this.remoteListeners.add(callback);
      if (!this.hasSyncedOnce) {
        void this.syncRemote();
      }
      const onChange = () => {
        void this.syncRemote();
      };
      const channel = sb
        .channel(`zestroute-${this.appScope}-${Math.random().toString(36).slice(2, 7)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_status_history' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_assignments' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_locations' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_partners' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurants' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_items' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'coupons' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'promotional_banners' }, onChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_settings' }, onChange)
        .subscribe();
      return () => {
        this.remoteListeners.delete(callback);
        void sb.removeChannel(channel);
      };
    }
    return localSyncStore.subscribe(callback);
  }

  async getSessionUser(): Promise<AuthSessionUser | null> {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return null;
      const [{ data: profile }, { data: roles }] = await Promise.all([
        sb.from('profiles').select('*').eq('id', user.id).single(),
        sb.from('user_roles').select('role').eq('user_id', user.id).eq('is_active', true),
      ]);
      if (!profile) return null;
      await this.syncRemote();
      return {
        profile: {
          ...(profile as Profile),
          wallet_balance: num(profile.wallet_balance),
          reward_points: num(profile.reward_points),
        },
        roles: (roles ?? []).map((r: { role: AppRole }) => r.role),
      };
    }

    const userId = getStoredSessionUserId(this.appScope);
    if (!userId) return null;
    const db = localSyncStore.read();
    const profile = db.profiles.find((p) => p.id === userId && p.status !== 'deleted');
    if (!profile) return null;
    const roles = db.user_roles.filter((r) => r.user_id === userId && r.is_active).map((r) => r.role);
    return { profile, roles };
  }

  async signIn(email: string, password: string): Promise<AuthSessionUser> {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error || !data.user) throw new Error(error?.message ?? 'Invalid credentials');
      const session = await this.getSessionUser();
      if (!session) throw new Error('Profile not found');
      if (session.profile.status === 'suspended') {
        await sb.auth.signOut();
        throw new Error('Account is suspended. Contact platform support.');
      }
      return session;
    }

    const db = localSyncStore.read();
    const profile = db.profiles.find((p) => p.email?.toLowerCase() === email.trim().toLowerCase());
    if (!profile) throw new Error('No account found with that email');
    if (profile.status === 'suspended') throw new Error('Account is suspended. Contact platform support.');
    if (profile.status === 'deleted') throw new Error('Account has been deleted.');
    const expectedPass = db.passwords[profile.email ?? ''];
    if (expectedPass && expectedPass !== password) {
      throw new Error('Incorrect password');
    }
    setStoredSessionUserId(this.appScope, profile.id);
    const roles = db.user_roles.filter((r) => r.user_id === profile.id && r.is_active).map((r) => r.role);
    return { profile, roles };
  }

  async register(params: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    requested_portal?: 'customer' | 'restaurant_owner' | 'delivery_partner';
    referral_code?: string;
  }): Promise<AuthSessionUser> {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { data, error } = await sb.auth.signUp({
        email: params.email.trim(),
        password: params.password,
        options: { data: { full_name: params.full_name, phone: params.phone } },
      });
      if (error || !data.user) throw new Error(error?.message ?? 'Registration failed');
      if (!data.session) {
        throw new Error('Account created! Please check your email inbox to confirm your email before signing in.');
      }
      const session = await this.getSessionUser();
      if (!session) throw new Error('Profile initialization pending — please sign in.');
      return session;
    }

    const newId = crypto.randomUUID();
    const code = params.full_name.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() + Math.floor(10 + Math.random() * 89);
    const now = new Date().toISOString();

    const db = localSyncStore.update((draft) => {
      if (draft.profiles.some((p) => p.email?.toLowerCase() === params.email.toLowerCase())) {
        throw new Error('An account with this email already exists');
      }
      const referrer = params.referral_code
        ? draft.profiles.find((p) => p.referral_code === params.referral_code?.toUpperCase())
        : null;

      draft.profiles.push({
        id: newId,
        full_name: params.full_name,
        email: params.email.toLowerCase(),
        phone: params.phone,
        avatar_url: null,
        status: 'active',
        wallet_balance: referrer ? 50 : 0,
        reward_points: 100,
        referral_code: code,
        referred_by: referrer?.id ?? null,
        notification_preferences: { push: true, sms: true, email: true, marketing: false },
        created_at: now,
        updated_at: now,
      });
      draft.passwords[params.email.toLowerCase()] = params.password;
      draft.user_roles.push({ id: crypto.randomUUID(), user_id: newId, role: 'customer', is_active: true, created_at: now });
      if (params.requested_portal && params.requested_portal !== 'customer') {
        draft.user_roles.push({ id: crypto.randomUUID(), user_id: newId, role: params.requested_portal, is_active: true, created_at: now });
      }
    });

    setStoredSessionUserId(this.appScope, newId);
    const profile = db.profiles.find((p) => p.id === newId)!;
    const roles = db.user_roles.filter((r) => r.user_id === newId && r.is_active).map((r) => r.role);
    return { profile, roles };
  }

  async signOut() {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      await sb.auth.signOut();
      this.remoteCache = createEmptyRemoteState();
      this.hasSyncedOnce = false;
      this.emitRemoteUpdate();
      return;
    }
    setStoredSessionUserId(this.appScope, null);
  }

  getSnapshot(): LocalDatabaseState {
    if (!this.isLocalMode && getSupabaseClient()) {
      return this.remoteCache;
    }
    return localSyncStore.read();
  }

  async markNotificationRead(notificationId: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      await sb.from('notifications').update({ is_read: true }).eq('id', notificationId);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const n = draft.notifications.find((item) => item.id === notificationId);
      if (n) n.is_read = true;
    });
  }

  // --- Customer Operations ---
  async saveAddress(userId: string, input: Omit<CustomerAddress, 'id' | 'user_id'>) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      if (input.is_default) {
        await sb.from('customer_addresses').update({ is_default: false }).eq('user_id', userId);
      }
      const { data, error } = await sb.from('customer_addresses').insert({ ...input, user_id: userId }).select().single();
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return data as CustomerAddress;
    }
    const addr: CustomerAddress = { ...input, id: crypto.randomUUID(), user_id: userId };
    localSyncStore.update((draft) => {
      if (addr.is_default) {
        draft.addresses.filter((a) => a.user_id === userId).forEach((a) => (a.is_default = false));
      }
      draft.addresses.push(addr);
    });
    return addr;
  }

  async createOrder(params: Parameters<typeof localSyncStore.createOrder>[0]) {
    if (!this.isLocalMode && getSupabaseClient()) {
      const data = await this.invokeEdge<{ order: Order; idempotent_replay?: boolean }>('create-order', params);
      await this.syncRemote();
      return data;
    }
    return localSyncStore.createOrder(params);
  }

  async verifyPayment(params: { order_id: string; simulate_outcome: 'captured' | 'failed'; failure_reason?: string }) {
    if (!this.isLocalMode && getSupabaseClient()) {
      const data = await this.invokeEdge<{ order: Order }>('verify-payment', params);
      await this.syncRemote();
      return data.order;
    }
    return localSyncStore.verifyPayment(params);
  }

  async toggleFavorite(userId: string, restaurantId: string | null, menuItemId: string | null) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const existing = this.remoteCache.favorites.find(
        (f) => f.user_id === userId && f.restaurant_id === restaurantId && f.menu_item_id === menuItemId
      );
      if (existing) await sb.from('favorites').delete().eq('id', existing.id);
      else await sb.from('favorites').insert({ user_id: userId, restaurant_id: restaurantId, menu_item_id: menuItemId });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const idx = draft.favorites.findIndex(
        (f) => f.user_id === userId && f.restaurant_id === restaurantId && f.menu_item_id === menuItemId
      );
      if (idx >= 0) draft.favorites.splice(idx, 1);
      else draft.favorites.push({ id: crypto.randomUUID(), user_id: userId, restaurant_id: restaurantId, menu_item_id: menuItemId });
    });
  }

  async submitReview(review: Omit<Review, 'id' | 'created_at' | 'restaurant_reply'>) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('reviews').insert({
        order_id: review.order_id,
        customer_id: review.customer_id,
        customer_name: review.customer_name ?? 'Verified Customer',
        restaurant_id: review.restaurant_id,
        partner_id: review.partner_id,
        food_rating: review.food_rating,
        delivery_rating: review.delivery_rating,
        comment: review.comment,
        photo_urls: review.photo_urls,
      });
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      draft.reviews.unshift({
        ...review,
        id: crypto.randomUUID(),
        restaurant_reply: null,
        created_at: new Date().toISOString(),
      });
      const rest = draft.restaurants.find((r) => r.id === review.restaurant_id);
      if (rest) {
        const restReviews = draft.reviews.filter((rv) => rv.restaurant_id === rest.id);
        rest.rating_count = restReviews.length;
        rest.rating_avg = Number((restReviews.reduce((s, r) => s + r.food_rating, 0) / restReviews.length).toFixed(2));
      }
    });
  }

  async replyToReview(reviewId: string, reply: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('reviews').update({ restaurant_reply: reply }).eq('id', reviewId);
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const rv = draft.reviews.find((r) => r.id === reviewId);
      if (rv) rv.restaurant_reply = reply;
    });
  }

  async createTicket(ticket: Omit<SupportTicket, 'id' | 'ticket_number' | 'status' | 'resolution_notes' | 'created_at'>) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('support_tickets').insert(ticket);
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      draft.support_tickets.unshift({
        ...ticket,
        id: crypto.randomUUID(),
        ticket_number: 'SUP-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
        status: 'open',
        resolution_notes: null,
        created_at: new Date().toISOString(),
      });
    });
  }

  async subscribeZestPass(userId: string, plan: 'zestpass_monthly' | 'zestpass_quarterly' | 'zestpass_annual') {
    const prices = { zestpass_monthly: 99, zestpass_quarterly: 249, zestpass_annual: 799 };
    const days = { zestpass_monthly: 30, zestpass_quarterly: 90, zestpass_annual: 365 };
    const names = { zestpass_monthly: 'ZestPass Monthly', zestpass_quarterly: 'ZestPass Quarterly', zestpass_annual: 'ZestPass Annual' };
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('subscriptions').insert({
        user_id: userId,
        plan_code: plan,
        plan_name: names[plan],
        price_paid: prices[plan],
        status: 'active',
        starts_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + days[plan] * 86400000).toISOString(),
      });
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      draft.subscriptions.unshift({
        id: crypto.randomUUID(),
        user_id: userId,
        plan_code: plan,
        plan_name: names[plan],
        price_paid: prices[plan],
        status: 'active',
        starts_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + days[plan] * 86400000).toISOString(),
      });
    });
  }

  async updateOrderStatus(params: Parameters<typeof localSyncStore.updateOrderStatus>[0]) {
    if (!this.isLocalMode && getSupabaseClient()) {
      const data = await this.invokeEdge<{ order: Order }>('update-order-status', {
        order_id: params.order_id,
        to_status: params.to_status,
        otp: params.otp,
        reason: params.reason,
        estimated_prep_mins: params.estimated_prep_mins,
      });
      if (params.to_status === 'accepted') {
        try {
          await this.invokeEdge('dispatch-order', { order_id: params.order_id });
        } catch {
          // Keep accepted state even if no riders currently online
        }
      }
      await this.syncRemote();
      return data.order;
    }
    return localSyncStore.updateOrderStatus(params);
  }

  // --- Restaurant Operations ---
  async registerRestaurant(ownerId: string, payload: Omit<Restaurant, 'id' | 'owner_id' | 'slug' | 'commission_rate' | 'min_order_amount' | 'avg_prep_time_mins' | 'packaging_fee' | 'is_open' | 'is_temporarily_closed' | 'is_active' | 'verification_status' | 'rejection_reason' | 'rating_avg' | 'rating_count' | 'operating_hours' | 'created_at' | 'cover_image_url' | 'logo_url'>) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const slug = payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Math.random().toString(36).slice(2, 6);
      const { data, error } = await sb
        .from('restaurants')
        .insert({ ...payload, owner_id: ownerId, slug })
        .select()
        .single();
      if (error || !data) throw new Error(error?.message ?? 'Failed to register restaurant');
      await sb.from('restaurant_documents').insert({
        restaurant_id: data.id,
        document_type: 'fssai',
        document_number: payload.fssai_license_number,
        file_path: `kyc/${data.id}/fssai.pdf`,
      });
      await this.syncRemote();
      return data.id as string;
    }

    const restId = crypto.randomUUID();
    localSyncStore.update((draft) => {
      const slug = payload.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + restId.slice(0, 4);
      draft.restaurants.push({
        ...payload,
        id: restId,
        owner_id: ownerId,
        slug,
        cover_image_url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1000&q=80',
        logo_url: null,
        commission_rate: draft.settings.platform_fees.default_restaurant_commission_pct,
        min_order_amount: 99,
        avg_prep_time_mins: 25,
        packaging_fee: 15,
        is_open: false,
        is_temporarily_closed: false,
        is_active: true,
        verification_status: 'pending',
        rejection_reason: null,
        rating_avg: 0,
        rating_count: 0,
        operating_hours: { mon: '10:00-23:00', tue: '10:00-23:00', wed: '10:00-23:00', thu: '10:00-23:00', fri: '10:00-23:30', sat: '10:00-23:30', sun: '10:00-23:00' },
        created_at: new Date().toISOString(),
      });
      draft.restaurant_documents.push({
        id: crypto.randomUUID(),
        restaurant_id: restId,
        document_type: 'fssai',
        document_number: payload.fssai_license_number,
        file_path: `kyc/${restId}/fssai.pdf`,
        verification_status: 'pending',
        reviewer_notes: null,
        created_at: new Date().toISOString(),
      });
    });
    return restId;
  }

  async toggleRestaurantOpen(restaurantId: string, patch: Partial<Pick<Restaurant, 'is_open' | 'is_temporarily_closed' | 'avg_prep_time_mins'>>) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('restaurants').update(patch).eq('id', restaurantId);
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const r = draft.restaurants.find((item) => item.id === restaurantId);
      if (r) Object.assign(r, patch);
    });
  }

  async upsertMenuCategory(cat: Omit<MenuCategory, 'id'> & { id?: string }) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = cat.id
        ? await sb.from('menu_categories').update(cat).eq('id', cat.id)
        : await sb.from('menu_categories').insert(cat);
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      if (cat.id) {
        const existing = draft.menu_categories.find((c) => c.id === cat.id);
        if (existing) Object.assign(existing, cat);
      } else {
        draft.menu_categories.push({ ...cat, id: crypto.randomUUID() });
      }
    });
  }

  async upsertMenuItem(item: Omit<MenuItem, 'id'> & { id?: string }) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { variants: _v, addons: _a, ...dbFields } = item;
      const { error } = dbFields.id
        ? await sb.from('menu_items').update(dbFields).eq('id', dbFields.id)
        : await sb.from('menu_items').insert(dbFields);
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      if (item.id) {
        const existing = draft.menu_items.find((m) => m.id === item.id);
        if (existing) Object.assign(existing, item);
      } else {
        draft.menu_items.push({ ...item, id: crypto.randomUUID() });
      }
    });
  }

  async addMenuVariant(variant: { menu_item_id: string; name: string; price_delta: number }) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('menu_item_variants').insert({ ...variant, is_default: false, is_available: true });
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      draft.menu_variants.push({ id: crypto.randomUUID(), ...variant, is_default: false, is_available: true });
    });
  }

  async addMenuAddon(addon: { menu_item_id: string; name: string; price: number; dietary_type: 'veg' | 'non_veg' | 'egg' }) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('menu_addons').insert({ ...addon, max_quantity: 2, is_available: true });
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      draft.menu_addons.push({ id: crypto.randomUUID(), ...addon, max_quantity: 2, is_available: true });
    });
  }

  async deleteMenuItem(itemId: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('menu_items').delete().eq('id', itemId);
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      draft.menu_items = draft.menu_items.filter((m) => m.id !== itemId);
    });
  }

  // --- Delivery Partner Operations ---
  async registerPartner(userId: string, fullName: string, phone: string, payload: Pick<DeliveryPartner, 'vehicle_type' | 'vehicle_number' | 'driving_license_number' | 'bank_account_holder' | 'bank_account_number_last4' | 'bank_ifsc'>) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { data, error } = await sb
        .from('delivery_partners')
        .insert({ user_id: userId, full_name: fullName, phone, ...payload })
        .select()
        .single();
      if (error || !data) throw new Error(error?.message ?? 'Failed to register partner');
      await sb.from('delivery_partner_documents').insert({
        partner_id: data.id,
        document_type: 'driving_license',
        document_number: payload.driving_license_number,
        file_path: `kyc/${data.id}/dl.jpg`,
      });
      await this.syncRemote();
      return data.id as string;
    }

    const partnerId = crypto.randomUUID();
    localSyncStore.update((draft) => {
      draft.delivery_partners.push({
        id: partnerId,
        user_id: userId,
        full_name: fullName,
        phone,
        ...payload,
        verification_status: 'pending',
        rejection_reason: null,
        is_online: false,
        is_suspended: false,
        max_concurrent_orders: 2,
        active_orders_count: 0,
        rating_avg: 5,
        rating_count: 0,
        total_deliveries: 0,
        acceptance_rate: 100,
        created_at: new Date().toISOString(),
      });
      draft.partner_documents.push({
        id: crypto.randomUUID(),
        partner_id: partnerId,
        document_type: 'driving_license',
        document_number: payload.driving_license_number,
        file_path: `kyc/${partnerId}/dl.jpg`,
        verification_status: 'pending',
        reviewer_notes: null,
        expires_at: null,
        created_at: new Date().toISOString(),
      });
    });
    return partnerId;
  }

  async setPartnerOnline(partnerId: string, isOnline: boolean, coords?: { latitude: number; longitude: number }) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const partner = this.remoteCache.delivery_partners.find((p) => p.id === partnerId);
      if (isOnline && partner && partner.verification_status !== 'approved') {
        throw new Error('Your KYC approval is pending');
      }
      if (isOnline && partner?.is_suspended) {
        throw new Error('Account suspended');
      }
      const { error } = await sb
        .from('delivery_partners')
        .update({ is_online: isOnline, last_online_at: new Date().toISOString() })
        .eq('id', partnerId);
      if (error) throw new Error(error.message);
      if (coords) {
        await sb.from('delivery_locations').insert({
          partner_id: partnerId,
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
      }
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const p = draft.delivery_partners.find((dp) => dp.id === partnerId);
      if (!p) throw new Error('Partner profile not found');
      if (isOnline && p.verification_status !== 'approved') throw new Error('Your KYC approval is pending');
      if (isOnline && p.is_suspended) throw new Error('Account suspended');
      p.is_online = isOnline;
      if (coords) {
        draft.delivery_locations.push({
          id: crypto.randomUUID(),
          partner_id: partnerId,
          order_id: null,
          latitude: coords.latitude,
          longitude: coords.longitude,
          heading: 0,
          speed_kmh: 0,
          recorded_at: new Date().toISOString(),
        });
      }
    });
  }

  async pushPartnerLocation(partnerId: string, orderId: string | null, latitude: number, longitude: number) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      await sb.from('delivery_locations').insert({
        partner_id: partnerId,
        order_id: orderId,
        latitude,
        longitude,
        heading: 90,
        speed_kmh: 28,
      });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      draft.delivery_locations.push({
        id: crypto.randomUUID(),
        partner_id: partnerId,
        order_id: orderId,
        latitude,
        longitude,
        heading: 90,
        speed_kmh: 28,
        recorded_at: new Date().toISOString(),
      });
    });
  }

  async respondDispatch(assignmentId: string, partnerId: string, action: 'accept' | 'reject' | 'timeout', reason?: string) {
    if (!this.isLocalMode && getSupabaseClient() && action !== 'timeout') {
      const data = await this.invokeEdge<{ trigger_redispatch?: boolean; order_id?: string }>('respond-dispatch', {
        assignment_id: assignmentId,
        action,
        rejection_reason: reason,
      });
      if (data?.trigger_redispatch && data?.order_id) {
        try {
          await this.invokeEdge('dispatch-order', { order_id: data.order_id });
        } catch {
          // ignore if no more riders
        }
      }
      await this.syncRemote();
      return data;
    }
    localSyncStore.respondDispatch(assignmentId, partnerId, action, reason);
  }

  // --- Admin Operations ---
  async dispatchOrder(orderId: string, manualPartnerId?: string) {
    if (!this.isLocalMode && getSupabaseClient()) {
      const data = await this.invokeEdge<{ dispatched: boolean; unassigned_alert?: boolean }>('dispatch-order', {
        order_id: orderId,
        manual_partner_id: manualPartnerId,
      });
      await this.syncRemote();
      return data;
    }
    return localSyncStore.dispatchOrder(orderId, manualPartnerId);
  }

  async verifyRestaurant(restaurantId: string, status: VerificationStatus, adminId: string, notes?: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb
        .from('restaurants')
        .update({
          verification_status: status,
          rejection_reason: status === 'rejected' ? (notes ?? 'Documents incomplete') : null,
          is_open: status === 'approved',
        })
        .eq('id', restaurantId);
      if (error) throw new Error(error.message);
      await sb.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'super_admin',
        action: `restaurant_${status}`,
        entity_type: 'restaurant',
        entity_id: restaurantId,
        after_state: { verification_status: status, notes },
      });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const r = draft.restaurants.find((item) => item.id === restaurantId);
      if (!r) throw new Error('Restaurant not found');
      const before = { verification_status: r.verification_status };
      r.verification_status = status;
      r.rejection_reason = status === 'rejected' ? (notes ?? 'Documents incomplete') : null;
      if (status === 'approved') r.is_open = true;
      draft.audit_logs.unshift({
        id: crypto.randomUUID(),
        actor_id: adminId,
        actor_role: 'super_admin',
        action: `restaurant_${status}`,
        entity_type: 'restaurant',
        entity_id: restaurantId,
        before_state: before,
        after_state: { verification_status: status, notes },
        created_at: new Date().toISOString(),
      });
    });
  }

  async verifyPartner(partnerId: string, status: VerificationStatus, adminId: string, notes?: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb
        .from('delivery_partners')
        .update({
          verification_status: status,
          rejection_reason: status === 'rejected' ? (notes ?? 'Verification failed') : null,
        })
        .eq('id', partnerId);
      if (error) throw new Error(error.message);
      await sb.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'super_admin',
        action: `partner_${status}`,
        entity_type: 'delivery_partner',
        entity_id: partnerId,
        after_state: { verification_status: status, notes },
      });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const p = draft.delivery_partners.find((item) => item.id === partnerId);
      if (!p) throw new Error('Partner not found');
      const before = { verification_status: p.verification_status };
      p.verification_status = status;
      p.rejection_reason = status === 'rejected' ? (notes ?? 'Verification failed') : null;
      draft.audit_logs.unshift({
        id: crypto.randomUUID(),
        actor_id: adminId,
        actor_role: 'super_admin',
        action: `partner_${status}`,
        entity_type: 'delivery_partner',
        entity_id: partnerId,
        before_state: before,
        after_state: { verification_status: status, notes },
        created_at: new Date().toISOString(),
      });
    });
  }

  async updateRestaurantCommission(restaurantId: string, commissionRate: number, adminId: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('restaurants').update({ commission_rate: commissionRate }).eq('id', restaurantId);
      if (error) throw new Error(error.message);
      await sb.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'super_admin',
        action: 'restaurant_commission_updated',
        entity_type: 'restaurant',
        entity_id: restaurantId,
        after_state: { commission_rate: commissionRate },
      });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const r = draft.restaurants.find((item) => item.id === restaurantId);
      if (!r) throw new Error('Restaurant not found');
      const prev = r.commission_rate;
      r.commission_rate = commissionRate;
      draft.audit_logs.unshift({
        id: crypto.randomUUID(),
        actor_id: adminId,
        actor_role: 'super_admin',
        action: 'restaurant_commission_updated',
        entity_type: 'restaurant',
        entity_id: restaurantId,
        before_state: { commission_rate: prev },
        after_state: { commission_rate: commissionRate },
        created_at: new Date().toISOString(),
      });
    });
  }

  async toggleAccountSuspension(targetUserId: string, suspend: boolean, adminId: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      await sb.from('profiles').update({ status: suspend ? 'suspended' : 'active' }).eq('id', targetUserId);
      await sb.from('delivery_partners').update({ is_suspended: suspend, ...(suspend ? { is_online: false } : {}) }).eq('user_id', targetUserId);
      await sb.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'super_admin',
        action: suspend ? 'account_suspended' : 'account_reactivated',
        entity_type: 'profile',
        entity_id: targetUserId,
        after_state: { suspended: suspend },
      });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const prof = draft.profiles.find((p) => p.id === targetUserId);
      if (prof) prof.status = suspend ? 'suspended' : 'active';
      const partner = draft.delivery_partners.find((dp) => dp.user_id === targetUserId);
      if (partner) {
        partner.is_suspended = suspend;
        if (suspend) partner.is_online = false;
      }
      draft.audit_logs.unshift({
        id: crypto.randomUUID(),
        actor_id: adminId,
        actor_role: 'super_admin',
        action: suspend ? 'account_suspended' : 'account_reactivated',
        entity_type: 'profile',
        entity_id: targetUserId,
        before_state: null,
        after_state: { suspended: suspend },
        created_at: new Date().toISOString(),
      });
    });
  }

  async processRefund(params: { order_id: string; amount: number; reason: string; admin_id: string }) {
    if (!this.isLocalMode && getSupabaseClient()) {
      const data = await this.invokeEdge<{ refund: unknown }>('process-refund', {
        order_id: params.order_id,
        amount: params.amount,
        reason: params.reason,
      });
      await this.syncRemote();
      return data.refund;
    }
    return localSyncStore.processRefund(params);
  }

  async runSettlementBatch(adminId: string) {
    if (!this.isLocalMode && getSupabaseClient()) {
      await this.invokeEdge('compute-settlements', {
        period_start: new Date(Date.now() - 30 * 86400000).toISOString(),
        period_end: new Date().toISOString(),
      });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const delivered = draft.orders.filter((o) => o.status === 'delivered');
      const restMap = new Map<string, { gross: number; comm: number; net: number }>();
      const partnerMap = new Map<string, { total: number; tips: number }>();

      for (const o of delivered) {
        const r = restMap.get(o.restaurant_id) ?? { gross: 0, comm: 0, net: 0 };
        r.gross += o.item_subtotal + o.packaging_fee;
        r.comm += o.platform_commission_amount;
        r.net += o.restaurant_net_earning;
        restMap.set(o.restaurant_id, r);

        if (o.delivery_partner_id) {
          const p = partnerMap.get(o.delivery_partner_id) ?? { total: 0, tips: 0 };
          p.total += o.partner_earning_amount;
          p.tips += o.tip_amount;
          partnerMap.set(o.delivery_partner_id, p);
        }
      }

      const now = new Date().toISOString();
      restMap.forEach((v, restaurantId) => {
        draft.restaurant_settlements.unshift({
          id: crypto.randomUUID(),
          restaurant_id: restaurantId,
          period_start: now,
          period_end: now,
          gross_order_amount: Number(v.gross.toFixed(2)),
          commission_deducted: Number(v.comm.toFixed(2)),
          tax_deducted: 0,
          adjustments: 0,
          net_payout: Number(v.net.toFixed(2)),
          status: 'paid',
          payout_reference: 'UTR-' + Math.random().toString(36).slice(2, 10).toUpperCase(),
          settled_at: now,
          created_at: now,
        });
      });

      partnerMap.forEach((v, partnerId) => {
        draft.partner_payouts.unshift({
          id: crypto.randomUUID(),
          partner_id: partnerId,
          period_start: now,
          period_end: now,
          base_earnings: Number((v.total - v.tips).toFixed(2)),
          distance_earnings: 0,
          tips_total: Number(v.tips.toFixed(2)),
          incentives_total: 0,
          deductions: 0,
          net_payout: Number(v.total.toFixed(2)),
          status: 'paid',
          payout_reference: 'PAY-' + Math.random().toString(36).slice(2, 10).toUpperCase(),
          settled_at: now,
          created_at: now,
        });
      });

      draft.audit_logs.unshift({
        id: crypto.randomUUID(),
        actor_id: adminId,
        actor_role: 'super_admin',
        action: 'settlement_batch_run',
        entity_type: 'settlements',
        entity_id: 'batch',
        before_state: null,
        after_state: { restaurants: restMap.size, partners: partnerMap.size },
        created_at: now,
      });
    });
  }

  async createCoupon(coupon: Omit<Coupon, 'id' | 'used_count' | 'valid_from' | 'is_active'>, adminId: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('coupons').insert({ ...coupon, created_by: adminId });
      if (error) throw new Error(error.message);
      await sb.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'super_admin',
        action: 'coupon_created',
        entity_type: 'coupon',
        entity_id: coupon.code,
        after_state: coupon,
      });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      draft.coupons.unshift({
        ...coupon,
        id: crypto.randomUUID(),
        used_count: 0,
        valid_from: new Date().toISOString(),
        is_active: true,
      });
      draft.audit_logs.unshift({
        id: crypto.randomUUID(),
        actor_id: adminId,
        actor_role: 'super_admin',
        action: 'coupon_created',
        entity_type: 'coupon',
        entity_id: coupon.code,
        before_state: null,
        after_state: coupon,
        created_at: new Date().toISOString(),
      });
    });
  }

  async createBanner(banner: Omit<PromotionalBanner, 'id' | 'is_active' | 'sort_order'>, adminId: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('promotional_banners').insert(banner);
      if (error) throw new Error(error.message);
      await sb.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'super_admin',
        action: 'banner_created',
        entity_type: 'promotional_banner',
        entity_id: banner.title,
        after_state: banner,
      });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      draft.banners.unshift({
        ...banner,
        id: crypto.randomUUID(),
        sort_order: draft.banners.length + 1,
        is_active: true,
      });
      draft.audit_logs.unshift({
        id: crypto.randomUUID(),
        actor_id: adminId,
        actor_role: 'super_admin',
        action: 'banner_created',
        entity_type: 'promotional_banner',
        entity_id: banner.title,
        before_state: null,
        after_state: banner,
        created_at: new Date().toISOString(),
      });
    });
  }

  async updatePlatformSettings(nextSettings: PlatformSettingsMap, adminId: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const entries = Object.entries(nextSettings).map(([key, value]) => ({
        key,
        value,
        updated_by: adminId,
      }));
      const { error } = await sb.from('platform_settings').upsert(entries);
      if (error) throw new Error(error.message);
      await sb.from('audit_logs').insert({
        actor_id: adminId,
        actor_role: 'super_admin',
        action: 'platform_settings_updated',
        entity_type: 'platform_settings',
        entity_id: 'global',
        after_state: nextSettings,
      });
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const before = draft.settings;
      draft.settings = nextSettings;
      draft.audit_logs.unshift({
        id: crypto.randomUUID(),
        actor_id: adminId,
        actor_role: 'super_admin',
        action: 'platform_settings_updated',
        entity_type: 'platform_settings',
        entity_id: 'global',
        before_state: before,
        after_state: nextSettings,
        created_at: new Date().toISOString(),
      });
    });
  }

  async resolveTicket(ticketId: string, status: SupportTicket['status'], notes: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      const { error } = await sb.from('support_tickets').update({ status, resolution_notes: notes }).eq('id', ticketId);
      if (error) throw new Error(error.message);
      await this.syncRemote();
      return;
    }
    localSyncStore.update((draft) => {
      const t = draft.support_tickets.find((item) => item.id === ticketId);
      if (t) {
        t.status = status;
        t.resolution_notes = notes;
      }
    });
  }

  async deleteCustomerAccount(userId: string) {
    const sb = getSupabaseClient();
    if (!this.isLocalMode && sb) {
      await this.invokeEdge('delete-account');
      await sb.auth.signOut();
      return;
    }
    localSyncStore.update((draft) => {
      const hasActive = draft.orders.some(
        (o) =>
          o.customer_id === userId &&
          ['placed', 'accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'out_for_delivery'].includes(o.status)
      );
      if (hasActive) throw new Error('Cannot delete account with active orders');
      const p = draft.profiles.find((item) => item.id === userId);
      if (p) {
        p.full_name = 'Deleted User';
        p.email = null;
        p.phone = null;
        p.status = 'deleted';
      }
      draft.addresses = draft.addresses.filter((a) => a.user_id !== userId);
    });
    setStoredSessionUserId(this.appScope, null);
  }
}
