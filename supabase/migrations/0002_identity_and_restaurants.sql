-- ============================================================================
-- 0002_identity_and_restaurants.sql
-- Profiles, RBAC Roles, Customer Addresses, Restaurants, Branches, Docs, Staff
-- ============================================================================

-- 1. profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
  email public.citext UNIQUE,
  phone text UNIQUE,
  avatar_url text,
  status public.account_status NOT NULL DEFAULT 'active',
  wallet_balance numeric(12,2) NOT NULL DEFAULT 0 CHECK (wallet_balance >= 0),
  reward_points integer NOT NULL DEFAULT 0 CHECK (reward_points >= 0),
  referral_code text UNIQUE NOT NULL DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  referred_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  notification_preferences jsonb NOT NULL DEFAULT '{"push": true, "sms": true, "email": true, "marketing": false}'::jsonb,
  fcm_token text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. user_roles
CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  granted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

-- 3. customer_addresses
CREATE TABLE IF NOT EXISTS public.customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Home',
  address_line1 text NOT NULL,
  address_line2 text,
  landmark text,
  city text NOT NULL,
  state text NOT NULL,
  postal_code text NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  delivery_instructions text,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. restaurants
CREATE TABLE IF NOT EXISTS public.restaurants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 140),
  slug text NOT NULL UNIQUE,
  description text,
  cuisines text[] NOT NULL DEFAULT '{}',
  phone text NOT NULL,
  email public.citext,
  cover_image_url text,
  logo_url text,
  address_line1 text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  postal_code text NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  fssai_license_number text NOT NULL,
  pan_number text,
  gst_number text,
  bank_account_holder text,
  bank_account_number_last4 text,
  bank_ifsc text,
  commission_rate numeric(5,2) NOT NULL DEFAULT 18.00 CHECK (commission_rate BETWEEN 0 AND 50),
  min_order_amount numeric(10,2) NOT NULL DEFAULT 99.00 CHECK (min_order_amount >= 0),
  avg_prep_time_mins integer NOT NULL DEFAULT 25 CHECK (avg_prep_time_mins BETWEEN 5 AND 180),
  packaging_fee numeric(10,2) NOT NULL DEFAULT 15.00 CHECK (packaging_fee >= 0),
  is_pure_veg boolean NOT NULL DEFAULT false,
  is_open boolean NOT NULL DEFAULT false,
  is_temporarily_closed boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  rejection_reason text,
  rating_avg numeric(3,2) NOT NULL DEFAULT 0.00,
  rating_count integer NOT NULL DEFAULT 0,
  operating_hours jsonb NOT NULL DEFAULT '{"mon":"09:00-23:00","tue":"09:00-23:00","wed":"09:00-23:00","thu":"09:00-23:00","fri":"09:00-23:30","sat":"09:00-23:30","sun":"09:00-23:00"}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. restaurant_branches
CREATE TABLE IF NOT EXISTS public.restaurant_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_name text NOT NULL,
  phone text NOT NULL,
  address_line1 text NOT NULL,
  city text NOT NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  delivery_radius_km numeric(5,2) NOT NULL DEFAULT 6.00 CHECK (delivery_radius_km > 0),
  is_open boolean NOT NULL DEFAULT true,
  operating_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  holiday_dates date[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. restaurant_documents
CREATE TABLE IF NOT EXISTS public.restaurant_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('fssai', 'pan', 'gst', 'bank_proof', 'menu_sample', 'agreement')),
  document_number text,
  file_path text NOT NULL,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_notes text,
  expires_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. restaurant_staff
CREATE TABLE IF NOT EXISTS public.restaurant_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.restaurant_branches(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  staff_role text NOT NULL CHECK (staff_role IN ('manager', 'kitchen', 'cashier')),
  permissions jsonb NOT NULL DEFAULT '{"manage_orders": true, "manage_menu": false, "view_earnings": false}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, user_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_user_roles_user_active ON public.user_roles(user_id) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_customer_addresses_user ON public.customer_addresses(user_id);
CREATE INDEX IF NOT EXISTS idx_restaurants_owner ON public.restaurants(owner_id);
CREATE INDEX IF NOT EXISTS idx_restaurants_discovery ON public.restaurants(verification_status, is_active, is_open);
CREATE INDEX IF NOT EXISTS idx_restaurant_branches_rest ON public.restaurant_branches(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_staff_user ON public.restaurant_staff(user_id) WHERE is_active = true;

-- Triggers
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_user_roles_updated_at BEFORE UPDATE ON public.user_roles FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_customer_addresses_updated_at BEFORE UPDATE ON public.customer_addresses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_restaurants_updated_at BEFORE UPDATE ON public.restaurants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_restaurant_branches_updated_at BEFORE UPDATE ON public.restaurant_branches FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_restaurant_documents_updated_at BEFORE UPDATE ON public.restaurant_documents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_restaurant_staff_updated_at BEFORE UPDATE ON public.restaurant_staff FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
