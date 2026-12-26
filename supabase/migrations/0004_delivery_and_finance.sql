-- ============================================================================
-- 0004_delivery_and_finance.sql
-- Delivery Partners, Documents, Assignments, Locations, Payments, Refunds,
-- Immutable Transactions Ledger, Restaurant Settlements, Partner Payouts
-- ============================================================================

-- 17. delivery_partners
CREATE TABLE IF NOT EXISTS public.delivery_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  vehicle_type text NOT NULL CHECK (vehicle_type IN ('bicycle', 'scooter', 'motorcycle', 'ev_bike')),
  vehicle_number text,
  driving_license_number text,
  bank_account_holder text,
  bank_account_number_last4 text,
  bank_ifsc text,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  rejection_reason text,
  is_online boolean NOT NULL DEFAULT false,
  is_suspended boolean NOT NULL DEFAULT false,
  max_concurrent_orders integer NOT NULL DEFAULT 2 CHECK (max_concurrent_orders BETWEEN 1 AND 5),
  active_orders_count integer NOT NULL DEFAULT 0 CHECK (active_orders_count >= 0),
  rating_avg numeric(3,2) NOT NULL DEFAULT 5.00,
  rating_count integer NOT NULL DEFAULT 0,
  total_deliveries integer NOT NULL DEFAULT 0,
  acceptance_rate numeric(5,2) NOT NULL DEFAULT 100.00,
  last_online_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Link orders.delivery_partner_id now that delivery_partners exists
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS fk_orders_delivery_partner;
ALTER TABLE public.orders
  ADD CONSTRAINT fk_orders_delivery_partner
  FOREIGN KEY (delivery_partner_id) REFERENCES public.delivery_partners(id) ON DELETE SET NULL;

-- 18. delivery_partner_documents
CREATE TABLE IF NOT EXISTS public.delivery_partner_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.delivery_partners(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('driving_license', 'vehicle_rc', 'identity_proof', 'profile_selfie', 'bank_proof')),
  document_number text,
  file_path text NOT NULL,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_notes text,
  expires_at date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 19. delivery_assignments
CREATE TABLE IF NOT EXISTS public.delivery_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL REFERENCES public.delivery_partners(id) ON DELETE CASCADE,
  status public.assignment_status NOT NULL DEFAULT 'offered',
  distance_to_restaurant_km numeric(6,2) NOT NULL DEFAULT 0,
  estimated_earning numeric(10,2) NOT NULL DEFAULT 0,
  assigned_by text NOT NULL DEFAULT 'auto_dispatch' CHECK (assigned_by IN ('auto_dispatch', 'admin_manual')),
  assigned_admin_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  rejection_reason text,
  offered_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  responded_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 20. delivery_locations
CREATE TABLE IF NOT EXISTS public.delivery_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.delivery_partners(id) ON DELETE CASCADE,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  heading double precision,
  speed_kmh double precision,
  accuracy_meters double precision,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

-- 21. payments
CREATE TABLE IF NOT EXISTS public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  gateway text NOT NULL DEFAULT 'razorpay',
  gateway_order_id text UNIQUE,
  gateway_payment_id text UNIQUE,
  gateway_signature text,
  method public.payment_method NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'INR',
  status public.payment_status NOT NULL DEFAULT 'created',
  failure_reason text,
  raw_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 22. refunds
CREATE TABLE IF NOT EXISTS public.refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE RESTRICT,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  reason text NOT NULL,
  gateway_refund_id text UNIQUE,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'processing', 'processed', 'failed', 'rejected')),
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 23. transactions (Immutable Financial Ledger)
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.orders(id) ON DELETE RESTRICT,
  user_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  restaurant_id uuid REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  partner_id uuid REFERENCES public.delivery_partners(id) ON DELETE RESTRICT,
  tx_type public.transaction_type NOT NULL,
  direction text NOT NULL CHECK (direction IN ('credit', 'debit')),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'INR',
  reference_id text,
  description text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 24. restaurant_settlements
CREATE TABLE IF NOT EXISTS public.restaurant_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE RESTRICT,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  gross_order_amount numeric(12,2) NOT NULL CHECK (gross_order_amount >= 0),
  commission_deducted numeric(12,2) NOT NULL CHECK (commission_deducted >= 0),
  tax_deducted numeric(12,2) NOT NULL DEFAULT 0 CHECK (tax_deducted >= 0),
  adjustments numeric(12,2) NOT NULL DEFAULT 0,
  net_payout numeric(12,2) NOT NULL CHECK (net_payout >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'paid', 'failed')),
  payout_reference text,
  settled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 25. partner_payouts
CREATE TABLE IF NOT EXISTS public.partner_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.delivery_partners(id) ON DELETE RESTRICT,
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  base_earnings numeric(12,2) NOT NULL DEFAULT 0,
  distance_earnings numeric(12,2) NOT NULL DEFAULT 0,
  tips_total numeric(12,2) NOT NULL DEFAULT 0,
  incentives_total numeric(12,2) NOT NULL DEFAULT 0,
  deductions numeric(12,2) NOT NULL DEFAULT 0,
  net_payout numeric(12,2) NOT NULL CHECK (net_payout >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'paid', 'failed')),
  payout_reference text,
  settled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_delivery_partners_online ON public.delivery_partners(is_online, verification_status, is_suspended);
CREATE INDEX IF NOT EXISTS idx_delivery_assignments_order ON public.delivery_assignments(order_id, status);
CREATE INDEX IF NOT EXISTS idx_delivery_assignments_partner_active ON public.delivery_assignments(partner_id, status, expires_at);
CREATE INDEX IF NOT EXISTS idx_delivery_locations_partner_recent ON public.delivery_locations(partner_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_transactions_order ON public.transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_transactions_restaurant ON public.transactions(restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_partner ON public.transactions(partner_id, created_at DESC);

-- Triggers
CREATE TRIGGER trg_delivery_partners_updated_at BEFORE UPDATE ON public.delivery_partners FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_delivery_partner_documents_updated_at BEFORE UPDATE ON public.delivery_partner_documents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_delivery_assignments_updated_at BEFORE UPDATE ON public.delivery_assignments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_refunds_updated_at BEFORE UPDATE ON public.refunds FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_restaurant_settlements_updated_at BEFORE UPDATE ON public.restaurant_settlements FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER trg_partner_payouts_updated_at BEFORE UPDATE ON public.partner_payouts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
