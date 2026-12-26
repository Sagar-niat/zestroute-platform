# ZestRoute — Complete Technical Architecture

## 1. Platform Vision & Brand Identity

**ZestRoute** is a production-oriented, multi-tenant food delivery ecosystem connecting four distinct user personas over one centralized PostgreSQL + Supabase backend:

1. **Customer App (`apps/customer`)**: Mobile-first web, PWA, and Capacitor (Android/iOS) application for restaurant discovery, dish customization, multi-payment checkout, live order tracking, loyalty/wallet, reviews, and support.
2. **Restaurant Owner Portal (`apps/restaurant`)**: Responsive desktop/tablet/mobile operational dashboard for onboarding & FSSAI/GST verification, menu & variant/addon management, real-time incoming order acceptance, kitchen prep tracking, staff RBAC, and settlement reconciliation.
3. **Delivery Partner App (`apps/delivery`)**: Distraction-conscious, mobile-first web and Capacitor (Android/iOS) application for partner KYC onboarding, online/offline availability, timed dispatch offer acceptance, OTP-verified pickup & delivery, GPS telemetry, and earnings/incentives.
4. **Super Admin Control Panel (`apps/admin`)**: Desktop-optimized enterprise command center for platform-wide KPIs, KYC approvals (restaurants & partners), live order intervention & manual dispatch reassignment, immutable financial ledger & settlements, marketing campaigns/coupons, platform fee/radius/tax configuration, and RBAC audit logs.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Applications (React 19 + TypeScript + Vite + Tailwind)"]
        C["Customer App\n(Web / PWA / Capacitor iOS & Android)"]
        R["Restaurant Portal\n(Desktop / Tablet / Mobile Web)"]
        D["Delivery Partner App\n(Web / PWA / Capacitor iOS & Android)"]
        A["Super Admin Panel\n(Desktop Web)"]
    end

    subgraph Shared["Shared Monorepo Packages"]
        UI["@zestroute/ui\nDesign System, Tokens, Accessible Dialogs & Tables"]
        SH["@zestroute/shared\nTypes, Zod Schemas, Pricing Engine, State Machines, SDK"]
    end

    subgraph Supabase["Centralized Backend (Supabase)"]
        AUTH["Supabase Auth\n(Email/Phone OTP, JWT, MFA)"]
        DB["PostgreSQL 17\n(34 Normalized Tables, Triggers, RPCs, RLS)"]
        RT["Supabase Realtime\n(Postgres Changes + Broadcast Channels)"]
        ST["Supabase Storage\n(Menu Photos, KYC Docs, Review Media, Invoices)"]
        EF["Supabase Edge Functions (Deno)\n(Orders, Payments, Dispatch, Refunds, Settlements)"]
    end

    subgraph External["Phase 6 External Integrations (Credential-Gated)"]
        RZP["Razorpay\n(Orders, Checkout, Webhooks, Refunds)"]
        MAP["Google Maps / Mappls\n(Geocoding, Routes, ETA, Live Markers)"]
        FCM["Firebase FCM + APNs\n(Push Notifications)"]
        MSG["SMS & Email Providers\n(OTP & Transactional Alerts)"]
    end

    C & R & D & A --> UI & SH
    UI & SH --> AUTH & DB & RT & ST & EF
    EF --> RZP & MAP & FCM & MSG
