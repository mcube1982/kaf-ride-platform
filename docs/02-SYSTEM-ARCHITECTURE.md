# KAF — System Architecture Design

**Architecture Style:** Modular Monolith API + Real-Time Event Engine (Microservices-Ready)  
**Primary Region:** Accra, Ghana (`accra-gh`, `GHS`, `Africa/Accra` UTC+0)

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        P["KAF Passenger App\n(React Native / Expo\nAndroid • iOS • Web)"]
        R["KAF Rider App\n(React Native / Expo\nAndroid • iOS • Web)"]
        A["KAF Admin & Support Dashboard\n(React + Vite + Tailwind\nWeb Browser)"]
    end

    subgraph Edge["Security & Gateway Layer"]
        GW["HTTPS / Reverse Proxy\n(Nginx / Cloudflare / Railway)\nTLS • Rate Limiting • CORS • Helmet"]
    end

    subgraph Core["KAF Backend Core (Node.js + TypeScript)"]
        API["REST API (Express v5)\n/api/v1/*"]
        WS["Real-Time Engine (Socket.IO)\nGPS Stream • Dispatch • Chat • SOS"]
        DISP["Dispatch & Matching Service\nRadius Search • ETA • Fare Engine"]
        PAY["Payment & Wallet Ledger\nCash • MoMo Reconciliation • Splits"]
        VER["Rider Verification & Safety\nKYC Docs • SOS Alerts • Audit Log"]
    end

    subgraph Data["Data & State Layer"]
        DB[("Primary Database\nProduction: PostgreSQL + PostGIS\nLocal Dev: Built-in SQLite")]
        REDIS[("Redis (Production Scale)\nSocket.IO Adapter • Geo Cache • Queues")]
    end

    subgraph External["Ghana & Global External Integrations"]
        MOMO["Paystack Ghana / Hubtel\n(MTN MoMo • Telecel • AT Money • Cards)"]
        MAPS["Google Maps / OpenStreetMap\n(Geocoding • Routing • Map Tiles)"]
        FCM["Firebase Cloud Messaging (FCM)\n& Expo Push Notifications"]
        SMS["Hubtel / Arkesel SMS\n(OTP & SOS Emergency Alerts)"]
        OBJ["Cloud Object Storage (S3 / R2)\n(Ghana Card • DVLA • Bike Photos)"]
    end

    P <-->|REST + WSS| GW
    R <-->|REST + WSS| GW
    A <-->|REST + WSS| GW

    GW --> API
    GW --> WS

    API --> DISP
    API --> PAY
    API --> VER
    WS --> DISP
    WS --> VER

    DISP --> DB
    PAY --> DB
    VER --> DB
    WS -.->|Pub/Sub at Scale| REDIS

    PAY <-->|Initiate & Webhooks| MOMO
    P -.->|Maps| MAPS
    R -.->|Maps| MAPS
    A -.->|Maps| MAPS
    VER -->|Push| FCM
    API -->|OTP & Alerts| SMS
    VER -->|KYC Docs| OBJ
```

---

## 2. Real-Time Ride & Parcel Dispatch Flow

```mermaid
sequenceDiagram
    participant P as Passenger App
    participant API as KAF Backend & Socket.IO
    participant DB as Database
    participant R as Nearest Verified Rider App
    participant PAY as MoMo / Cash Engine

    P->>API: POST /api/v1/trips/estimate (pickup, dropoff, serviceType)
    API-->>P: Fare in GHS, distance (km), ETA (min)
    P->>API: POST /api/v1/trips (ride or parcel details + paymentMethod)
    API->>DB: Insert trip (status=REQUESTED, parcel_pin if parcel)
    API->>DB: Query nearest online, verified, free riders
    API-->>R: Socket event "dispatch:new_offer" (pickup, fare, distance)
    R->>API: POST /api/v1/trips/:id/accept
    API->>DB: Atomic lock: status=ACCEPTED, rider_id=R
    API-->>P: Socket event "trip:updated" (Rider details, bike plate, live GPS)
    loop Every 3-5 seconds
        R->>API: Socket "rider:location_update" (lat, lng, heading)
        API-->>P: Socket "rider:location" (live marker update)
        API-->>A: Socket "admin:rider_location" (Accra live map)
    end
    R->>API: POST /api/v1/trips/:id/status (ARRIVED -> IN_PROGRESS -> COMPLETED + PIN)
    API->>PAY: Trigger MoMo STK Push (or mark Cash collected)
    PAY->>DB: Record payment + 85% Rider Wallet / 15% KAF Commission
    API-->>P: Socket "trip:completed" + Receipt
    API-->>R: Socket "trip:completed" + Earnings credited
