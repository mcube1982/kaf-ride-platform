# KAF — Recommended Tech Stack & Rationale

This guide explains **every technology chosen for KAF** in plain, non-jargon language, why it is the best choice for Accra and future expansion, and how all parts fit together consistently.

---

## 1. Summary of Recommended Stack

| Layer | Chosen Technology | Simple Explanation |
|---|---|---|
| **Programming Language (Everywhere)** | **TypeScript** | JavaScript with strict safety checks. Using ONE language across Backend, Mobile Apps, and Web Admin means zero mismatch between database fields and app screens. |
| **Passenger & Rider Mobile Apps** | **React Native + Expo** | Builds genuine native **Android** and **iOS** apps from one shared codebase. Lets you test live on your real phone via Expo Go AND preview right in your web browser on Windows! |
| **Web Admin & Support Dashboard** | **React + Vite + Tailwind CSS** | Ultra-fast modern web app for Operations Admins and Support Officers, with live Accra maps and financial charts. |
| **Backend API** | **Node.js + Express + TypeScript** | Battle-tested server framework handling thousands of concurrent mobile connections with minimal memory. |
| **Real-Time Engine (GPS & Dispatch)** | **Socket.IO** | Keeps an open two-way live connection between riders, passengers, and admins so motorbike pins glide smoothly across the map and ride requests appear instantly. |
| **Primary Database (Production)** | **PostgreSQL + PostGIS** | The gold-standard relational database for financial accuracy (GHS payments/wallets) + built-in GPS/map distance queries (`PostGIS`). |
| **Local Dev Database** | **SQLite (Built into Node.js)** | Zero-install local database so you can launch and test the entire KAF platform on your computer in seconds without installing PostgreSQL first. |
| **Maps & GPS** | **Google Maps (Mobile Native) + Leaflet/OpenStreetMap (Web & Fallback)** | Accurate Accra street & landmark coverage, turn-by-turn routing, and zero cost for web dashboard maps. |
| **Ghana Mobile Money & Cards** | **Paystack Ghana / Hubtel MoMo** | Official Ghana payment gateways supporting **MTN MoMo, Telecel Cash, AT Money, and Visa/Mastercard** in `GHS`. Includes a built-in sandbox simulator for local testing. |
| **Push Notifications & SMS** | **Firebase Cloud Messaging (FCM) + Hubtel / Arkesel SMS** | Reliable push alerts on Android/iOS plus instant Ghana SMS delivery for OTP codes and SOS emergencies. |
| **Caching & Scaling (Production)** | **Redis** | Ultra-fast in-memory store for multi-server WebSocket scaling and live rider geolocation caching. |

---

## 2. Why React Native (Expo) Over Native Swift/Kotlin or Flutter?

| Criteria | React Native + Expo (Recommended) | Flutter | Separate Kotlin + Swift |
|---|---|---|---|
| **Single Language with Backend & Web Admin** | **Yes (100% TypeScript)** | No (Dart + TypeScript) | No (3 languages) |
| **Android & iOS from One Codebase** | Yes | Yes | No (2x cost) |
| **Build iOS App Store `.ipa` from Windows** | **Yes (via Expo EAS Cloud)** | Needs Mac / CI | Needs Mac |
| **Test on Your Phone Immediately** | **Yes (Scan QR in Expo Go)** | Needs USB + SDK | Needs Xcode + Studio |
| **Ghana / African Developer Talent Pool** | Very Large (JS/TS) | Growing | Smaller & expensive |
| **Shared Types with Backend** | **Automatic (`packages/shared`)** | Manual duplication | Manual duplication |

> **Architect's Note:** Because you explicitly requested **consistency across the database, backend, and mobile applications**, using a **TypeScript Monorepo** (`packages/shared` imported directly by `backend`, `mobile/passenger-app`, `mobile/rider-app`, and `admin-dashboard`) guarantees that a trip status, fare formula, or Mobile Money enum can never drift out of sync!

---

## 3. Why PostgreSQL (+ PostGIS) Over MongoDB?

Motorbike ride-hailing is **heavily relational and financial**:
- Every **Trip** links to a **Passenger**, a **Rider**, a **Motorbike**, a **Region**, a **Payment**, **Wallet Ledger Entries**, **Ratings**, and possibly an **SOS Alert** or **Support Ticket**.
- Financial balances (GHS wallet credits, 15% commission deductions, cash reconciliation, rider payouts) **must** use strict **ACID transactions** so money is never lost or double-credited.
- **PostGIS** adds native spatial math directly inside PostgreSQL, letting the dispatch engine find the 10 nearest riders within 3 km in milliseconds.

---

## 4. Ghana-Specific Payment Gateway Recommendation

For launching KAF in Accra, **Paystack Ghana** and **Hubtel** are the two strongest production options:

1. **Paystack Ghana (Recommended Primary):**
   - Clean REST API + webhook verification.
   - Native support for **MTN Mobile Money, Telecel Cash (formerly Vodafone Cash), AT Money (AirtelTigo)**, and Visa/Mastercard in **GHS**.
   - Built-in **Transfers API** for automated payouts to independent riders' MoMo wallets!
   - Also operates in Nigeria, Kenya, South Africa, and Côte d'Ivoire — making KAF's **international expansion** seamless!
2. **Hubtel (Recommended Ghana Backup / SMS Partner):**
   - Deep local Ghanaian merchant adoption, USSD & MoMo prompts, and highly reliable Ghana SMS delivery for OTPs.

In KAF's backend (`backend/src/services/paymentProvider.ts`), we implement a clean **Payment Provider Interface** with:
- **`sandbox` mode (default locally):** Lets you test complete MTN/Telecel/AT Mobile Money prompts, approvals, failures, and wallet splits right on your laptop without needing live API keys.
- **`paystack` mode (production):** Ready to switch on simply by adding `PAYSTACK_SECRET_KEY` in `.env`.
