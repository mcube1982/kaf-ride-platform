# KAF — Production Deployment & App Store Publishing Guide

This step-by-step guide walks you — even if it is your first time deploying a software platform — through taking **KAF** from your local computer to live production in **Accra, Ghana** and publishing both mobile apps on the **Google Play Store** and **Apple App Store**.

---

## Part 1: Deploying the Production Database (PostgreSQL + PostGIS)

For local development, KAF runs on built-in SQLite so you can start instantly. For live users in Accra, switch to managed **PostgreSQL 16 + PostGIS**:

1. Create a managed PostgreSQL database on **Neon**, **Supabase**, **Railway**, or **AWS RDS** (choose an EU-West or Africa-South region for lowest latency to Ghana, ~90–140 ms).
2. Enable the PostGIS extension and apply `backend/src/db/schema.postgres.sql`:
   ```bash
   psql "$DATABASE_URL" -f backend/src/db/schema.postgres.sql
   ```
3. Or run PostgreSQL + PostGIS + Redis locally anytime using Docker:
   ```bash
   docker compose up -d
   ```

---

## Part 2: Setting Up Live Ghana Integrations

### 2.1 Mobile Money & Card Payments (Paystack Ghana)
1. Register your Ghanaian business at [https://paystack.com/gh](https://paystack.com/gh) (requires Ghana Business Registration / RGD certificate, Ghana Card, and settlement bank/MoMo account).
2. Enable **Mobile Money (MTN, Telecel, AT)** and **Cards** in **GHS**.
3. Copy your Live Secret Key (`sk_live_...`) into `backend/.env`:
   ```env
   PAYMENT_PROVIDER=paystack
   PAYSTACK_SECRET_KEY=sk_live_your_key_here
   ```
4. In the Paystack Dashboard -> **Settings -> API Keys & Webhooks**, set your Webhook URL to:
   ```
   https://api.yourdomain.com/api/v1/payments/webhook/paystack
   ```

### 2.2 Ghana SMS OTP & SOS Alerts (Hubtel or Arkesel)
1. Create a developer account at **Hubtel** (`developers.hubtel.com`) or **Arkesel** and register the Sender ID `KAF`.
2. Add `SMS_PROVIDER=hubtel`, `HUBTEL_CLIENT_ID`, and `HUBTEL_CLIENT_SECRET` to `backend/.env`.

### 2.3 Google Maps API Keys (Native Android & iOS Maps)
1. Create a project in Google Cloud Console and enable **Maps SDK for Android**, **Maps SDK for iOS**, **Directions API**, and **Places API**.
2. Restrict your API keys to your bundle IDs (`com.kaf.passenger` and `com.kaf.rider`) and add them under `expo.android.config.googleMaps.apiKey` and `expo.ios.config.googleMapsApiKey` in both `app.json` files.

### 2.4 Push Notifications (Firebase Cloud Messaging / Expo Push)
1. Create a Firebase project at `console.firebase.google.com`.
2. Add Android apps (`com.kaf.passenger`, `com.kaf.rider`) -> download `google-services.json`.
3. Add iOS apps (`com.kaf.passenger`, `com.kaf.rider`) -> download `GoogleService-Info.plist`.
4. Add your FCM credentials to EAS (`eas credentials`) and `FCM_SERVER_KEY` to `backend/.env`.

---

## Part 3: Deploying the Backend API & Web Admin Dashboard

### 3.1 Deploy Backend (`backend/`) to Railway or Render
1. Push this repository to GitHub (make sure `.env` is NOT committed — `.gitignore` protects it).
2. Create a new Web Service on **Railway** or **Render**:
   - **Build Command:** `npm --prefix packages/shared install && npm --prefix packages/shared run build && npm --prefix backend install && npm --prefix backend run build`
   - **Start Command:** `npm --prefix backend start`
3. Configure Environment Variables:
   - `NODE_ENV=production`
   - `DB_CLIENT=postgres`
   - `DATABASE_URL=postgresql://...`
   - `JWT_SECRET=<generate a 64-char random string>`
   - `CORS_ORIGINS=https://admin.yourdomain.com`
   - `PAYMENT_PROVIDER=paystack`
   - `PAYSTACK_SECRET_KEY=sk_live_...`
4. Verify live health at `https://api.yourdomain.com/health`.

### 3.2 Deploy Admin & Support Dashboard (`admin-dashboard/`) to Vercel or Netlify
1. Connect your GitHub repo to **Vercel** or **Cloudflare Pages**.
2. Set Root Directory to `admin-dashboard` (or build shared first: `npm --prefix ../packages/shared install && npm --prefix ../packages/shared run build && npm install && npm run build`).
3. Set Environment Variable:
   - `VITE_API_URL=https://api.yourdomain.com`
4. Assign your custom domain (`https://admin.yourdomain.com`) with automatic HTTPS/SSL.

---

## Part 4: Building & Publishing on Google Play Store (Android)

We use **Expo Application Services (EAS Build)** so you can build official signed `.aab` (Android) and `.ipa` (iOS) packages right from Windows!

### Step 1 — Install EAS CLI & Log In
```powershell
npm.cmd install -g eas-cli
eas login
```

### Step 2 — Configure Production API URL
In both `mobile/passenger-app` and `mobile/rider-app`, create an `eas.json` file:
```json
{
  "cli": { "version": ">= 12.0.0" },
  "build": {
    "preview": {
      "distribution": "internal",
      "env": { "EXPO_PUBLIC_API_URL": "https://api.yourdomain.com" }
    },
    "production": {
      "autoIncrement": true,
      "env": { "EXPO_PUBLIC_API_URL": "https://api.yourdomain.com" }
    }
  }
}
```

### Step 3 — Build Signed Android App Bundles (`.aab`)
Run once inside `mobile/passenger-app`, and once inside `mobile/rider-app`:
```powershell
cd mobile/passenger-app
eas build:configure
eas build --platform android --profile production
```
Repeat for `mobile/rider-app`! EAS automatically generates and securely stores your Android Upload Keystore.

### Step 4 — Publish on Google Play Console
1. Register a **Google Play Developer Account** (`play.google.com/console`, one-time \$25 fee).
2. Create **two separate apps**:
   - **KAF — Accra Rides & Parcels** (`com.kaf.passenger`)
   - **KAF Rider — Partner App** (`com.kaf.rider`)
3. Prepare required store listing assets:
   - App Icon (`512 × 512 px` PNG), Feature Graphic (`1024 × 500 px`), at least 4 Phone Screenshots.
   - Hosted **Privacy Policy URL** (explaining GPS tracking, Ghana Card/DVLA KYC storage, and Mobile Money payments under Ghana's Data Protection Act 843).
   - **Data Safety & Location Declaration**: Explain clearly why background/foreground location is required (live motorbike dispatch & SOS safety).
4. Upload the `.aab` downloaded from EAS to **Internal Testing -> Closed Testing -> Production**, submit for review (typically 2–5 days).

---

## Part 5: Building & Publishing on Apple App Store (iOS)

### Step 1 — Enroll in Apple Developer Program
1. Enroll at [https://developer.apple.com/programs/](https://developer.apple.com/programs/) (\$99/year).
2. In **App Store Connect** (`appstoreconnect.apple.com`), register two Bundle IDs:
   - `com.kaf.passenger`
   - `com.kaf.rider`

### Step 2 — Build Signed iOS Packages (`.ipa`) from Windows via EAS Cloud
You do **not** need a Mac! EAS runs the Xcode build in the cloud:
```powershell
cd mobile/passenger-app
eas build --platform ios --profile production
```
Repeat inside `mobile/rider-app`.

### Step 3 — Submit to TestFlight & App Store Review
```powershell
eas submit --platform ios
```
1. Open App Store Connect -> Select your build -> Test internally with **TestFlight** on an iPhone.
2. Provide **App Review Demo Credentials** (use a dedicated non-admin Passenger account for KAF Passenger and a verified Rider account for KAF Rider so Apple reviewers can test booking and accepting trips!).
3. Clearly document location permission strings (`NSLocationWhenInUseUsageDescription`) and account deletion support (required by Apple Guidelines 5.1.1).
4. Submit for App Review (typically 1–3 days).

---

## Part 6: Ghana Operational Launch Checklist (Accra)

- [ ] Verify DVLA compliance & rider safety gear (2 DOT-certified helmets per motorbike + reflective KAF vest + branded weatherproof parcel box).
- [ ] Run a 2-week **Closed Beta** in one high-demand corridor (e.g. **Osu <-> Circle <-> Airport City <-> East Legon**) with 15–25 verified riders.
- [ ] Configure automated daily PostgreSQL backups and uptime monitoring (UptimeRobot / BetterStack on `/health`).
- [ ] Staff the KAF Support Dashboard during peak Accra hours (6:30 AM – 10:00 PM GMT) with dedicated Support Officers monitoring SOS & MoMo tickets.
