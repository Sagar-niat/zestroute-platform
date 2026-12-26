# ZestRoute — Authentication, Authorization & Security Design

## 1. Authentication Flows
1. **Customer App**: Phone OTP (configurable SMS provider via Supabase Auth) + Email/Password + Google OAuth ready.
2. **Restaurant Owner & Staff**: Email/Password + Phone verification + Staff invite linkage via `restaurant_staff`.
3. **Delivery Partner**: Phone OTP + KYC verification gate before going online.
4. **Super Admin & Staff**: Email/Password + TOTP Multi-Factor Authentication (Supabase MFA) + strict role check against `user_roles`.

## 2. Role-Based Access Control (RBAC)
- **Never use `user_metadata`** in RLS or backend authorization (`raw_user_meta_data` is editable by the signed-in user).
- Roles are stored in `public.user_roles (user_id, role, is_active)` and optionally mirrored to `auth.users.raw_app_meta_data` via secure server triggers.
- Every new signup receives the `customer` role automatically via `handle_new_user()` trigger. Elevated roles (`restaurant_owner`, `delivery_partner`, `admin`, `super_admin`) are only granted through verified onboarding workflows or by a `super_admin`.

### Database Helper Functions (`SECURITY DEFINER` in non-exposed `private` schema)
- `private.has_role(target_role app_role)` -> checks `public.user_roles` for `(select auth.uid())` where `is_active = true`.
- `private.is_admin()` -> checks `admin` or `super_admin`.
- `private.is_restaurant_member(rest_id uuid)` -> checks restaurant owner or active staff in `restaurant_staff`.
- `private.is_assigned_partner(ord_id uuid)` -> checks if `(select auth.uid())` owns the `delivery_partners` record assigned to `ord_id`.

## 3. Row Level Security (RLS) Matrix

| Table | Customer | Restaurant Owner/Staff | Delivery Partner | Admin / Super Admin |
|---|---|---|---|---|
| `profiles` | Select/Update own non-privileged fields | Select/Update own profile | Select/Update own profile | Select/Update/Suspend all |
| `user_roles` | Select own roles | Select own roles | Select own roles | Full CRUD (`super_admin` only for admin grants) |
| `customer_addresses` | Full CRUD on own | Read delivery address only for active own order | Read delivery address only for active assigned order | Read all |
| `restaurants` & `menu_*` | Select approved & active | Full CRUD on own restaurant | Select basic pickup info for assigned order | Full CRUD + Approve/Reject |
| `orders` & `order_items` | Select own orders; insert only via Edge Function | Select own restaurant orders; status transitions via Edge Function | Select assigned orders only | Select/Manage all |
| `delivery_locations` | Select latest location ONLY for active assigned order's partner | None | Insert/Update own location | Select live fleet map |
| `payments`, `refunds`, `transactions` | Select own payments/refunds | Select own settlements & order payouts | Select own payouts & earnings | Read all; trigger refunds/settlements (no edits to completed ledger rows) |
| `platform_settings` & `audit_logs` | Read public config keys only | Read public config keys only | Read public config keys only | Read/Update settings (`super_admin`), Read `audit_logs` |

## 4. API & Payment Security Controls
1. **No Private Keys in Frontend**: Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable key) exist in frontend bundles. `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `FCM_SERVER_KEY`, and SMS/Email secrets live strictly in Supabase Edge Function secrets.
2. **Payment Verification**:
   - `create-order` validates items against DB, computes authoritative amount, creates `orders` (`pending_payment`) and `payments` (`created`), and invokes Razorpay Orders API.
   - `verify-payment` verifies `HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)` using constant-time comparison before marking `payments.status = 'captured'` and `orders.status = 'placed'`.
   - `payment-webhook` verifies `X-Razorpay-Signature` header over raw body for asynchronous settlement, failure, and refund events.
3. **Input Validation & Rate Limiting**:
   - All frontend forms and Edge Function bodies validate payloads with strict **Zod** schemas.
   - Edge Functions enforce per-user rate limits and state-machine preconditions.
4. **Account Deletion & Privacy**:
   - `delete-account` Edge Function validates no unsettled active orders/payouts remain, anonymizes PII on retained financial/tax records (legal compliance), revokes active sessions, and deletes the `auth.users` identity.
