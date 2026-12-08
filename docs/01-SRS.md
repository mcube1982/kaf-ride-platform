# KAF — Software Requirements Specification (SRS)

**Project Name:** KAF Motorbike Transportation & Parcel Delivery Platform  
**Version:** 1.0.0  
**Launch Market:** Accra, Ghana (Currency: Ghana Cedis — `GHS`, Phone Prefix: `+233`)  
**Expansion Readiness:** Multi-region (Kumasi, Takoradi, Tamale) and Multi-country (West Africa & beyond)

---

## 1. Purpose & Executive Summary

KAF is a full-stack, real-time motorbike transportation and on-demand parcel delivery platform designed for urban mobility in **Accra, Ghana**. Accra experiences heavy road congestion along key corridors (Kwame Nkrumah Circle, Spintex Road, Madina–Legon, Kaneshie, Osu, and East Legon). Motorbikes provide fast, affordable point-to-point passenger transport and same-hour parcel delivery for individuals and small businesses.

Unlike informal street hailing, KAF introduces:
- **Verified independent riders** who own and register their own motorbikes (Ghana Card, DVLA license, roadworthy certificate, and insurance).
- **Transparent, upfront fare calculation in GHS** based on distance, estimated duration, and service type.
- **Flexible Ghana-native payments** supporting **Cash** and **Mobile Money (MTN MoMo, Telecel Cash, AT Money)** as well as debit/credit cards.
- **Built-in safety & emergency features**, including live trip sharing, helmet compliance checks, and an instant **SOS Emergency Panic Button** linked to KAF Operations and Ghana emergency numbers (`191` Police, `193` National Ambulance, `192` Fire Service).

---

## 2. Scope & System Components

The KAF platform consists of **four integrated applications** backed by a single unified API and database:

| Component | Target Users | Primary Platform |
|---|---|---|
| **KAF Passenger App** | Passengers & Parcel Senders | Android, iOS (and Web preview) |
| **KAF Rider App** | Independent Motorbike Owners / Riders | Android, iOS (and Web preview) |
| **KAF Admin & Support Dashboard** | Operations Admins & Customer Support Officers | Web Browser (Desktop / Tablet) |
| **KAF Backend API & Real-Time Engine** | Serves all apps, webhooks, dispatch & GPS | Cloud Server (Node.js + PostgreSQL/PostGIS) |

---

## 3. User Roles & Permissions (RBAC)

### 3.1 Passenger (`passenger`)
- Registers with full name, Ghana phone number (`+233`), email (optional), and password + OTP verification.
- Books **Passenger Rides** or **Parcel Deliveries**.
- Views real-time upfront fare estimates in **GHS**.
- Tracks matched rider in real time on a live map of Accra.
- Pays via **Cash** or **Mobile Money** (MTN MoMo, Telecel Cash, AT Money).
- Receives a **4-digit Delivery PIN** for parcel handoff verification.
- Views trip history, downloads receipts, rates & reviews riders, saves emergency contacts, triggers **SOS**, and opens support tickets.

### 3.2 Independent Motorbike Rider (`rider`)
- Registers account and submits **Motorbike & Identity Verification**:
  - Ghana Card Number & ID photo.
  - DVLA Rider's License number & photo.
  - Motorbike details (Make, Model, Year, Color, Plate Number e.g. `M-24-GR-4821`).
  - Motorbike Insurance & Roadworthy Certificate details.
  - Mobile Money payout account (MTN/Telecel/AT number).
- Cannot accept rides until verified (`APPROVED`) by an Admin.
- Toggles **Online / Offline** availability and streams live GPS coordinates.
- Receives real-time ride/parcel dispatch offers with pickup, drop-off, distance, and estimated GHS earnings.
- Updates trip progression: **Accept -> Arrived at Pickup -> Start Trip -> Complete Trip** (verifying Delivery PIN for parcels and confirming Cash collection when applicable).
- Tracks daily/weekly earnings, platform commission balance, wallet balance, payout requests, ratings, trip history, and triggers **SOS**.