```

---

## 3. Core Architectural Principles

### 3.1 Single Source of Truth & Server-Side Authority
- **Never trust frontend totals, fees, discounts, or roles.**
- When a customer checks out, `create-order` Edge Function reads live menu prices, variant deltas, addon prices, `platform_settings`, restaurant overrides, and coupon rules directly inside PostgreSQL, computing subtotal, GST/taxes, packaging, delivery fee, platform fee, discount, tip, and `total_amount` atomically.
- **Role Enforcement**: Roles live in `user_roles` (server-controlled). Frontend role selection during login/signup only requests portal routing or onboarding; actual authorization is enforced by PostgreSQL RLS policies (`has_role()`, `is_restaurant_member()`, etc.) and verified inside every Edge Function.

### 3.2 Idempotency & Concurrency Safety
- Order creation requires a client-generated `idempotency_key` (UUID) with a `UNIQUE` index on `orders(idempotency_key)`. Retried checkout calls return the existing order without duplicating charges or kitchen tickets.
- Payment verification (`verify-payment`) and webhooks (`payment-webhook`) lock the `payments` and `orders` rows (`SELECT ... FOR UPDATE`), verify HMAC-SHA256 signatures using `RAZORPAY_WEBHOOK_SECRET` / `RAZORPAY_KEY_SECRET`, and never mark an order paid solely from client redirect callbacks.
- Financial ledger entries in `transactions` are **append-only** (enforced by database trigger blocking `UPDATE`/`DELETE`).

### 3.3 Order State Machine
Strict server-enforced transitions in `orders.status`:
1. `pending_payment` -> `placed` (payment verified or COD confirmed) | `payment_failed` | `cancelled`
2. `placed` -> `accepted` (restaurant accepts, triggers smart dispatch) | `rejected` | `cancelled`
3. `accepted` -> `preparing` | `cancelled`
4. `preparing` -> `ready_for_pickup` | `cancelled`
5. `ready_for_pickup` -> `picked_up` (requires partner pickup OTP verification) | `cancelled`
6. `picked_up` -> `out_for_delivery` -> `delivered` (requires customer delivery OTP or proof of delivery) | `delivery_failed`
7. Terminal compensation flows: `delivered` / `cancelled` / `rejected` / `delivery_failed` -> `refund_requested` -> `refunded` (or partial refund).

Every transition atomically inserts an immutable audit row into `order_status_history` and triggers notifications.

### 3.4 Smart Order Dispatch Engine
When a restaurant accepts an order (or admin triggers manual dispatch / timeout expires):
1. Query `delivery_partners` where `is_online = true`, `verification_status = 'approved'`, `is_suspended = false`, and active assigned orders `< max_concurrent_orders` (configurable in `platform_settings.dispatch_config`).
2. Read each candidate's latest coordinates from `delivery_locations` (within configured freshness window) and compute Haversine distance to the restaurant.
3. Rank candidates by weighted score: distance to restaurant + current workload + partner rating + acceptance rate.
4. Create a `delivery_assignments` row with `status = 'offered'` and `expires_at = now() + offer_timeout_seconds`.
5. Broadcast assignment alert via Supabase Realtime and push notification channel.
6. If rejected (`status = 'rejected'`) or timed out (`status = 'timed_out'`), the dispatch engine excludes previously declined partners for that order and offers to the next ranked partner, alerting Admin if zero eligible partners remain (`unassigned_alert`).

### 3.5 Real-Time Synchronization & Privacy
- **Orders & Status**: Postgres Changes subscribed per authorized user scope (`customer_id`, `restaurant_id`, or assigned `partner_id`).
- **Live Partner GPS**: Delivery partners stream coordinates to `delivery_locations` (throttled every 5–10s while on active delivery or online). Customers only receive coordinates for the partner currently assigned to their active order (`picked_up` / `out_for_delivery`), enforced via RLS and scoped Realtime subscriptions—never exposing idle partner coordinates to customers.

### 3.6 Local-First Demo/Dev Mode & Production Supabase Mode
- All 4 frontend apps communicate through `@zestroute/shared` service repositories (`SupabaseRepository`).
- Environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) switch seamlessly to a live Supabase project.
- When running locally without live Supabase credentials yet configured, `@zestroute/shared` also supports an optional **Local Stateful Engine** (persisted in browser storage/BroadcastChannel for multi-tab cross-app sync during offline local verification) ONLY when `VITE_USE_LOCAL_BACKEND=true`, while keeping all production Edge Function & Supabase SQL implementations first-class and active whenever Supabase env vars are provided.