```

---

## 3. Why Modular Monolith First (and How It Scales)

For a startup launching in **Accra** and scaling across **Ghana and West Africa**, starting with a **cleanly modularized monolith** is far superior to premature microservices:

1. **Zero distributed-transaction bugs** when locking a rider to a trip or crediting a Mobile Money wallet.
2. **Fast development & low cloud costs** (a single backend instance + managed PostgreSQL can comfortably handle **5,000+ concurrent riders and 50,000+ trips/day**).
3. **Clean module boundaries** (`auth`, `riders`, `trips`, `payments`, `safety`, `support`, `admin`, `regions`) mean that when KAF grows to multiple countries, high-volume modules like **Real-Time GPS Tracking** or **Dispatch** can be extracted into independent services without rewriting business logic.

---

## 4. Multi-Region & International Expansion Design

Every core entity carries a `region_id`:
- **Launch Seed:** `accra-gh` (Greater Accra, Ghana, `GHS`, `+233`, default center `5.6037, -0.1870`).
- **Pre-configured Ghana Expansion:** `kumasi-gh` (Ashanti Region), `takoradi-gh` (Western Region).
- **Future International Expansion:** Adding `lagos-ng` (`NGN`, `+234`) or `abidjan-ci` (`XOF`, `+225`) is a single Admin Dashboard action — fare tables, currency symbols, commission percentages, surge multipliers, and emergency numbers are all database-driven!

---

## 5. Dual-Database Strategy (Production vs. Local Development)

To make KAF both **enterprise-grade in production** and **effortless to run on a developer laptop**:
- **Production (`DB_CLIENT=postgres`):** Connects to **PostgreSQL 16 + PostGIS** using connection pooling (`pg`), spatial indexes (`GIST`), and transactional ACID guarantees.
- **Zero-Setup Local Development (`DB_CLIENT=sqlite`, default when `DATABASE_URL` is unset):** Uses Node.js's built-in `node:sqlite` engine with an identical schema — no Docker or PostgreSQL installation needed just to run, explore, and test the entire platform locally!

---

## 6. Security Architecture

| Layer | Control Implemented in KAF |
|---|---|
| **Transport** | HTTPS/TLS 1.3 + WSS in production; `helmet` security headers; strict CORS origin allowlist. |
| **Authentication** | Phone normalization (`+233`), OTP verification, `bcryptjs` salted password hashes (cost 10), signed JWT access tokens with expiry. |
| **Authorization (RBAC)** | Every endpoint enforces role middleware (`passenger`, `rider`, `support`, `admin`) plus resource ownership checks (a passenger can only view/cancel their own trips; unverified riders cannot go online). |
| **Input Validation** | Strict `zod` schemas validate every request body and query parameter before touching the database. |
| **Abuse Protection** | Express rate limiting on auth, OTP, and booking routes; atomic trip-acceptance check prevents double-booking a rider. |
| **Payment Integrity** | Idempotent payment references, server-side GHS fare calculation (client cannot tamper with fares), webhook HMAC signature verification (Paystack/Hubtel), immutable ledger entries. |
| **Auditability** | Every sensitive Admin/Support action (rider approval/rejection, user suspension, SOS resolution, fare update) writes to `audit_logs`. |
