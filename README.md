# KAF — Motorbike Transportation & Parcel Delivery Platform (Accra, Ghana)

**KAF** is a complete, full-stack, real-time motorbike ride-hailing and on-demand parcel delivery platform engineered for **Accra, Ghana** (currency: **Ghana Cedis — `GH₵` / `GHS`**, phone format: **`+233`**), with multi-region and multi-country expansion built into the core database.

---

## What Is Included in This Platform

| Component | Folder | Technology | Port (Local) |
|---|---|---|---|
| **Shared Core Package** | `packages/shared/` | TypeScript (types, Accra landmarks, `+233` phone helper, `GHS` fare engine) | — |
| **Backend API & Real-Time Engine** | `backend/` | Node.js, Express, Socket.IO, JWT, bcrypt, Zod, PostgreSQL+PostGIS / Built-in SQLite | `http://localhost:4000` |
| **Web Admin & Support Dashboard** | `admin-dashboard/` | React, TypeScript, Vite, Leaflet Live Accra Map, Socket.IO | `http://localhost:5173` |
| **KAF Passenger Mobile App** | `mobile/passenger-app/` | React Native + Expo (Android, iOS, and Web Preview) | `http://localhost:8081` |
| **KAF Rider Mobile App** | `mobile/rider-app/` | React Native + Expo (Android, iOS, and Web Preview) | `http://localhost:8082` |
| **Engineering & Launch Docs** | `docs/` | SRS, System Architecture, Tech Stack, Database ERD, UI/UX, Store Publishing | — |

### Key Capabilities Built & Ready to Test
- **Passenger Rides & Parcel Delivery**: Upfront `GH₵` fare calculation, Accra landmark picker (Circle, Osu, East Legon, Airport City, Madina, Makola, Kaneshie, Spintex, Legon, etc.), parcel sizes (`SMALL`/`MEDIUM`/`LARGE`), fragile flag, and mandatory **4-digit Recipient Delivery PIN**.
- **Independent Motorbike Rider Onboarding & Verification**: Riders register their personally owned motorbikes (Make, Model, Year, Color, Ghana Plate Number e.g. `M-24-GR-4821`, Insurance, Roadworthy Certificate), Ghana Card, DVLA License, and MoMo payout number. Unverified riders are blocked from going online until an Admin approves them.
- **Real-Time GPS Tracking & Smart Dispatch**: Live Socket.IO motorbike GPS streaming from Rider -> Passenger & Admin Accra Operations Map, nearest-rider dispatch matching, and real-time in-trip chat.
- **Ghana Payments (`GHS`)**: Full support for **Cash** and **Mobile Money (MTN MoMo, Telecel Cash, AT Money)** + Card, with an interactive local Sandbox MoMo prompt simulator and production **Paystack Ghana** adapter, 85%/15% rider/platform commission ledger, and rider MoMo payout withdrawals.
- **Safety & Emergency (SOS)**: One-tap SOS Panic Button broadcasting live GPS + bike plate to Admin/Support Operations, emergency contact SMS alerts, shareable live trip tracking links, and Ghana emergency numbers (`191` Police, `193` Ambulance, `192` Fire).
- **4 Role-Based Portals**: `passenger`, `rider`, `support` (Customer Support Officers), and `admin` (System Administrators) with strict JWT + RBAC security and audit logging.

---

## Complete Project Folder Structure

```text
kAf RIdE/
├── README.md                                  # This guide (setup & launch instructions)
├── package.json                               # Root convenience scripts
├── docker-compose.yml                         # Production-mirror PostgreSQL+PostGIS & Redis
├── docs/
│   ├── 01-SRS.md                              # Stage 1: Software Requirements Specification
│   ├── 02-SYSTEM-ARCHITECTURE.md              # Stage 2: System & Real-Time Architecture
│   ├── 03-TECH-STACK.md                       # Stage 3: Languages, Frameworks & DB Rationale
│   ├── 04-DATABASE-DESIGN.md                  # Stage 4: 17-Table Relational Database & ERD
│   ├── 05-UI-UX-DESIGN.md                     # Stage 5: UI/UX Brand System & Screen Maps
│   └── 06-DEPLOYMENT-AND-STORE-PUBLISHING.md  # Stage 13: Cloud Deploy + Google Play & App Store
├── packages/shared/                           # Shared TypeScript contracts, Accra landmarks & GHS fare math
├── backend/
│   ├── .env.example                           # Environment variables template
│   ├── src/
│   │   ├── app.ts & server.ts                 # Express API + Socket.IO real-time bootstrap
│   │   ├── db/                                # schema.postgres.sql, schema.sqlite.sql, database.ts, seed.ts
│   │   ├── middleware/auth.ts                 # JWT verification & 4-role RBAC
│   │   ├── services/                          # realtime.ts, paymentProvider.ts, notifications.ts, audit.ts
│   │   └── routes/                            # auth, regions, riders, trips, payments, safety, support, notifications, admin
│   └── tests/api.test.ts                      # Automated end-to-end API & WebSocket test suite
├── admin-dashboard/                           # React + Vite Admin & Customer Support Dashboard
└── mobile/
    ├── passenger-app/                         # Expo React Native Passenger App (Android / iOS / Web)
    └── rider-app/                             # Expo React Native Rider App (Android / iOS / Web)
```

