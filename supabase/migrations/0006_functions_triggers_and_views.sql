-- ============================================================================
-- 0006_functions_triggers_and_views.sql
-- Security helpers in non-exposed `private` schema, immutability guards,
-- rating rollups, signup bootstrap, and Haversine dispatch candidate RPC
-- ============================================================================

-- 1. Security Helper Functions (inside non-exposed `private` schema)
CREATE OR REPLACE FUNCTION private.has_role(target_role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = (select auth.uid())
      AND ur.role = target_role
      AND ur.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = (select auth.uid())
      AND ur.role IN ('admin', 'super_admin')
      AND ur.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.is_restaurant_member(rest_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = rest_id AND r.owner_id = (select auth.uid())
  ) OR EXISTS (
    SELECT 1 FROM public.restaurant_staff rs
    WHERE rs.restaurant_id = rest_id
      AND rs.user_id = (select auth.uid())
      AND rs.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.get_my_partner_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT id FROM public.delivery_partners WHERE user_id = (select auth.uid()) LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.is_assigned_partner(ord_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    JOIN public.delivery_partners dp ON dp.id = o.delivery_partner_id
    WHERE o.id = ord_id
      AND dp.user_id = (select auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION private.can_customer_track_partner(p_partner_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.customer_id = (select auth.uid())
      AND o.delivery_partner_id = p_partner_id
      AND o.status IN ('accepted', 'preparing', 'ready_for_pickup', 'picked_up', 'out_for_delivery')
  );
$$;

REVOKE ALL ON FUNCTION private.has_role(public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_restaurant_member(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.get_my_partner_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_assigned_partner(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.can_customer_track_partner(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION private.has_role(public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_restaurant_member(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.get_my_partner_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_assigned_partner(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_customer_track_partner(uuid) TO authenticated, service_role;

-- 2. Immutable Ledger & Audit Protection Trigger
CREATE OR REPLACE FUNCTION private.prevent_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Records in % are immutable and cannot be modified or deleted', TG_TABLE_NAME;
END;
$$;

DROP TRIGGER IF EXISTS trg_transactions_immutable ON public.transactions;
CREATE TRIGGER trg_transactions_immutable
  BEFORE UPDATE OR DELETE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION private.prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION private.prevent_immutable_mutation();

DROP TRIGGER IF EXISTS trg_order_history_immutable ON public.order_status_history;
CREATE TRIGGER trg_order_history_immutable
  BEFORE UPDATE OR DELETE ON public.order_status_history
  FOR EACH ROW EXECUTE FUNCTION private.prevent_immutable_mutation();

-- 3. Automatic Auth User Bootstrap (Always assigns lowest-privilege 'customer' role)
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_name text;
BEGIN
  v_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    split_part(COALESCE(NEW.email, 'User'), '@', 1)
  );

  INSERT INTO public.profiles (id, full_name, email, phone)
  VALUES (NEW.id, v_name, NEW.email, NEW.phone)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role, is_active)
  VALUES (NEW.id, 'customer', true)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();

-- 4. Review Rollup Trigger (Updates restaurant & partner rating averages atomically)
CREATE OR REPLACE FUNCTION private.rollup_ratings_after_review()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.restaurants
  SET
    rating_avg = COALESCE((SELECT round(avg(food_rating)::numeric, 2) FROM public.reviews WHERE restaurant_id = NEW.restaurant_id), 0),
    rating_count = (SELECT count(*) FROM public.reviews WHERE restaurant_id = NEW.restaurant_id)
  WHERE id = NEW.restaurant_id;

  IF NEW.partner_id IS NOT NULL AND NEW.delivery_rating IS NOT NULL THEN
    UPDATE public.delivery_partners
    SET
      rating_avg = COALESCE((SELECT round(avg(delivery_rating)::numeric, 2) FROM public.reviews WHERE partner_id = NEW.partner_id AND delivery_rating IS NOT NULL), 5.00),
      rating_count = (SELECT count(*) FROM public.reviews WHERE partner_id = NEW.partner_id AND delivery_rating IS NOT NULL)
    WHERE id = NEW.partner_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reviews_rollup ON public.reviews;
CREATE TRIGGER trg_reviews_rollup
  AFTER INSERT OR UPDATE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION private.rollup_ratings_after_review();

-- 5. Haversine Distance Helper (km)
CREATE OR REPLACE FUNCTION public.haversine_km(
  lat1 double precision,
  lon1 double precision,
  lat2 double precision,
  lon2 double precision
)
RETURNS double precision
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT 6371.0 * 2.0 * asin(
    sqrt(
      power(sin(radians((lat2 - lat1) / 2.0)), 2) +
      cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians((lon2 - lon1) / 2.0)), 2)
    )
  );
$$;

-- 6. Safe Security-Invoker View for Public Restaurant Discovery
CREATE OR REPLACE VIEW public.v_discoverable_restaurants
WITH (security_invoker = true)
AS
SELECT
  id, name, slug, description, cuisines, cover_image_url, logo_url,
  address_line1, city, state, postal_code, latitude, longitude,
  min_order_amount, avg_prep_time_mins, packaging_fee,
  is_pure_veg, is_open, is_temporarily_closed, rating_avg, rating_count, operating_hours
FROM public.restaurants
WHERE verification_status = 'approved'
  AND is_active = true;