### 3.3 Customer Support Officer (`support`)
- Logs into the Web Dashboard with scoped permissions.
- Monitors active trips and live Accra map (read-only on pricing/system config).
- Handles **Customer Support Tickets** (disputes, lost items, payment issues, rider behavior).
- Responds to and escalates **SOS Emergency Alerts**.
- Views passenger/rider profiles and trip receipts to resolve inquiries.

### 3.4 System Administrator (`admin`)
- Full system access across all operations:
  - Reviews and **Approves / Rejects / Suspends** independent rider verification applications (with mandatory audit reason).
  - Monitors real-time Accra fleet map, revenue KPIs, MoMo/Cash transaction logs, and rider payout approvals.
  - Configures **Regions, Currencies, and Dynamic Fare Rules** (enabling expansion to Kumasi, Takoradi, Lagos, etc. without code rewrites).
  - Manages user accounts (passengers, riders, support officers) and resolves SOS incidents.
  - Inspects system audit logs.

---

## 4. Functional Requirements

### 4.1 Authentication & Account Security (FR-01)
- **FR-01.1:** Support signup/login via Ghana phone number (`024...`, `054...`, `055...`, `020...`, `027...`, automatically normalized to E.164 `+233XXXXXXXXX`) and password.
- **FR-01.2:** Send 6-digit OTP verification codes via SMS (Hubtel/Arkesel adapter in production; logged & previewable in dev mode).
- **FR-01.3:** Issue signed JWT Access Tokens + Refresh Tokens with role-based access control middleware on every protected endpoint.
- **FR-01.4:** Hash passwords using industry-standard salted hashing (`bcryptjs`).

### 4.2 Passenger Ride Booking & Dispatch (FR-02)
- **FR-02.1:** Passenger selects pickup & drop-off using GPS auto-detect, Accra landmark search (e.g., *Kwame Nkrumah Circle*, *Osu Oxford Street*, *East Legon*, *Kotoka Airport*), or map tap.
- **FR-02.2:** System calculates road-adjusted distance (km), estimated duration (minutes), and transparent fare breakdown in **GHS**:
  - `Base Fare + (Distance km × Per-km Rate) + (Duration min × Per-min Rate)`, subject to `Minimum Fare` and active `Surge Multiplier`.
- **FR-02.3:** Dispatch engine finds the nearest **Online, Verified, Available** riders within expanding search radii (3 km -> 6 km -> 12 km) and pushes a real-time Socket.IO dispatch offer.
- **FR-02.4:** Riders can accept or decline; if declined or timed out, dispatch automatically routes to the next nearest eligible rider.
- **FR-02.5:** Trip state machine enforces valid transitions:
  `REQUESTED -> ACCEPTED -> ARRIVED -> IN_PROGRESS -> COMPLETED` (or `CANCELLED` before completion).

### 4.3 Parcel Delivery (FR-03)
- **FR-03.1:** Sender selects **Parcel Delivery** mode and provides:
  - Recipient Name & Phone Number (`+233...`).
  - Parcel Category / Size (`SMALL` envelope/keys, `MEDIUM` food/shoebox, `LARGE` backpack/box up to 15 kg).
  - Item description, fragile indicator, and optional pickup/drop-off instructions.
- **FR-03.2:** System applies the region's parcel surcharge and generates a unique **4-digit Delivery Confirmation PIN**.
- **FR-03.3:** Rider must enter the recipient's 4-digit PIN (or override via support) to mark a parcel delivery as `COMPLETED`, preventing misdelivery or fraud.

### 4.4 Real-Time GPS Tracking & Maps (FR-04)
- **FR-04.1:** Online riders transmit GPS coordinates (`lat`, `lng`, `heading`, `speed`) every 3–5 seconds over WebSockets (and REST fallback for weak mobile data).
- **FR-04.2:** Matched passengers see the rider's motorbike marker move live on the map toward pickup and along the trip route.
- **FR-04.3:** Admin & Support officers view all online riders, active trip polylines, and SOS alert markers live on the Accra Operations Map.