---

## Prerequisites

- **Node.js 22.5+ (or Node 25)** installed (`node -v`).
- **No database setup required for local launch!** KAF automatically initializes and seeds a local SQLite database (`backend/data/kaf.sqlite`) on first start. (To use PostgreSQL + PostGIS instead, see [Production Database Setup](#optional-running-with-postgresql--postgis).)

> **Windows PowerShell Tip:** If PowerShell says *"running scripts is disabled on this system"* when you type `npm`, simply use **`npm.cmd`** instead of `npm` (or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once). All Windows commands below use `npm.cmd` so they work immediately.

---

## Step-by-Step Installation

Open a terminal inside the `kAf RIdE` folder and run these commands in order:

```powershell
# 1. Install and build the shared TypeScript package (required first!)
npm.cmd --prefix packages/shared install
npm.cmd --prefix packages/shared run build

# 2. Install Backend API dependencies
npm.cmd --prefix backend install

# 3. Install Web Admin & Support Dashboard dependencies
npm.cmd --prefix admin-dashboard install

# 4. Install Passenger Mobile App dependencies
npm.cmd --prefix mobile/passenger-app install

# 5. Install Rider Mobile App dependencies
npm.cmd --prefix mobile/rider-app install
```

*(Optional)* Copy `backend/.env.example` to `backend/.env` if you want to customize ports, JWT secrets, or add Paystack / Hubtel API keys. If you skip this, KAF runs cleanly with built-in safe development defaults!

---

## How to Launch the Entire KAF Platform

To experience real-time ride booking, live GPS tracking, dispatch, MoMo payments, and Admin monitoring side-by-side, open **4 separate terminal tabs** in the `kAf RIdE` directory:

### Terminal 1 — Start the Backend API & Real-Time Engine (Start This First!)
```powershell
npm.cmd --prefix backend run dev
```
- Wait until you see: `KAF Motorbike & Parcel Platform — Backend API Ready`
- Health check: open [http://localhost:4000/health](http://localhost:4000/health) in your browser.
- The database is automatically created and pre-seeded with Accra regions, demo users, verified bikes, and sample trips.

### Terminal 2 — Launch the Web Admin & Customer Support Dashboard
```powershell
npm.cmd --prefix admin-dashboard run dev
```
- Open **[http://localhost:5173](http://localhost:5173)** in Chrome or Edge.

### Terminal 3 — Launch the KAF Passenger Mobile App
- **Option A — Preview directly in your web browser (fastest on Windows):**
  ```powershell
  npm.cmd --prefix mobile/passenger-app run web
  ```
  Open **[http://localhost:8081](http://localhost:8081)** in your browser.
- **Option B — Test live on your real Android or iPhone:**
  1. Install the free **Expo Go** app from Google Play Store or Apple App Store.
  2. Run:
     ```powershell
     npm.cmd --prefix mobile/passenger-app run start
     ```
  3. Scan the QR code with Expo Go.
  4. On the KAF login screen, tap **API Server** and replace `localhost` with your computer's Wi-Fi IP address (find it with `ipconfig`, e.g. `http://192.168.1.50:4000`).

### Terminal 4 — Launch the KAF Rider Mobile App
- **Option A — Preview directly in your web browser:**
  ```powershell
  npm.cmd --prefix mobile/rider-app run web
  ```
  Open **[http://localhost:8082](http://localhost:8082)** in your browser.
- **Option B — Test live on your real Android or iPhone:**
  ```powershell
  npm.cmd --prefix mobile/rider-app run start
  ```
  Scan the QR code in Expo Go and set the API Server to your computer's LAN IP.

---
npm.cmd --prefix mobile/rider-app run start
## Pre-Seeded Accra Demo Accounts

All demo accounts share the same password: **`KafPass123!`**

| Role | Name | Phone / Email | Where to Sign In | Notes |
|---|---|---|---|---|
| **Administrator** | Kwame Mensah | `admin@kaf.gh` or `0240000001` | Admin Dashboard (`:5173`) | Full control: approve KYC, payouts, pricing, SOS |
| **Support Officer** | Abena Boateng | `support@kaf.gh` or `0240000002` | Admin Dashboard (`:5173`) | Live map, SOS response, Support Desk tickets |
| **Passenger** | Ama Osei | `0241111111` | Passenger App (`:8081`) | Has trip history & emergency contact |
| **Verified Rider #1** | Yaw Asante | `0242222222` | Rider App (`:8082`) | **Approved**, Honda Ace `M-24-GR-4821`, Online at Circle |
| **Verified Rider #2** | Kofi Adjei | `0543333333` | Rider App (`:8082`) | **Approved**, Bajaj Boxer `M-23-GR-8194`, Online at Osu |
| **Pending KYC Rider** | Nii Lamptey | `0554444444` | Rider App (`:8082`) | **Pending**, Royal 150 `M-25-GR-1029` — test Admin approval! |

---

## Live End-to-End Walkthrough (Try This Right Now!)

1. Open **Admin Dashboard** (`:5173`), **Passenger App** (`:8081`), and **Rider App** (`:8082`) side-by-side.
2. In **Passenger App**, sign in as **Ama Osei (`0241111111`)**, pick **Kwame Nkrumah Circle -> Osu Oxford Street**, select **MTN MoMo**, and tap **Request KAF Motorbike**.
3. Watch the ride offer pop up instantaneously in **Rider App** (signed in as **Yaw Asante `0242222222`**)! Tap **Accept Job**.
4. Tap **Broadcast Live GPS Step** in the Rider App and watch Yaw's motorbike pin move live on BOTH Ama's Passenger map and the Admin Dashboard's Live Accra Map!
5. Send a chat message between Passenger and Rider, progress the trip (`Arrived -> Start Ride -> Complete`), and in the Passenger App tap **Pay via MTN MoMo -> Approve MoMo Prompt** to watch Yaw's wallet balance increase by 85%!
6. Switch to **Send a Parcel** mode to test the **4-digit Recipient Delivery PIN** verification!
7. Tap **SOS** in either mobile app and watch the pulsing red emergency alert immediately flash across the Admin & Support Dashboard!
8. In the Admin Dashboard -> **Rider Verification**, approve **Nii Lamptey** (`M-25-GR-1029`) so he can immediately go online in the Rider App.

---

## Running Automated Tests & Production Builds

```powershell
# Run the complete Backend API + Real-Time WebSocket + Payment + Security test suite
npm.cmd --prefix backend test

# Type-check & compile Backend for production
npm.cmd --prefix backend run build

# Type-check & build Admin Dashboard for production
npm.cmd --prefix admin-dashboard run build

# Type-check both Mobile Apps
npm.cmd --prefix mobile/passenger-app run typecheck
npm.cmd --prefix mobile/rider-app run typecheck
```

---

## Optional: Running with PostgreSQL + PostGIS (Production Database)

When you have Docker Desktop installed and want to test against real PostgreSQL 16 + PostGIS:
```powershell
docker compose up -d
```
Then create `backend/.env` with:
```env
DB_CLIENT=postgres
DATABASE_URL=postgresql://kaf_user:kaf_secure_password_change_me@localhost:5432/kaf_db
```
And restart the backend (`npm.cmd --prefix backend run dev`).

---

## Troubleshooting Common Issues

| Problem | Quick Fix |
|---|---|
| `npm.ps1 cannot be loaded because running scripts is disabled` | Use `npm.cmd` instead of `npm` in PowerShell, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
| `EADDRINUSE: address already in use :::4000` | Another copy of the backend is already running on port 4000. Stop the old terminal or change `PORT=4001` in `backend/.env`. |
| Mobile phone (Expo Go) cannot connect to `localhost:4000` | Your phone's `localhost` is the phone itself! Tap **API Server** on the KAF mobile login screen and enter `http://<YOUR-PC-WIFI-IP>:4000` (ensure phone & PC are on the same Wi-Fi). |
| Rider cannot toggle **Go Online** | Independent riders must first submit Ghana Card, DVLA License, and Motorbike details in **Bike & KYC**, and an Admin must click **Approve** in the Admin Dashboard. |

---

## Next Steps — Cloud Deployment & App Store Publishing

### One-Click Cloud Deployment (GitHub -> Render.com)
This repository already includes `Dockerfile`, `render.yaml`, `admin-dashboard/vercel.json`, and Expo `eas.json` files:

1. Create a new empty repository on [GitHub](https://github.com/new) (e.g. `kaf-ride-platform`).
2. Push your local code from PowerShell:
   ```powershell
   cd "C:\Users\OMNIBOOK\Desktop\kAf RIdE"
   git remote add origin https://github.com/<YOUR-USERNAME>/kaf-ride-platform.git
   git push -u origin main
   ```
3. Go to [https://dashboard.render.com](https://dashboard.render.com) -> **New +** -> **Blueprint** -> connect your GitHub repo -> click **Apply**. Render automatically creates your **PostgreSQL database**, **KAF Backend API (HTTPS)**, and **KAF Admin & Support Dashboard**!
4. Follow [docs/06-DEPLOYMENT-AND-STORE-PUBLISHING.md](docs/06-DEPLOYMENT-AND-STORE-PUBLISHING.md) to switch on live **Paystack Ghana MoMo**, **Hubtel SMS**, **Google Maps**, and publish **KAF Passenger** and **KAF Rider** to **Google Play Store** and **Apple App Store**.

