-- ============================================================================
-- 0010_live_interlink_fixes.sql
-- Cross-app profile visibility for active orders, partner/review display
-- columns, admin audit insert policy, subscriptions insert, and full Realtime
-- ============================================================================

ALTER TABLE public.delivery_partners
  ADD COLUMN IF NOT EXISTS full_name text,
  ADD COLUMN IF NOT EXISTS phone text;

ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS customer_name text;

-- Sync partner full_name/phone from profiles automatically on insert
CREATE OR REPLACE FUNCTION private.sync_partner_contact()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text;
  v_phone text;
BEGIN
  SELECT full_name, phone INTO v_name, v_phone FROM public.profiles WHERE id = NEW.user_id;
  IF NEW.full_name IS NULL THEN NEW.full_name := v_name; END IF;
  IF NEW.phone IS NULL THEN NEW.phone := v_phone; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_partner_contact ON public.delivery_partners;
CREATE TRIGGER trg_sync_partner_contact
  BEFORE INSERT ON public.delivery_partners
  FOR EACH ROW EXECUTE FUNCTION private.sync_partner_contact();

-- Sync review customer_name from profiles automatically on insert
CREATE OR REPLACE FUNCTION private.sync_review_customer_name()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.customer_name IS NULL THEN
    SELECT full_name INTO NEW.customer_name FROM public.profiles WHERE id = NEW.customer_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_review_customer_name ON public.reviews;
CREATE TRIGGER trg_sync_review_customer_name
  BEFORE INSERT ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION private.sync_review_customer_name();

-- Allow active order participants (restaurant/partner/customer) to see counterparty contact
CREATE OR REPLACE FUNCTION private.shares_active_order(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    LEFT JOIN public.delivery_partners dp ON dp.id = o.delivery_partner_id
    WHERE (
      (o.customer_id = target_user_id AND (private.is_restaurant_member(o.restaurant_id) OR dp.user_id = (select auth.uid())))
      OR
      (dp.user_id = target_user_id AND (o.customer_id = (select auth.uid()) OR private.is_restaurant_member(o.restaurant_id)))
    )
  );
$$;

REVOKE ALL ON FUNCTION private.shares_active_order(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.shares_active_order(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (select auth.uid())
    OR private.is_admin()
    OR private.shares_active_order(id)
  );

-- Allow authenticated admins to write audit_logs
DROP POLICY IF EXISTS "audit_logs_admin_insert" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_insert" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (private.is_admin() AND actor_id = (select auth.uid()));

-- Allow customers to activate ZestPass subscriptions
DROP POLICY IF EXISTS "subscriptions_insert_own" ON public.subscriptions;
CREATE POLICY "subscriptions_insert_own" ON public.subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));

-- Allow restaurants to view delivery assignment status for their own orders
DROP POLICY IF EXISTS "assignments_select_own_or_admin" ON public.delivery_assignments;
CREATE POLICY "assignments_select_own_or_admin" ON public.delivery_assignments
  FOR SELECT TO authenticated
  USING (
    partner_id = private.get_my_partner_id()
    OR private.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND private.is_restaurant_member(o.restaurant_id)
    )
  );

-- Extend Realtime publication to catalog, promos, partners, payments & settings
DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY[
      'menu_items', 'menu_categories', 'delivery_partners',
      'coupons', 'promotional_banners', 'reviews', 'payments', 'platform_settings'
    ]
    LOOP
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END;
    END LOOP;
  END IF;
END $$;

-- Keep fresh_location_minutes practical for web/mobile sessions
UPDATE public.platform_settings
SET value = jsonb_set(value, '{fresh_location_minutes}', '120'::jsonb)
WHERE key = 'dispatch_config';
