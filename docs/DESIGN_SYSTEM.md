# ZestRoute — UI/UX Design System

## 1. Brand Personality & Visual Direction
- **Identity**: **ZestRoute** — warm, appetite-driven, crisp, and operational.
- **Primary Brand Accent**: Zest Saffron-Coral (`#E85D24` light / `#FF7844` dark) — energetic culinary warmth without copying Swiggy orange or Zomato crimson.
- **Secondary Accent**: Fresh Basil Emerald (`#15803D` light / `#22C55E` dark) for vegetarian badges, live tracking active pulses, and positive earnings.
- **Neutral Surfaces**:
  - Light Canvas: Warm Alabaster (`#FAF8F5`) with crisp Pure White (`#FFFFFF`) elevated cards and subtle Warm Stone borders (`#E7E2DA`).
  - Dark Canvas: Deep Espresso-Slate (`#111215`) with Charcoal Elevated cards (`#1B1D22`) and Slate Hairlines (`#2C3038`).
- **Typography**:
  - Headings & UI: `'Plus Jakarta Sans', system-ui, sans-serif` (expressive geometric warmth)
  - Body: `'Inter', system-ui, sans-serif`
  - Numeric/Financial/IDs: `'JetBrains Mono', monospace` with `tabular-nums`

## 2. Color & Theme Architecture (Modern Web Guidance)
- `<meta name="color-scheme" content="light dark">` in all 4 `index.html` files + inline FOUC-prevention script.
- `:root { color-scheme: light dark; }` mapped to `--zr-*` CSS custom properties using `light-dark()` with `prefers-color-scheme` fallbacks.
- Three-state theme preference (`System`, `Light`, `Dark`) available in settings/header controls.

## 3. Core Component Inventory (`@zestroute/ui`)
- **Overlays**: Native `<dialog>` using `showModal()`, `closedby="any"` + pointer-position fallback, `overscroll-behavior: contain`, `::backdrop { overflow: hidden; }`, and `autofocus` on primary/safe actions.
- **Data Tables**: Semantic `<table>` with `position: sticky` headers, `role="region"` + `tabindex="0"`, and `@container (width < 640px)` card transformation for mobile/tablet viewports.
- **Touch & Form Factor**: Minimum `44px x 44px` hit targets on `pointer: coarse`, `env(safe-area-inset-*)` padding for Capacitor iOS/Android notch/home-indicator clearance, `text-wrap: balance` on headings.
- **Feedback States**: Skeleton shimmer loaders, actionable Empty States, recoverable Error States, and live Toast notifications.
- **Domain Primitives**: `VegIndicator` (Veg / Egg / Non-Veg), `OrderTimeline` (7-step live progress), `StatCard` (KPI + delta), `StatusBadge`.

## 4. App-Specific UX Profiles
1. **Customer App**: Visual-first food cards (4:3 imagery), sticky search & quick filters (Veg, <30 min, Top Rated, Offers), floating cart bar, bottom tab navigation on mobile, smooth Framer Motion transitions (`prefers-reduced-motion` respected).
2. **Restaurant Portal**: High-contrast operational layout—loud real-time "New Order" attention card with one-tap Accept/Prep-Time/Reject, split kitchen queue (`Placed`, `Preparing`, `Ready`), inline menu stock toggles.
3. **Delivery Partner App**: Oversized thumb-friendly primary action buttons (`Go Online`, `Accept Delivery`, `Arrived`, `Verify Pickup OTP`, `Complete Delivery`), high contrast for outdoor daylight readability, explicit GPS permission banner.
4. **Super Admin Panel**: Dense, scannable KPI grid, multi-filter tables, live dispatch monitor, side-by-side KYC document reviewer, and auditable financial ledger views.
