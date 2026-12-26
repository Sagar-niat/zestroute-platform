-- ============================================================================
-- 0007_rls_policies.sql
-- Comprehensive Row Level Security across all 36 tables.
-- Uses `TO authenticated` / `TO anon`, `(select auth.uid())`, and WITH CHECK.
-- ============================================================================

-- Enable RLS everywhere
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_item_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_partner_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotional_banners ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (select auth.uid()) OR private.is_admin());

CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (select auth.uid()) OR private.is_admin())
  WITH CHECK (id = (select auth.uid()) OR private.is_admin());

-- USER ROLES
CREATE POLICY "user_roles_select_own_or_admin" ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR private.is_admin());

CREATE POLICY "user_roles_admin_manage" ON public.user_roles
  FOR ALL TO authenticated
  USING (private.has_role('super_admin'))
  WITH CHECK (private.has_role('super_admin'));

-- CUSTOMER ADDRESSES
CREATE POLICY "addresses_own_all" ON public.customer_addresses
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()) OR private.is_admin())
  WITH CHECK (user_id = (select auth.uid()) OR private.is_admin());

-- RESTAURANTS
CREATE POLICY "restaurants_public_read_approved" ON public.restaurants
  FOR SELECT TO anon, authenticated
  USING ((verification_status = 'approved' AND is_active = true) OR private.is_restaurant_member(id) OR private.is_admin());

CREATE POLICY "restaurants_owner_insert" ON public.restaurants
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()) OR private.is_admin());

CREATE POLICY "restaurants_owner_or_admin_update" ON public.restaurants
  FOR UPDATE TO authenticated
  USING (private.is_restaurant_member(id) OR private.is_admin())
  WITH CHECK (private.is_restaurant_member(id) OR private.is_admin());

-- RESTAURANT BRANCHES, DOCUMENTS, STAFF
CREATE POLICY "branches_read_public_or_member" ON public.restaurant_branches
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "branches_manage_member_or_admin" ON public.restaurant_branches
  FOR ALL TO authenticated
  USING (private.is_restaurant_member(restaurant_id) OR private.is_admin())
  WITH CHECK (private.is_restaurant_member(restaurant_id) OR private.is_admin());

CREATE POLICY "rest_docs_member_or_admin" ON public.restaurant_documents
  FOR ALL TO authenticated
  USING (private.is_restaurant_member(restaurant_id) OR private.is_admin())
  WITH CHECK (private.is_restaurant_member(restaurant_id) OR private.is_admin());

CREATE POLICY "rest_staff_member_or_admin" ON public.restaurant_staff
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()) OR private.is_restaurant_member(restaurant_id) OR private.is_admin())
  WITH CHECK (private.is_restaurant_member(restaurant_id) OR private.is_admin());

-- MENU CATEGORIES, ITEMS, VARIANTS, ADDONS
CREATE POLICY "menu_categories_read" ON public.menu_categories
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "menu_categories_write" ON public.menu_categories
  FOR ALL TO authenticated
  USING (private.is_restaurant_member(restaurant_id) OR private.is_admin())
  WITH CHECK (private.is_restaurant_member(restaurant_id) OR private.is_admin());

CREATE POLICY "menu_items_read" ON public.menu_items
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "menu_items_write" ON public.menu_items
  FOR ALL TO authenticated
  USING (private.is_restaurant_member(restaurant_id) OR private.is_admin())
  WITH CHECK (private.is_restaurant_member(restaurant_id) OR private.is_admin());

CREATE POLICY "menu_variants_read" ON public.menu_item_variants
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "menu_variants_write" ON public.menu_item_variants
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.menu_items mi WHERE mi.id = menu_item_id AND (private.is_restaurant_member(mi.restaurant_id) OR private.is_admin()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.menu_items mi WHERE mi.id = menu_item_id AND (private.is_restaurant_member(mi.restaurant_id) OR private.is_admin()))
  );

CREATE POLICY "menu_addons_read" ON public.menu_addons
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "menu_addons_write" ON public.menu_addons
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.menu_items mi WHERE mi.id = menu_item_id AND (private.is_restaurant_member(mi.restaurant_id) OR private.is_admin()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.menu_items mi WHERE mi.id = menu_item_id AND (private.is_restaurant_member(mi.restaurant_id) OR private.is_admin()))
  );

-- CARTS & CART ITEMS
CREATE POLICY "carts_own" ON public.carts
  FOR ALL TO authenticated
  USING (customer_id = (select auth.uid()))
  WITH CHECK (customer_id = (select auth.uid()));

CREATE POLICY "cart_items_own" ON public.cart_items
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.carts c WHERE c.id = cart_id AND c.customer_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM public.carts c WHERE c.id = cart_id AND c.customer_id = (select auth.uid())));

-- ORDERS, ORDER ITEMS, STATUS HISTORY
CREATE POLICY "orders_select_authorized" ON public.orders
  FOR SELECT TO authenticated
  USING (
    customer_id = (select auth.uid())
    OR private.is_restaurant_member(restaurant_id)
    OR private.is_assigned_partner(id)
    OR private.is_admin()
  );

CREATE POLICY "order_items_select_authorized" ON public.order_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (
          o.customer_id = (select auth.uid())
          OR private.is_restaurant_member(o.restaurant_id)
          OR private.is_assigned_partner(o.id)
          OR private.is_admin()
        )
    )
  );

