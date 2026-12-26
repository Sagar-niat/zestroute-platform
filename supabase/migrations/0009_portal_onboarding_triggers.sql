-- ============================================================================
-- 0009_portal_onboarding_triggers.sql
-- Server-side role grants when an authenticated user creates a restaurant
-- or delivery partner onboarding record (never trusting frontend role claims)
-- ============================================================================

CREATE OR REPLACE FUNCTION private.grant_owner_role_on_restaurant()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role, is_active)
  VALUES (NEW.owner_id, 'restaurant_owner', true)
  ON CONFLICT (user_id, role) DO UPDATE SET is_active = true;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION private.grant_partner_role_on_onboarding()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_roles (user_id, role, is_active)
  VALUES (NEW.user_id, 'delivery_partner', true)
  ON CONFLICT (user_id, role) DO UPDATE SET is_active = true;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_grant_owner_role ON public.restaurants;
CREATE TRIGGER trg_grant_owner_role
  AFTER INSERT ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION private.grant_owner_role_on_restaurant();

DROP TRIGGER IF EXISTS trg_grant_partner_role ON public.delivery_partners;
CREATE TRIGGER trg_grant_partner_role
  AFTER INSERT ON public.delivery_partners
  FOR EACH ROW EXECUTE FUNCTION private.grant_partner_role_on_onboarding();
