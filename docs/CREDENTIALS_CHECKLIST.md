# ZestRoute — External API & Credentials Checklist (Phase 6 Hold)

> **Important**: Never place secret keys (`SERVICE_ROLE`, `RAZORPAY_KEY_SECRET`, `WEBHOOK_SECRET`, `FCM_SERVER_KEY`, SMS/Email API keys) in any `VITE_*` frontend environment variable. Store them exclusively in Supabase Edge Function Secrets (`supabase secrets set`).

## 1. Supabase (Backend & Database)
- `VITE_SUPABASE_URL` — Public project URL (`https://<ref>.supabase.co`) [Frontend]
- `VITE_SUPABASE_ANON_KEY` — Public publishable / anon key [Frontend]
- `SUPABASE_SERVICE_ROLE_KEY` — Privileged server key [Edge Functions only]
- `SUPABASE_DB_URL` — Postgres connection string [Migrations / CI only]

## 2. Razorpay (Payments & Refunds — Phase 6)
- `RAZORPAY_KEY_ID` — Public checkout key ID (safe for Edge Function + checkout initialization)
- `RAZORPAY_KEY_SECRET` — Private key for order creation, HMAC signature verification, and refunds [Edge Functions only]
- `RAZORPAY_WEBHOOK_SECRET` — Secret to verify `X-Razorpay-Signature` on `/functions/v1/payment-webhook` [Edge Functions only]

## 3. Maps, Geocoding & Routing (Phase 6)
- `VITE_MAPS_PROVIDER` — `google` or `mappls` [Frontend]
- `VITE_GOOGLE_MAPS_API_KEY` (restricted by HTTP referrer / Android SHA-1 / iOS bundle ID) OR `VITE_MAPPLS_CLIENT_ID` [Frontend]
- `MAPS_SERVER_API_KEY` — Server-side geocoding, distance matrix, and ETA calculation [Edge Functions only]

## 4. Push Notifications (Firebase FCM + Apple APNs — Phase 6)
- `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY` — Firebase Admin / HTTP v1 credentials [Edge Functions only]
- `google-services.json` -> `apps/customer/android/app/` & `apps/delivery/android/app/`
- `GoogleService-Info.plist` -> `apps/customer/ios/App/App/` & `apps/delivery/ios/App/App/`
- Apple Developer APNs Auth Key (`.p8`) uploaded to Firebase Cloud Messaging console for iOS delivery.

## 5. SMS OTP Provider (Phase 6)
- Configure in Supabase Auth -> Providers -> Phone (Twilio / MSG91 / Vonage):
  - `SMS_PROVIDER_API_KEY` / Account SID & Auth Token
  - `SMS_SENDER_ID` & DLT Template IDs (India compliance)

## 6. Email Notifications Provider (Phase 6)
- Configure Resend / SendGrid / AWS SES SMTP in Supabase Auth + Edge Functions:
  - `EMAIL_PROVIDER_API_KEY` [Edge Functions only]
  - `EMAIL_FROM_ADDRESS` (e.g., `orders@zestroute.in`)

## 7. Deployment & Mobile Signing (Phase 7)
- **Vercel**: 4 Vercel projects (`customer`, `restaurant`, `delivery`, `admin`) or monorepo root directory mapping with `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
- **Android**: Keystore file (`.jks`), `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD` for signed Release APK/AAB.
- **iOS**: Apple Developer Membership, Xcode on macOS, Bundle IDs (`com.zestroute.customer`, `com.zestroute.partner`), Provisioning Profiles & Distribution Certificates for TestFlight / App Store (`.ipa`).
