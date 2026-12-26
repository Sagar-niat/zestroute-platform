# ZestRoute — Mobile Application Builds (Android & iOS) & Vercel Deployment

## 1. App Identifiers & Separate Configurations
| App | Capacitor `appId` | Distribution Channels |
|---|---|---|
| Customer App (`apps/customer`) | `com.zestroute.customer` | Web (Vercel), PWA, Google Play (AAB/APK), Apple App Store (IPA) |
| Delivery Partner App (`apps/delivery`) | `com.zestroute.partner` | Web (Vercel), Google Play (AAB/APK), Apple App Store / Enterprise (IPA) |
| Restaurant Portal (`apps/restaurant`) | Responsive Web / PWA | Vercel |
| Super Admin HQ (`apps/admin`) | Desktop-Optimized Web | Vercel (with TOTP MFA enforced) |

> **Important**: Android `.apk` and `.aab` packages run **only** on Android devices. iOS devices (iPhone/iPad) cannot install APK files; iOS distribution requires building an `.ipa` archive via **Xcode on macOS** signed with an Apple Developer certificate and provisioning profile, distributed via TestFlight or the App Store.

## 2. Generating Native Android & iOS Projects
Run from `apps/customer` (and repeat inside `apps/delivery`):

```bash
npm run build
npx cap add android
npx cap add ios
npx cap sync
```

### Android Release APK / AAB Build
1. Open `android/` in Android Studio or run Gradle from `apps/customer/android`:
   - Debug/QA APK: `./gradlew assembleRelease`
   - Google Play Store Bundle (AAB): `./gradlew bundleRelease`
2. Sign with your release `.jks` keystore (`KEYSTORE_PATH`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`).
3. Configure `AndroidManifest.xml` permissions:
   - `INTERNET`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`
   - Delivery Partner only: `ACCESS_BACKGROUND_LOCATION` (with prominent in-app disclosure)
   - `POST_NOTIFICATIONS` (Android 13+) and `CAMERA` (KYC / proof of delivery).

### iOS Xcode Build & Apple Signing
1. Open `ios/App/App.xcworkspace` in **Xcode on macOS**: `npx cap open ios`.
2. In **Signing & Capabilities**:
   - Select your Apple Developer Team and set Bundle Identifier (`com.zestroute.customer` or `com.zestroute.partner`).
   - Enable **Push Notifications** and **Background Modes -> Remote notifications** (+ **Location updates** for `com.zestroute.partner`).
3. Add required `Info.plist` usage descriptions:
   - `NSLocationWhenInUseUsageDescription`: "ZestRoute uses your location to show nearby restaurants and accurate delivery ETAs."
   - `NSLocationAlwaysAndWhenInUseUsageDescription` (Partner app): "Used during active deliveries so customers can track their order arrival."
   - `NSCameraUsageDescription`: "Used to capture food review photos and KYC verification documents."
4. Choose **Product -> Archive** in Xcode and upload to **App Store Connect / TestFlight**.

## 3. Vercel Web Deployment
Deploy each web app as a separate Vercel project pointing to the same repository:
- Root Directory: `apps/customer`, `apps/restaurant`, `apps/delivery`, `apps/admin`
- Build Command: `npm run build`
- Output Directory: `dist`
- Environment Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_USE_LOCAL_BACKEND=false`
