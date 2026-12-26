-- ============================================================================
-- seed.sql
-- Default platform settings, coupons, and banners (no fake completed orders)
-- ============================================================================

INSERT INTO public.platform_settings (key, value, is_public, description) VALUES
  ('delivery_fee_rules', '{"base_fee": 29, "base_distance_km": 3, "per_km_fee": 9, "free_delivery_above": 499, "max_delivery_radius_km": 12}'::jsonb, true, 'Distance-based delivery pricing rules'),
  ('platform_fees', '{"customer_platform_fee": 7, "gst_rate_pct": 5, "default_restaurant_commission_pct": 18, "surge_multiplier": 1.0, "surge_active": false}'::jsonb, true, 'Platform fees, GST, commission & surge config'),
  ('dispatch_config', '{"offer_timeout_seconds": 45, "max_radius_km": 8, "max_concurrent_orders": 2, "fresh_location_minutes": 10, "auto_dispatch_enabled": true}'::jsonb, false, 'Smart dispatch engine parameters'),
  ('payment_methods', '{"upi": true, "card": true, "netbanking": true, "wallet": true, "cod": true, "zest_wallet": true}'::jsonb, true, 'Enabled checkout payment methods'),
  ('partner_pay_rules', '{"base_pickup_pay": 22, "per_km_pay": 8, "rain_incentive": 15, "peak_hour_bonus": 20}'::jsonb, false, 'Delivery partner earning formula'),
  ('cancellation_policy', '{"free_cancel_window_seconds": 60, "post_accept_fee_pct": 50}'::jsonb, true, 'Customer cancellation rules'),
  ('serviceable_cities', '["Bengaluru", "Mumbai", "Hyderabad", "Pune", "Delhi NCR"]'::jsonb, true, 'Active serviceable cities')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.coupons (code, title, description, discount_type, discount_value, max_discount, min_order_amount, first_order_only, valid_until)
VALUES
  ('WELCOME50', '50% Off First Order', 'Get 50% off up to Rs.120 on your first ZestRoute order', 'percentage', 50, 120, 199, true, now() + interval '365 days'),
  ('ZEST75', 'Flat Rs.75 Off', 'Save Rs.75 on orders above Rs.349', 'flat', 75, 75, 349, false, now() + interval '180 days'),
  ('FEAST20', '20% Weekend Treat', '20% off up to Rs.150 on curated restaurants', 'percentage', 20, 150, 299, false, now() + interval '180 days')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.promotional_banners (title, subtitle, image_url, cta_text, coupon_code, sort_order)
VALUES
  ('Midnight Cravings, Delivered Hot', 'Flat Rs.75 off above Rs.349 with code ZEST75', 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80', 'Explore Offers', 'ZEST75', 1),
  ('Chef-Crafted Bowls & Biryanis', 'Freshly prepared from top-rated neighborhood kitchens', 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=1200&q=80', 'Order Now', 'FEAST20', 2)
ON CONFLICT DO NOTHING;
