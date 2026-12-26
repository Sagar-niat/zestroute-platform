# ZestRoute — Database Relationship Diagram (34 Tables)

All tables reside in the `public` schema with Row Level Security enabled, UUID primary keys, `timestamptz` audit columns, explicit foreign keys, partial/composite indexes, and immutable ledger safeguards.

```mermaid
erDiagram
    profiles ||--o{ user_roles : has
    profiles ||--o{ customer_addresses : owns
    profiles ||--o{ restaurants : owns
    profiles ||--o| delivery_partners : registers_as
    profiles ||--o{ carts : maintains
    profiles ||--o{ orders : places
    profiles ||--o{ reviews : writes
    profiles ||--o{ favorites : saves
    profiles ||--o{ notifications : receives
    profiles ||--o{ support_tickets : opens
    profiles ||--o{ subscriptions : subscribes
    profiles ||--o{ referral_records : participates
    profiles ||--o{ audit_logs : triggers

    restaurants ||--o{ restaurant_branches : operates
    restaurants ||--o{ restaurant_documents : submits
    restaurants ||--o{ restaurant_staff : employs
    restaurants ||--o{ menu_categories : organizes
    restaurants ||--o{ menu_items : serves
    restaurants ||--o{ carts : scoped_to
    restaurants ||--o{ orders : fulfills
    restaurants ||--o{ restaurant_settlements : settles
    restaurants ||--o{ reviews : receives
    restaurants ||--o{ favorites : bookmarked_in

    menu_categories ||--o{ menu_items : contains
    menu_items ||--o{ menu_item_variants : offers
    menu_items ||--o{ menu_addons : allows
    menu_items ||--o{ cart_items : selected_in
    menu_items ||--o{ order_items : snapshotted_in

    carts ||--o{ cart_items : holds

    orders ||--o{ order_items : contains
    orders ||--o{ order_status_history : logs
    orders ||--o{ delivery_assignments : dispatches
    orders ||--o{ payments : paid_by
    orders ||--o{ refunds : refunded_via
    orders ||--o{ transactions : posts_to
    orders ||--o{ coupon_redemptions : applies
    orders ||--o{ reviews : rated_for
    orders ||--o{ support_tickets : referenced_by

    delivery_partners ||--o{ delivery_partner_documents : submits
    delivery_partners ||--o{ delivery_assignments : receives
    delivery_partners ||--o{ delivery_locations : streams
    delivery_partners ||--o{ partner_payouts : receives

    coupons ||--o{ coupon_redemptions : redeemed_in
    payments ||--o{ refunds : reverses
    platform_settings ||--o{ audit_logs : audited_in
```

## Complete Table Inventory (34 Tables)

| # | Table Name | Domain | Key Purpose |
|---|---|---|---|
| 1 | `profiles` | Identity | Core user profile (`id` FK -> `auth.users`), wallet balance, reward points, referral code |
| 2 | `user_roles` | Identity | Server-managed RBAC (`customer`, `restaurant_owner`, `restaurant_staff`, `delivery_partner`, `admin`, `super_admin`) |
| 3 | `customer_addresses` | Customer | Saved addresses with GPS coordinates, label, delivery instructions |
| 4 | `restaurants` | Restaurant | Brand profile, KYC status, commission rate, cuisine tags, rating summary, open/busy flags |
| 5 | `restaurant_branches` | Restaurant | Multi-branch locations, hours, radius, branch-specific active status |
| 6 | `restaurant_documents` | Restaurant | FSSAI, PAN, GST, bank passbook, verification status & reviewer notes |
| 7 | `restaurant_staff` | Restaurant | Branch/restaurant staff accounts & granular permissions (manager, kitchen, cashier) |
| 8 | `menu_categories` | Menu | Ordered menu sections per restaurant |
| 9 | `menu_items` | Menu | Dish name, description, photo, base price, veg/egg/non-veg, bestseller, stock & schedule |
| 10 | `menu_item_variants` | Menu | Size/portion variants (e.g., Half/Full, Regular/Large) with price deltas |
| 11 | `menu_addons` | Menu | Extra toppings/ingredients with prices & max quantity |
| 12 | `carts` | Cart | Restaurant-scoped active cart per customer |
| 13 | `cart_items` | Cart | Selected item, variant, addon IDs JSON, quantity, special instructions |
| 14 | `orders` | Orders | Authoritative order header, idempotency key, price breakdown, pickup/delivery OTPs, status |
| 15 | `order_items` | Orders | Immutable price & name snapshot of ordered dishes, variants, and addons |
| 16 | `order_status_history` | Orders | Append-only state transition audit trail with actor and metadata |
| 17 | `delivery_partners` | Delivery | Vehicle info, license, online/offline state, capacity, approval & suspension flags |
| 18 | `delivery_partner_documents` | Delivery | Driving license, RC, ID proof, selfie, expiry dates, verification status |
| 19 | `delivery_assignments` | Dispatch | Offer/accept/reject/timeout/completed dispatch attempts per order & partner |
| 20 | `delivery_locations` | Dispatch | Latest & historical GPS coordinates, heading, speed, battery/accuracy metadata |
| 21 | `payments` | Finance | Razorpay order/payment IDs, method (UPI/card/netbanking/wallet/COD), verification status |
| 22 | `refunds` | Finance | Refund amount, reason, gateway refund ID, processing status |
| 23 | `transactions` | Finance | Immutable double-entry-style ledger (order charge, commission, partner fee, payout, wallet, refund) |
| 24 | `restaurant_settlements` | Finance | Periodic net payout batches for restaurants after commission, taxes & adjustments |
| 25 | `partner_payouts` | Finance | Periodic payouts for delivery partners including base pay, distance pay, tips & incentives |
| 26 | `coupons` | Marketing | Promo codes, min order, max discount, flat/percent, first-order & restaurant scopes |
| 27 | `coupon_redemptions` | Marketing | Tracks coupon usage per user & order to enforce usage limits |
| 28 | `reviews` | Engagement | Customer ratings & photo reviews for restaurants, dishes, and delivery partners |
| 29 | `favorites` | Engagement | Saved favorite restaurants and wishlist dishes |
| 30 | `notifications` | Engagement | In-app, push, SMS, and email notification log with read state |
| 31 | `support_tickets` | Support | Customer/restaurant/partner issue tickets linked to orders with status & resolution |
| 32 | `referral_records` | Growth | Referrer/referee tracking, qualifying order, and reward credit status |
| 33 | `subscriptions` | Growth | Customer ZestPass membership plans, validity window, free-delivery perks |
| 34 | `platform_settings` | Governance | Configurable delivery radius, fees, commissions, surge rules, tax rates, feature toggles |
| 35 | `audit_logs` | Security | Immutable administrative & security action log (who, action, entity, before/after JSON) |
