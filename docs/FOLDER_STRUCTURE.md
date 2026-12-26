# ZestRoute — Monorepo Folder Structure

```text
zestroute-platform/
├── package.json                          # npm workspaces root + orchestration scripts
├── tsconfig.base.json                    # Strict TypeScript compiler defaults
├── .env.example                          # Public & server environment variable template
├── .gitignore
├── vercel.json                           # Multi-app / deployment routing reference
│
├── docs/                                 # Architecture & operational documentation
│   ├── ARCHITECTURE.md
│   ├── FOLDER_STRUCTURE.md
│   ├── DATABASE_ERD.md
│   ├── AUTH_AND_SECURITY.md
│   ├── DESIGN_SYSTEM.md
│   ├── ROADMAP.md
│   ├── CREDENTIALS_CHECKLIST.md
│   └── MOBILE_DEPLOYMENT.md
│
├── packages/
│   ├── shared/                           # Shared domain logic, types, validation & API SDK
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts
│   │       ├── types/
│   │       │   └── database.ts           # Full normalized TS types matching all 34 SQL tables
│   │       ├── schemas/
│   │       │   └── index.ts              # Zod validation schemas for all forms & API payloads
│   │       ├── domain/
│   │       │   ├── pricing.ts            # Authoritative cart/order/tax/commission calculator
│   │       │   ├── stateMachine.ts       # Order & assignment transition guards
│   │       │   └── dispatch.ts           # Haversine distance & partner scoring engine
│   │       ├── supabase/
│   │       │   └── client.ts             # Role-safe Supabase browser client factory
│   │       └── api/
│   │           ├── platformService.ts    # Unified backend client (Supabase + Edge Functions)
│   │           └── localSyncStore.ts     # Cross-tab local verification engine (when no remote DB)
│   │
│   └── ui/                               # Shared ZestRoute Design System
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── styles/
│           │   └── tokens.css            # light-dark() tokens, typography, accessible scrollbars
│           └── components/
│               ├── Button.tsx
│               ├── Card.tsx
│               ├── Badge.tsx
│               ├── Dialog.tsx            # Native <dialog> with closedby & scroll containment
│               ├── DataTable.tsx         # @container responsive sticky-header table
│               ├── StatCard.tsx
│               ├── EmptyState.tsx
│               ├── ErrorState.tsx
│               ├── Skeleton.tsx
│               ├── Toast.tsx
│               ├── ThemeToggle.tsx       # 3-state System/Light/Dark control
│               ├── VegIndicator.tsx
│               └── OrderTimeline.tsx
│
├── apps/
│   ├── customer/                         # 1. Customer App (Web, PWA, Capacitor iOS & Android)
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   ├── capacitor.config.ts           # appId: com.zestroute.customer
│   │   ├── index.html
│   │   ├── public/manifest.webmanifest
│   │   └── src/
│   │       ├── main.tsx
│   │       ├── App.tsx
│   │       ├── store/cartStore.ts        # Zustand persisted multi-restaurant cart
│   │       ├── pages/
│   │       │   ├── AuthPage.tsx
│   │       │   ├── HomePage.tsx
│   │       │   ├── SearchPage.tsx
│   │       │   ├── RestaurantPage.tsx
│   │       │   ├── CheckoutPage.tsx
│   │       │   ├── OrdersPage.tsx
│   │       │   ├── OrderTrackingPage.tsx
│   │       │   ├── WalletRewardsPage.tsx
│   │       │   ├── SupportPage.tsx
│   │       │   └── ProfilePage.tsx
│   │       └── components/
│   │
│   ├── restaurant/                       # 2. Restaurant Owner & Staff App
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   ├── index.html
│   │   └── src/
│   │       ├── main.tsx
│   │       ├── App.tsx
│   │       └── pages/
│   │           ├── AuthPage.tsx
│   │           ├── OnboardingPage.tsx
│   │           ├── DashboardPage.tsx
│   │           ├── LiveOrdersPage.tsx
│   │           ├── MenuManagerPage.tsx
│   │           ├── OperationsPage.tsx
│   │           └── EarningsPage.tsx
│   │
│   ├── delivery/                         # 3. Delivery Partner App (Capacitor iOS & Android)
│   │   ├── package.json
│   │   ├── vite.config.ts
│   │   ├── capacitor.config.ts           # appId: com.zestroute.partner
│   │   ├── index.html
│   │   └── src/
│   │       ├── main.tsx
│   │       ├── App.tsx
│   │       └── pages/
│   │           ├── AuthPage.tsx
│   │           ├── OnboardingPage.tsx
│   │           ├── DashboardPage.tsx
│   │           ├── ActiveDeliveryPage.tsx
│   │           ├── EarningsPage.tsx
│   │           ├── HistoryPage.tsx
│   │           └── ProfileSupportPage.tsx
│   │
│   └── admin/                            # 4. Super Admin Control Panel
│       ├── package.json
│       ├── vite.config.ts
│       ├── index.html
│       └── src/
│           ├── main.tsx
│           ├── App.tsx
│           └── pages/
│               ├── AuthPage.tsx
│               ├── OverviewPage.tsx
│               ├── OrdersDispatchPage.tsx
│               ├── RestaurantsPage.tsx
│               ├── PartnersPage.tsx
│               ├── CustomersPage.tsx
│               ├── FinancePage.tsx
│               ├── MarketingPage.tsx
│               └── SettingsSecurityPage.tsx
│
└── supabase/                             # Centralized Backend Infrastructure
    ├── config.toml
    ├── seed.sql
    ├── migrations/
    │   ├── 0001_enums_and_extensions.sql
    │   ├── 0002_identity_and_restaurants.sql
    │   ├── 0003_menu_cart_and_orders.sql
    │   ├── 0004_delivery_and_finance.sql
    │   ├── 0005_engagement_admin_and_audit.sql
    │   ├── 0006_functions_triggers_and_views.sql
    │   ├── 0007_rls_policies.sql
    │   └── 0008_realtime_and_storage.sql
    └── functions/
        ├── _shared/
        │   ├── cors.ts
        │   ├── supabaseAdmin.ts
        │   └── auth.ts
        ├── create-order/index.ts
        ├── verify-payment/index.ts
        ├── payment-webhook/index.ts
        ├── dispatch-order/index.ts
        ├── respond-dispatch/index.ts
        ├── update-order-status/index.ts
        ├── process-refund/index.ts
        ├── compute-settlements/index.ts
        ├── send-notification/index.ts
        └── delete-account/index.ts
```