### 4.5 Payments — Cash & Mobile Money in GHS (FR-05)
- **FR-05.1:** All fares, wallets, commissions, and payouts use **Ghana Cedis (`GHS`)** (with multi-currency `currency_code` stored on every transaction for international expansion).
- **FR-05.2:** **Cash Payment:** Rider confirms cash received at trip completion. System records full fare and deducts KAF's platform commission (default 15%) from the rider's commission ledger.
- **FR-05.3:** **Mobile Money (MTN MoMo, Telecel Cash, AT Money):**
  - Passenger enters or confirms their MoMo phone number and selects network (`MTN`, `TELECEL`, `AIRTELTIGO`).
  - Backend initiates a MoMo prompt via the payment gateway (**Paystack Ghana / Hubtel MoMo** adapter; interactive sandbox simulator included for local testing).
  - Webhook / confirmation updates payment status (`PENDING -> PAID` or `FAILED`), credits **85%** net earnings to the rider's KAF Wallet, and records **15%** platform revenue.
- **FR-05.4:** Riders can request Mobile Money payouts from their KAF Wallet, approved by Admin.

### 4.6 Independent Rider Onboarding & Verification (FR-06)
- **FR-06.1:** Riders register their personally owned motorbike and upload verification details (Ghana Card, DVLA License, Bike Registration Plate, Insurance Policy, Roadworthy Certificate, Profile Photo).
- **FR-06.2:** Verification status lifecycle: `UNSUBMITTED -> PENDING -> APPROVED` or `REJECTED` (with rejection notes so rider can resubmit) or `SUSPENDED`.
- **FR-06.3:** Unverified riders are strictly blocked at the API level from going online or accepting trips.

### 4.7 Ratings, Reviews & Trip History (FR-07)
- **FR-07.1:** After trip completion, passengers rate riders (1–5 stars + quick tags like *Helmet Provided*, *Safe Riding*, *Polite* + comment) and riders rate passengers.
- **FR-07.2:** Average ratings automatically update on user profiles.
- **FR-07.3:** Full filterable trip history (All / Rides / Parcels) with itemized GHS receipts.

### 4.8 Notifications & In-Trip Chat (FR-08)
- **FR-08.1:** Real-time push & in-app notifications for: rider assigned, rider arrived, trip started, trip completed, payment confirmed, verification approved/rejected, SOS triggered, and support replies.
- **FR-08.2:** Real-time in-trip chat messages between assigned passenger and rider (no need to expose personal numbers unless calling).

### 4.9 Safety, Security & Emergency Features (FR-09)
- **FR-09.1:** One-tap **SOS Emergency Button** available during any active trip for both Passenger and Rider.
- **FR-09.2:** Triggering SOS immediately captures live GPS coordinates, trip ID, rider/passenger identity, and motorbike plate number, pushes a **CRITICAL RED ALERT** to the Admin/Support Dashboard in real time, and triggers emergency contact notifications.
- **FR-09.3:** Shareable live trip link (`share_token`) allowing family/friends to follow a trip.
- **FR-09.4:** Emergency quick-dial directory for Ghana: **Police (`191`)**, **National Ambulance (`193`)**, **Fire Service (`192`)**, and **KAF 24/7 Safety Desk**.

---

## 5. Non-Functional Requirements

| Category | Requirement |
|---|---|
| **Performance** | API P95 response time < 300 ms; real-time GPS broadcast latency < 1.5 seconds over 3G/4G mobile networks in Accra. |
| **Reliability & Low-Bandwidth** | Compact JSON payloads, WebSocket auto-reconnect with exponential backoff, graceful fallback to REST GPS updates on unstable MTN/Telecel data connections. |
| **Security** | HTTPS/TLS in production, bcrypt password hashing, signed JWT auth, strict RBAC, rate limiting, Helmet HTTP security headers, input validation with Zod, SQL parameterized queries (zero SQL injection), audit logging of all admin actions. |
| **Data Privacy** | Compliance with the **Ghana Data Protection Act, 2012 (Act 843)** — minimal PII exposure, masked Ghana Card display in non-verification views, explicit consent for GPS tracking. |
| **Scalability & Multi-Region** | Every trip, user, rider, and payment links to a `region_id` (default `accra-gh` in `GHS`). Expanding to Kumasi, Lagos (`NGN`), or Abidjan (`XOF`) requires adding a row to `regions`, not rewriting code. |
| **Maintainability** | Unified TypeScript monorepo sharing types, state machines, and fare calculation formulas across backend, mobile apps, and web dashboard. |
