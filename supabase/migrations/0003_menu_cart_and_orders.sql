-- ============================================================================
-- 0003_menu_cart_and_orders.sql
-- Menu Categories, Items, Variants, Addons, Carts, Orders, Items, Status Log
-- ============================================================================

-- 8. menu_categories
CREATE TABLE IF NOT EXISTS public.menu_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 9. menu_items
CREATE TABLE IF NOT EXISTS public.menu_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES public.menu_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  image_url text,
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  discounted_price numeric(10,2) CHECK (discounted_price IS NULL OR discounted_price >= 0),
  dietary_type public.dietary_type NOT NULL DEFAULT 'veg',
  is_bestseller boolean NOT NULL DEFAULT false,
  is_combo boolean NOT NULL DEFAULT false,
  is_available boolean NOT NULL DEFAULT true,
  in_stock boolean NOT NULL DEFAULT true,
  prep_time_mins integer NOT NULL DEFAULT 15 CHECK (prep_time_mins > 0),
  scheduled_availability jsonb,
  spice_level text CHECK (spice_level IN ('mild', 'medium', 'hot', 'extra_hot')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 10. menu_item_variants
CREATE TABLE IF NOT EXISTS public.menu_item_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  name text NOT NULL,
  price_delta numeric(10,2) NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 11. menu_addons
CREATE TABLE IF NOT EXISTS public.menu_addons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  name text NOT NULL,
  price numeric(10,2) NOT NULL CHECK (price >= 0),
  dietary_type public.dietary_type NOT NULL DEFAULT 'veg',
  max_quantity integer NOT NULL DEFAULT 1 CHECK (max_quantity >= 1),
  is_available boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 12. carts
CREATE TABLE IF NOT EXISTS public.carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  coupon_code text,
  delivery_instructions text,
  contactless_delivery boolean NOT NULL DEFAULT false,
  tip_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (tip_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (customer_id, restaurant_id)
);

-- 13. cart_items
CREATE TABLE IF NOT EXISTS public.cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.menu_item_variants(id) ON DELETE SET NULL,
  addon_ids uuid[] NOT NULL DEFAULT '{}',
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  special_instructions text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 14. orders
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE DEFAULT ('ZR-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  idempotency_key uuid NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  branch_id uuid REFERENCES public.restaurant_branches(id) ON DELETE SET NULL,
  delivery_partner_id uuid, -- FK added after delivery_partners creation in 0004
  status public.order_status NOT NULL DEFAULT 'pending_payment',
  payment_method public.payment_method NOT NULL,
  is_paid boolean NOT NULL DEFAULT false,
  is_scheduled boolean NOT NULL DEFAULT false,
  scheduled_for timestamptz,
  is_group_order boolean NOT NULL DEFAULT false,
  delivery_address_snapshot jsonb NOT NULL,
  delivery_instructions text,
  contactless_delivery boolean NOT NULL DEFAULT false,
  coupon_code text,
  item_subtotal numeric(12,2) NOT NULL CHECK (item_subtotal >= 0),
  packaging_fee numeric(10,2) NOT NULL DEFAULT 0 CHECK (packaging_fee >= 0),
  delivery_fee numeric(10,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  platform_fee numeric(10,2) NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  tax_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  discount_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tip_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (tip_amount >= 0),
  wallet_used numeric(10,2) NOT NULL DEFAULT 0 CHECK (wallet_used >= 0),
  total_amount numeric(12,2) NOT NULL CHECK (total_amount >= 0),
  commission_rate_snapshot numeric(5,2) NOT NULL,
  platform_commission_amount numeric(12,2) NOT NULL DEFAULT 0,
  restaurant_net_earning numeric(12,2) NOT NULL DEFAULT 0,
  partner_earning_amount numeric(12,2) NOT NULL DEFAULT 0,
  distance_km numeric(6,2) NOT NULL DEFAULT 0,
  estimated_prep_mins integer NOT NULL DEFAULT 20,
  estimated_delivery_at timestamptz,
  pickup_otp text NOT NULL DEFAULT lpad((floor(random() * 9000 + 1000))::text, 4, '0'),
  delivery_otp text NOT NULL DEFAULT lpad((floor(random() * 9000 + 1000))::text, 4, '0'),
  rejection_reason text,
  cancellation_reason text,
  cancelled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  placed_at timestamptz,
  accepted_at timestamptz,
  ready_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 15. order_items
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id uuid REFERENCES public.menu_items(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  dietary_type public.dietary_type NOT NULL,
  variant_name text,
  addons_snapshot jsonb NOT NULL DEFAULT '[]'::jsonb,
  unit_price numeric(10,2) NOT NULL CHECK (unit_price >= 0),
  addons_total numeric(10,2) NOT NULL DEFAULT 0 CHECK (addons_total >= 0),
  quantity integer NOT NULL CHECK (quantity >= 1),
  line_total numeric(12,2) NOT NULL CHECK (line_total >= 0),
  special_instructions text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 16. order_status_history
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status public.order_status,
  to_status public.order_status NOT NULL,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role public.app_role,
  note text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_menu_categories_rest ON public.menu_categories(restaurant_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_menu_items_rest_cat ON public.menu_items(restaurant_id, category_id) WHERE is_available = true;
CREATE INDEX IF NOT EXISTS idx_carts_customer ON public.carts(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_created ON public.orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status ON public.orders(restaurant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_partner_status ON public.orders(delivery_partner_id, status);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history(order_id, created_at ASC);

-- Triggers
CREATE TRIGGER trg_menu_categories_updated_at BEFORE UPDATE ON public.menu_categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_menu_items_updated_at BEFORE UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_menu_item_variants_updated_at BEFORE UPDATE ON public.menu_item_variants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_menu_addons_updated_at BEFORE UPDATE ON public.menu_addons FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_carts_updated_at BEFORE UPDATE ON public.carts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_cart_items_updated_at BEFORE UPDATE ON public.cart_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
