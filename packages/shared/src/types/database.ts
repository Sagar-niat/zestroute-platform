export type AppRole =
  | 'customer'
  | 'restaurant_owner'
  | 'restaurant_staff'
  | 'delivery_partner'
  | 'admin'
  | 'super_admin';

export type AccountStatus = 'active' | 'suspended' | 'pending_deletion' | 'deleted';
export type VerificationStatus = 'pending' | 'under_review' | 'approved' | 'rejected';
export type DietaryType = 'veg' | 'non_veg' | 'egg';

export type OrderStatus =
  | 'pending_payment'
  | 'payment_failed'
  | 'placed'
  | 'accepted'
  | 'rejected'
  | 'preparing'
  | 'ready_for_pickup'
  | 'picked_up'
  | 'out_for_delivery'
  | 'delivered'
  | 'delivery_failed'
  | 'cancelled'
  | 'refund_requested'
  | 'refunded';

export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'wallet' | 'cod' | 'zest_wallet';
export type PaymentStatus = 'created' | 'authorized' | 'captured' | 'failed' | 'refunded' | 'partially_refunded';
export type AssignmentStatus = 'offered' | 'accepted' | 'rejected' | 'timed_out' | 'reassigned' | 'cancelled' | 'completed';
export type TransactionType =
  | 'order_payment'
  | 'platform_commission'
  | 'restaurant_earning'
  | 'delivery_earning'
  | 'delivery_tip'
  | 'delivery_incentive'
  | 'coupon_subsidy'
  | 'refund_debit'
  | 'restaurant_settlement'
  | 'partner_payout'
  | 'wallet_credit'
  | 'wallet_debit';

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  avatar_url: string | null;
  status: AccountStatus;
  wallet_balance: number;
  reward_points: number;
  referral_code: string;
  referred_by: string | null;
  notification_preferences: {
    push: boolean;
    sms: boolean;
    email: boolean;
    marketing: boolean;
  };
  created_at: string;
  updated_at: string;
}

export interface UserRoleRow {
  id: string;
  user_id: string;
  role: AppRole;
  is_active: boolean;
  created_at: string;
}

export interface CustomerAddress {
  id: string;
  user_id: string;
  label: string;
  address_line1: string;
  address_line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  delivery_instructions: string | null;
  is_default: boolean;
}

export interface Restaurant {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  description: string | null;
  cuisines: string[];
  phone: string;
  email: string | null;
  cover_image_url: string | null;
  logo_url: string | null;
  address_line1: string;
  city: string;
  state: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  fssai_license_number: string;
  pan_number: string | null;
  gst_number: string | null;
  bank_account_holder: string | null;
  bank_account_number_last4: string | null;
  bank_ifsc: string | null;
  commission_rate: number;
  min_order_amount: number;
  avg_prep_time_mins: number;
  packaging_fee: number;
  is_pure_veg: boolean;
  is_open: boolean;
  is_temporarily_closed: boolean;
  is_active: boolean;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  rating_avg: number;
  rating_count: number;
  operating_hours: Record<string, string>;
  created_at: string;
}

export interface RestaurantBranch {
  id: string;
  restaurant_id: string;
  branch_name: string;
  phone: string;
  address_line1: string;
  city: string;
  latitude: number;
  longitude: number;
  delivery_radius_km: number;
  is_open: boolean;
  holiday_dates: string[];
}

export interface RestaurantDocument {
  id: string;
  restaurant_id: string;
  document_type: 'fssai' | 'pan' | 'gst' | 'bank_proof' | 'menu_sample' | 'agreement';
  document_number: string | null;
  file_path: string;
  verification_status: VerificationStatus;
  reviewer_notes: string | null;
  created_at: string;
}

export interface RestaurantStaff {
  id: string;
  restaurant_id: string;
  branch_id: string | null;
  user_id: string;
  staff_name?: string;
  staff_email?: string;
  staff_role: 'manager' | 'kitchen' | 'cashier';
  permissions: { manage_orders: boolean; manage_menu: boolean; view_earnings: boolean };
  is_active: boolean;
}