CREATE POLICY "order_history_select_authorized" ON public.order_status_history
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (
          o.customer_id = (select auth.uid())
          OR private.is_restaurant_member(o.restaurant_id)
          OR private.is_assigned_partner(o.id)
          OR private.is_admin()
        )
    )
  );

-- DELIVERY PARTNERS, DOCUMENTS, ASSIGNMENTS, LOCATIONS
CREATE POLICY "partners_select_own_or_admin_or_customer" ON public.delivery_partners
  FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR private.is_admin()
    OR private.can_customer_track_partner(id)
  );

CREATE POLICY "partners_insert_own" ON public.delivery_partners
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()) OR private.is_admin());

CREATE POLICY "partners_update_own_or_admin" ON public.delivery_partners
  FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()) OR private.is_admin())
  WITH CHECK (user_id = (select auth.uid()) OR private.is_admin());

CREATE POLICY "partner_docs_own_or_admin" ON public.delivery_partner_documents
  FOR ALL TO authenticated
  USING (partner_id = private.get_my_partner_id() OR private.is_admin())
  WITH CHECK (partner_id = private.get_my_partner_id() OR private.is_admin());

CREATE POLICY "assignments_select_own_or_admin" ON public.delivery_assignments
  FOR SELECT TO authenticated
  USING (partner_id = private.get_my_partner_id() OR private.is_admin());

CREATE POLICY "locations_select_scoped" ON public.delivery_locations
  FOR SELECT TO authenticated
  USING (
    partner_id = private.get_my_partner_id()
    OR private.is_admin()
    OR private.can_customer_track_partner(partner_id)
  );

CREATE POLICY "locations_insert_own" ON public.delivery_locations
  FOR INSERT TO authenticated
  WITH CHECK (partner_id = private.get_my_partner_id());

-- PAYMENTS, REFUNDS, TRANSACTIONS, SETTLEMENTS, PAYOUTS
CREATE POLICY "payments_select_own_or_admin" ON public.payments
  FOR SELECT TO authenticated
  USING (customer_id = (select auth.uid()) OR private.is_admin());

CREATE POLICY "refunds_select_own_or_admin" ON public.refunds
  FOR SELECT TO authenticated
  USING (requested_by = (select auth.uid()) OR private.is_admin());

CREATE POLICY "refunds_insert_customer" ON public.refunds
  FOR INSERT TO authenticated
  WITH CHECK (requested_by = (select auth.uid()));

CREATE POLICY "transactions_select_scoped" ON public.transactions
  FOR SELECT TO authenticated
  USING (
    user_id = (select auth.uid())
    OR (restaurant_id IS NOT NULL AND private.is_restaurant_member(restaurant_id))
    OR (partner_id IS NOT NULL AND partner_id = private.get_my_partner_id())
    OR private.is_admin()
  );

CREATE POLICY "settlements_select_rest_or_admin" ON public.restaurant_settlements
  FOR SELECT TO authenticated
  USING (private.is_restaurant_member(restaurant_id) OR private.is_admin());

CREATE POLICY "payouts_select_partner_or_admin" ON public.partner_payouts
  FOR SELECT TO authenticated
  USING (partner_id = private.get_my_partner_id() OR private.is_admin());

-- COUPONS & REDEMPTIONS
CREATE POLICY "coupons_read_active_or_admin" ON public.coupons
  FOR SELECT TO authenticated
  USING (is_active = true OR private.is_admin());

CREATE POLICY "coupons_admin_manage" ON public.coupons
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

CREATE POLICY "redemptions_select_own_or_admin" ON public.coupon_redemptions
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR private.is_admin());

-- REVIEWS, FAVORITES, NOTIFICATIONS, SUPPORT, REFERRALS, SUBSCRIPTIONS
CREATE POLICY "reviews_read_all" ON public.reviews
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "reviews_insert_customer" ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (customer_id = (select auth.uid()));

CREATE POLICY "reviews_reply_restaurant" ON public.reviews
  FOR UPDATE TO authenticated
  USING (private.is_restaurant_member(restaurant_id) OR private.is_admin())
  WITH CHECK (private.is_restaurant_member(restaurant_id) OR private.is_admin());

CREATE POLICY "favorites_own" ON public.favorites
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "notifications_own" ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR private.is_admin());

CREATE POLICY "notifications_mark_read" ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

CREATE POLICY "support_tickets_own_or_admin" ON public.support_tickets
  FOR ALL TO authenticated
  USING (user_id = (select auth.uid()) OR private.is_admin())
  WITH CHECK (user_id = (select auth.uid()) OR private.is_admin());

CREATE POLICY "referrals_own_or_admin" ON public.referral_records
  FOR SELECT TO authenticated
  USING (referrer_id = (select auth.uid()) OR referee_id = (select auth.uid()) OR private.is_admin());

CREATE POLICY "subscriptions_own_or_admin" ON public.subscriptions
  FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR private.is_admin());

-- PLATFORM SETTINGS, BANNERS, AUDIT LOGS
CREATE POLICY "settings_read_public_or_admin" ON public.platform_settings
  FOR SELECT TO anon, authenticated
  USING (is_public = true OR private.is_admin());

CREATE POLICY "settings_admin_write" ON public.platform_settings
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

CREATE POLICY "banners_read_active_or_admin" ON public.promotional_banners
  FOR SELECT TO anon, authenticated
  USING (is_active = true OR private.is_admin());

CREATE POLICY "banners_admin_write" ON public.promotional_banners
  FOR ALL TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

CREATE POLICY "audit_logs_admin_read" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (private.is_admin());
