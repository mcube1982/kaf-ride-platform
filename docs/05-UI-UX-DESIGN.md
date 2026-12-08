# KAF — UI/UX Design System & Application Navigation

---

## 1. Brand Identity & Color System (Accra-Inspired Mobility Design)

KAF is designed for **bright outdoor daylight readability** (critical for riders and passengers in Accra sunlight), clear safety hierarchy, and instant visual feedback:

| Token | Hex | Usage |
|---|---|---|
| **KAF Gold (Primary)** | `#F59E0B` | Primary CTAs ("Book KAF Bike", "Accept Ride"), brand mark, active pins |
| **Deep Obsidian (Ink / Dark Surface)** | `#0F172A` | Headers, dark map cards, Rider cockpit theme, Admin sidebar |
| **Slate Surface** | `#1E293B` | Secondary dark panels, elevated status cards |
| **Clean Canvas (Light)** | `#F8FAFC` | Passenger forms, trip receipts, dashboard content background |
| **Emerald Go (Success)** | `#10B981` | Online status, Verified Rider badge, Completed trips, MoMo Paid |
| **Safety Red (SOS / Alert)** | `#EF4444` | SOS Panic Button, emergency banners, verification rejection |
| **Amber Parcel (Delivery Accent)** | `#D97706` | Parcel Delivery badges, 4-digit Delivery PIN highlight |
| **MTN MoMo Yellow / Telecel Red / AT Blue** | `#FFCC00` / `#E60000` / `#0066CC` | Instant network recognition on Mobile Money payment selector |

### Typography & Touch Ergonomics
- **Font Family:** `Inter` / System Sans (clean geometric numerals for `GH₵` fares and ETA countdowns).
- **Minimum Touch Target:** `48 × 48 px` (especially critical in the **Rider App**, where riders may wear gloves or tap quickly while safely parked).
- **Thumb-Zone Primary Actions:** All primary buttons ("Request Ride", "Accept Job", "Arrived", "Complete Trip") live at the bottom sheet within effortless one-thumb reach.

---

## 2. Passenger Mobile App — Navigation & Screen Map

```mermaid
flowchart TD
    AUTH["Auth Stack\nLogin (+233 Phone) • Register • OTP Verify"] --> TABS["Main Bottom Tabs"]

    TABS --> HOME["Tab 1: Home / Book\n• Live Accra Map\n• Mode Toggle: Ride vs Parcel\n• Pickup & Dropoff Landmark Picker\n• Upfront GHS Fare Breakdown\n• Payment Selector (Cash / MTN / Telecel / AT)\n• Active Trip Tracker + Live Rider GPS\n• In-Trip Chat • Share Link • SOS Button\n• MoMo Prompt Simulator • Rate Rider Modal"]

    TABS --> TRIPS["Tab 2: My Trips\n• Filter: All / Rides / Parcels\n• Live Status Badges & 4-Digit Parcel PIN\n• Itemized GHS Receipt View\n• Rate Completed Trip"]

    TABS --> SUPPORT["Tab 3: Safety & Support\n• Emergency Quick-Dial (191 / 193 / 192)\n• Emergency Contact Setup\n• Open Support Ticket & Live Replies"]

    TABS --> PROFILE["Tab 4: Account\n• Profile & Verified Phone\n• Notification Inbox\n• Sign Out"]
```

---

## 3. Rider Mobile App — Navigation & Screen Map

```mermaid
flowchart TD
    RAUTH["Rider Auth\nLogin • Register as Independent Rider"] --> RTABS["Rider Bottom Tabs"]

    RTABS --> COCKPIT["Tab 1: Cockpit (Home)\n• Verification Status Banner\n• Large Online / Offline Toggle\n• Live Accra Map + Simulated/Device GPS\n• Incoming Dispatch Offer Card (Fare, km, Accept/Decline)\n• Active Job Stepper:\n  Arrived -> Start Trip -> Enter Parcel PIN -> Complete\n• Confirm Cash / MoMo Status\n• In-Trip Chat & SOS Panic Button"]

    RTABS --> WALLET["Tab 2: Earnings & Wallet\n• Today & Lifetime Earnings (GH₵)\n• Available Wallet Balance\n• Cash Commission Owed\n• Request MoMo Payout\n• Ledger & Payout History"]

    RTABS --> VERIFY["Tab 3: My Bike & KYC\n• Register Owned Motorbike (Plate, Make, Model, Insurance, Roadworthy)\n• Submit Ghana Card & DVLA License\n• Payout MoMo Account\n• Live Verification Status"]

    RTABS --> RHIST["Tab 4: Trips & Support\n• Completed Rides & Parcels\n• Rider Ratings Summary\n• Support Tickets & Safety"]
```

---

## 4. Web Administration & Support Dashboard — Navigation Map

```mermaid
flowchart LR
    LOGIN["Staff Login\n(Admin or Support Officer)"] --> SHELL["Dashboard Layout\nLeft Sidebar + Top Status Bar + Live SOS Red Alert Banner"]

    SHELL --> OV["Overview & KPIs\nRevenue (GH₵), Trips, Riders, MoMo vs Cash Charts"]
    SHELL --> MAP["Live Accra Map\nOnline Bikes, Active Routes, SOS Markers"]
    SHELL --> VER["Rider Verification\nApprove/Reject Ghana Card, DVLA & Bikes (Admin)"]
    SHELL --> TR["Trips & Parcels\nLive Monitor, Receipts, Intervene/Cancel"]
    SHELL --> PAY["Payments & Payouts\nMoMo Logs, Cash Ledger, Approve Rider Payouts"]
    SHELL --> SOS["SOS Safety Center\nReal-time Panic Alerts, GPS, Bike Plate, Resolve"]
    SHELL --> SUP["Support Desk\nTickets Queue, Reply Thread, Resolve"]
    SHELL --> USR["Users & Regions\nManage Users + Configure Accra/Kumasi/Global GHS Fares (Admin)"]
```

---

## 5. UX Considerations Specific to Accra, Ghana

1. **Landmark-First Address Selection:** Many Accra locations rely on well-known junctions and landmarks (*Circle Overhead, Osu Oxford Street, East Legon A&C Mall, Madina Zongo Junction, Makola, Airport City*) rather than house numbers. KAF provides instant searchable Accra landmarks alongside raw GPS coordinates and free-text notes (e.g., *"Beside the blue pharmacy gate"*).
2. **Low-Data Friendly:** Lightweight vector icons, crisp status badges, and fast map tiles reduce data cost on prepaid MTN/Telecel bundles.
3. **Clear Parcel Handoff Trust:** Displaying the **4-digit Delivery PIN** prominently to the sender (to share with the recipient) and requiring the rider to enter it before completion eliminates parcel disputes.
4. **Visible Motorbike Plate & Helmet Assurance:** Once matched, passengers immediately see the rider's name, rating, verified badge, bike color/model, and Ghana plate number (e.g. `M-24-GR-4821`).