export interface MenuCategory {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface MenuItemVariant {
  id: string;
  menu_item_id: string;
  name: string;
  price_delta: number;
  is_default: boolean;
  is_available: boolean;
}

export interface MenuAddon {
  id: string;
  menu_item_id: string;
  name: string;
  price: number;
  dietary_type: DietaryType;
  max_quantity: number;
  is_available: boolean;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  price: number;
  discounted_price: number | null;
  dietary_type: DietaryType;
  is_bestseller: boolean;
  is_combo: boolean;
  is_available: boolean;
  in_stock: boolean;
  prep_time_mins: number;
  spice_level: 'mild' | 'medium' | 'hot' | 'extra_hot' | null;
  variants?: MenuItemVariant[];
  addons?: MenuAddon[];
}

export interface OrderItem {
  id: string;
  order_id: string;
  menu_item_id: string | null;
  item_name: string;
  dietary_type: DietaryType;
  variant_name: string | null;
  addons_snapshot: Array<{ id: string; name: string; price: number }>;
  unit_price: number;
  addons_total: number;
  quantity: number;
  line_total: number;
  special_instructions: string | null;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  changed_by: string | null;
  actor_role: AppRole | null;
  note: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  idempotency_key: string;
  customer_id: string;
  restaurant_id: string;
  restaurant_name?: string;
  branch_id: string | null;
  delivery_partner_id: string | null;
  status: OrderStatus;
  payment_method: PaymentMethod;
  is_paid: boolean;
  is_scheduled: boolean;
  scheduled_for: string | null;
  is_group_order: boolean;
  delivery_address_snapshot: CustomerAddress;
  delivery_instructions: string | null;
  contactless_delivery: boolean;
  coupon_code: string | null;
  item_subtotal: number;
  packaging_fee: number;
  delivery_fee: number;
  platform_fee: number;
  tax_amount: number;
  discount_amount: number;
  tip_amount: number;
  wallet_used: number;
  total_amount: number;
  commission_rate_snapshot: number;
  platform_commission_amount: number;
  restaurant_net_earning: number;
  partner_earning_amount: number;
  distance_km: number;
  estimated_prep_mins: number;
  estimated_delivery_at: string | null;
  pickup_otp: string;
  delivery_otp: string;
  rejection_reason: string | null;
  cancellation_reason: string | null;
  placed_at: string | null;
  accepted_at: string | null;
  ready_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  created_at: string;
  items?: OrderItem[];
  history?: OrderStatusHistory[];
}

export interface DeliveryPartner {
  id: string;
  user_id: string;
  full_name?: string;
  phone?: string;
  vehicle_type: 'bicycle' | 'scooter' | 'motorcycle' | 'ev_bike';
  vehicle_number: string | null;
  driving_license_number: string | null;
  bank_account_holder: string | null;
  bank_account_number_last4: string | null;
  bank_ifsc: string | null;
  verification_status: VerificationStatus;
  rejection_reason: string | null;
  is_online: boolean;
  is_suspended: boolean;
  max_concurrent_orders: number;
  active_orders_count: number;
  rating_avg: number;
  rating_count: number;
  total_deliveries: number;
  acceptance_rate: number;
  created_at: string;
}

export interface DeliveryPartnerDocument {
  id: string;
  partner_id: string;
  document_type: 'driving_license' | 'vehicle_rc' | 'identity_proof' | 'profile_selfie' | 'bank_proof';
  document_number: string | null;
  file_path: string;
  verification_status: VerificationStatus;
  reviewer_notes: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface DeliveryAssignment {
  id: string;
  order_id: string;
  partner_id: string;
  status: AssignmentStatus;
  distance_to_restaurant_km: number;
  estimated_earning: number;
  assigned_by: 'auto_dispatch' | 'admin_manual';
  rejection_reason: string | null;
  offered_at: string;
  expires_at: string;
  responded_at: string | null;
  completed_at: string | null;
}

export interface DeliveryLocation {
  id: string;
  partner_id: string;
  order_id: string | null;
  latitude: number;
  longitude: number;
  heading: number | null;
  speed_kmh: number | null;
  recorded_at: string;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  customer_id: string;
  gateway: string;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  method: PaymentMethod;
  amount: number;
  currency: string;
  status: PaymentStatus;
  failure_reason: string | null;
  verified_at: string | null;
  created_at: string;
}

export interface RefundRecord {
  id: string;
  payment_id: string;
  order_id: string;
  requested_by: string;
  approved_by: string | null;
  amount: number;
  reason: string;
  status: 'requested' | 'approved' | 'processing' | 'processed' | 'failed' | 'rejected';
  processed_at: string | null;
  created_at: string;
}

export interface LedgerTransaction {
  id: string;
  order_id: string | null;
  user_id: string | null;
  restaurant_id: string | null;
  partner_id: string | null;
  tx_type: TransactionType;
  direction: 'credit' | 'debit';
  amount: number;
  currency: string;
  reference_id: string | null;
  description: string;
  created_at: string;
}

export interface RestaurantSettlement {
  id: string;
  restaurant_id: string;
  period_start: string;
  period_end: string;
  gross_order_amount: number;
  commission_deducted: number;
  tax_deducted: number;
  adjustments: number;
  net_payout: number;
  status: 'pending' | 'processing' | 'paid' | 'failed';
  payout_reference: string | null;
  settled_at: string | null;
  created_at: string;
}

export interface PartnerPayout {
  id: string;
  partner_id: string;
  period_start: string;
  period_end: string;
  base_earnings: number;
  distance_earnings: number;
  tips_total: number;
  incentives_total: number;
  deductions: number;
  net_payout: number;
  status: 'pending' | 'processing' | 'paid' | 'failed';
  payout_reference: string | null;
  settled_at: string | null;
  created_at: string;
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discount_type: 'percentage' | 'flat';
  discount_value: number;
  max_discount: number | null;
  min_order_amount: number;
  restaurant_id: string | null;
  first_order_only: boolean;
  usage_limit_per_user: number;
  used_count: number;
  valid_from: string;
  valid_until: string;
  is_active: boolean;
}

export interface Review {
  id: string;
  order_id: string;
  customer_id: string;
  customer_name?: string;
  restaurant_id: string;
  partner_id: string | null;
  food_rating: number;
  delivery_rating: number | null;
  comment: string | null;
  photo_urls: string[];
  restaurant_reply: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  body: string;
  category: 'order' | 'dispatch' | 'promo' | 'payout' | 'system' | 'support';
  action_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  ticket_number: string;
  user_id: string;
  order_id: string | null;
  actor_role: AppRole;
  category: string;
  subject: string;
  description: string;
  status: TicketStatus;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  resolution_notes: string | null;
  created_at: string;
}

export interface SubscriptionPlan {
  id: string;
  user_id: string;
  plan_code: 'zestpass_monthly' | 'zestpass_quarterly' | 'zestpass_annual';
  plan_name: string;
  price_paid: number;
  status: 'active' | 'expired' | 'cancelled';
  starts_at: string;
  expires_at: string;
}

export interface PromotionalBanner {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  cta_text: string | null;
  coupon_code: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface PlatformSettingsMap {
  delivery_fee_rules: {
    base_fee: number;
    base_distance_km: number;
    per_km_fee: number;
    free_delivery_above: number;
    max_delivery_radius_km: number;
  };
  platform_fees: {
    customer_platform_fee: number;
    gst_rate_pct: number;
    default_restaurant_commission_pct: number;
    surge_multiplier: number;
    surge_active: boolean;
  };
  dispatch_config: {
    offer_timeout_seconds: number;
    max_radius_km: number;
    max_concurrent_orders: number;
    fresh_location_minutes: number;
    auto_dispatch_enabled: boolean;
  };
  payment_methods: Record<PaymentMethod, boolean>;
  partner_pay_rules: {
    base_pickup_pay: number;
    per_km_pay: number;
    rain_incentive: number;
    peak_hour_bonus: number;
  };
  cancellation_policy: {
    free_cancel_window_seconds: number;
    post_accept_fee_pct: number;
  };
  serviceable_cities: string[];
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_role: AppRole | null;
  action: string;
  entity_type: string;
  entity_id: string;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
}
