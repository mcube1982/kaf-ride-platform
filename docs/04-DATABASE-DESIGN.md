# KAF — Database Design & Entity-Relationship Specification

**Production Engine:** PostgreSQL 16 + PostGIS  
**Local Dev Engine:** Built-in SQLite (`node:sqlite`, zero install)  
**DDL Files:**  
- PostgreSQL + PostGIS schema: `backend/src/db/schema.postgres.sql`  
- SQLite local dev schema: `backend/src/db/schema.sqlite.sql`

---

## 1. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    REGIONS ||--o{ USERS : "operates_in"
    REGIONS ||--o{ TRIPS : "prices_and_routes"

    USERS ||--o| RIDER_PROFILES : "has_rider_profile"
    USERS ||--o{ MOTORBIKES : "owns"
    USERS ||--o{ TRIPS : "requests_as_passenger"
    USERS ||--o{ TRIPS : "fulfills_as_rider"
    USERS ||--o{ PAYMENTS : "pays_or_receives"
    USERS ||--o{ WALLET_TRANSACTIONS : "ledger_entries"
    USERS ||--o{ PAYOUT_REQUESTS : "requests_payout"
    USERS ||--o{ RATINGS : "gives_or_receives"
    USERS ||--o{ NOTIFICATIONS : "receives"
    USERS ||--o{ SOS_ALERTS : "triggers"
    USERS ||--o{ SUPPORT_TICKETS : "opens_or_handles"
    USERS ||--o{ AUDIT_LOGS : "performs"

    MOTORBIKES ||--o{ TRIPS : "assigned_to"
    TRIPS ||--o{ TRIP_LOCATION_LOGS : "records_gps"
    TRIPS ||--o{ PAYMENTS : "settled_by"
    TRIPS ||--o{ RATINGS : "rated_on"
    TRIPS ||--o{ TRIP_MESSAGES : "has_chat"
    TRIPS ||--o{ SOS_ALERTS : "escalated_from"
    TRIPS ||--o{ SUPPORT_TICKETS : "disputed_in"
    SUPPORT_TICKETS ||--o{ SUPPORT_TICKET_REPLIES : "has_replies"
```

---

## 2. Complete Table Reference (17 Tables)

### 2.1 `regions` (Multi-Region & International Expansion)
Stores city/region pricing, currency, and emergency numbers so KAF launches in **Accra (GHS)** and expands globally without code changes.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT / VARCHAR(50) | PK | Slug e.g. `accra-gh`, `kumasi-gh`, `takoradi-gh` |
| `name` | TEXT | NOT NULL | Display name e.g. `Greater Accra` |
| `country_code` | CHAR(2) | NOT NULL | ISO-2 e.g. `GH` |
| `country_name` | TEXT | NOT NULL | e.g. `Ghana` |
| `currency_code` | CHAR(3) | NOT NULL | e.g. `GHS` |
| `currency_symbol` | TEXT | NOT NULL | e.g. `GH₵` |
| `phone_prefix` | TEXT | NOT NULL | e.g. `+233` |
| `center_lat` / `center_lng` | DOUBLE | NOT NULL | Map center (`5.6037`, `-0.1870` for Accra) |
| `base_fare` | NUMERIC(10,2) | NOT NULL | Base ride fare (Accra: `8.00` GHS) |
| `per_km_rate` | NUMERIC(10,2) | NOT NULL | Per-km rate (Accra: `3.50` GHS) |
| `per_min_rate` | NUMERIC(10,2) | NOT NULL | Per-minute rate (Accra: `0.60` GHS) |
| `min_fare` | NUMERIC(10,2) | NOT NULL | Minimum fare floor (Accra: `12.00` GHS) |
| `parcel_surcharge` | NUMERIC(10,2) | NOT NULL | Extra fee for parcel delivery (Accra: `5.00` GHS) |
| `surge_multiplier` | NUMERIC(4,2) | DEFAULT 1.00 | Peak-hour / rain multiplier |
| `commission_rate` | NUMERIC(4,2) | DEFAULT 0.15 | KAF platform fee (15%) |
| `emergency_police` | TEXT | DEFAULT `191` | Local police hotline |
| `emergency_ambulance` | TEXT | DEFAULT `193` | Local ambulance hotline |
| `is_active` | BOOLEAN | DEFAULT TRUE | Whether accepting bookings |

### 2.2 `users`
Single identity table supporting all 4 roles (`passenger`, `rider`, `support`, `admin`).

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | UUID / TEXT | PK | Unique user ID |
| `full_name` | TEXT | NOT NULL | Full legal name |
| `phone` | TEXT | UNIQUE NOT NULL | E.164 normalized Ghana number `+233XXXXXXXXX` |
| `email` | TEXT | UNIQUE NULL | Optional email |
| `password_hash` | TEXT | NOT NULL | `bcryptjs` salted hash |
| `role` | TEXT | NOT NULL | `passenger`, `rider`, `support`, `admin` |
| `status` | TEXT | DEFAULT `ACTIVE` | `ACTIVE` or `SUSPENDED` |
| `phone_verified` | BOOLEAN | DEFAULT FALSE | Verified via SMS OTP |
| `avatar_url` | TEXT | NULL | Profile picture URL |
| `rating_avg` | NUMERIC(3,2) | DEFAULT 5.00 | Computed rolling average rating |
| `rating_count` | INTEGER | DEFAULT 0 | Total ratings received |
| `region_id` | TEXT | FK -> `regions.id` | User's home region |
| `emergency_contact_name` | TEXT | NULL | Trusted safety contact |
| `emergency_contact_phone` | TEXT | NULL | Trusted safety phone |
| `push_token` | TEXT | NULL | FCM / Expo push notification token |
| `created_at` / `updated_at` | TIMESTAMP | NOT NULL | Audit timestamps |

### 2.3 `otp_codes`
Stores expiring 6-digit phone verification codes.
- Columns: `id` (PK), `phone`, `code`, `purpose` (`REGISTER|LOGIN|RESET`), `expires_at`, `consumed_at`, `created_at`.

### 2.4 `rider_profiles`
Independent motorbike rider KYC verification, real-time GPS state, and Mobile Money wallet details.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `user_id` | TEXT | PK, FK -> `users.id` | Links 1:1 to rider user |
| `ghana_card_number` | TEXT | NULL | e.g. `GHA-728194021-3` |
| `ghana_card_doc_url` | TEXT | NULL | Uploaded Ghana Card scan/photo |
| `dvla_license_number` | TEXT | NULL | Ghana DVLA Rider License ID |
| `dvla_license_doc_url` | TEXT | NULL | Uploaded DVLA License photo |
| `verification_status` | TEXT | DEFAULT `UNSUBMITTED` | `UNSUBMITTED`, `PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED` |
| `verification_notes` | TEXT | NULL | Admin approval/rejection note |
| `verified_by` | TEXT | FK -> `users.id` NULL | Admin who verified |
| `verified_at` | TIMESTAMP | NULL | Verification timestamp |
| `is_online` | BOOLEAN | DEFAULT FALSE | Whether rider is accepting jobs |
| `is_available` | BOOLEAN | DEFAULT TRUE | False while on an active trip |
| `current_lat` / `current_lng` | DOUBLE | NULL | Latest GPS position |
| `current_heading` | DOUBLE | DEFAULT 0 | Compass heading (0–360°) |
| `last_location_at` | TIMESTAMP | NULL | Last GPS heartbeat |
| `momo_network` | TEXT | NULL | `MTN`, `TELECEL`, `AIRTELTIGO` |
| `momo_number` | TEXT | NULL | Rider's Mobile Money payout phone |
| `wallet_balance_ghs` | NUMERIC(12,2) | DEFAULT 0.00 | Available withdrawable earnings |
| `commission_owed_ghs` | NUMERIC(12,2) | DEFAULT 0.00 | Platform fee owed from Cash trips |
| `total_trips` | INTEGER | DEFAULT 0 | Lifetime completed trips |
| `total_earnings_ghs` | NUMERIC(12,2) | DEFAULT 0.00 | Lifetime gross earnings |
| `helmet_verified` | BOOLEAN | DEFAULT TRUE | Carries spare passenger helmet |

### 2.5 `motorbikes`
Independently owned motorbikes registered by riders.

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | TEXT | PK | Bike ID |
| `rider_user_id` | TEXT | FK -> `users.id` | Owner rider |
| `make` / `model` | TEXT | NOT NULL | e.g. `Honda` / `Boxer BM150` / `Haojue` / `Royal` |
| `year` | INTEGER | NOT NULL | Manufacturing year |
| `color` | TEXT | NOT NULL | Bike color for passenger recognition |
| `plate_number` | TEXT | UNIQUE NOT NULL | Ghana DVLA bike plate e.g. `M-24-GR-4821` |
| `chassis_number` | TEXT | NULL | VIN / chassis number |
| `insurance_policy_number` | TEXT | NULL | Motor insurance policy # |
| `insurance_expiry` | TEXT | NULL | `YYYY-MM-DD` |
| `roadworthy_cert_number` | TEXT | NULL | DVLA roadworthy sticker # |
| `roadworthy_expiry` | TEXT | NULL | `YYYY-MM-DD` |
| `bike_photo_url` | TEXT | NULL | Photo of motorbike with plate visible |
| `is_active` | BOOLEAN | DEFAULT TRUE | Active bike used on trips |

### 2.6 `trips`
Unified booking table for both **Passenger Rides (`RIDE`)** and **Parcel Deliveries (`PARCEL`)**.

- **Identifiers:** `id` (PK), `booking_code` (UNIQUE e.g. `KAF-482910`), `region_id` (FK), `service_type` (`RIDE|PARCEL`), `share_token` (UNIQUE for live tracking link).
- **Participants:** `passenger_id` (FK), `rider_id` (FK nullable), `motorbike_id` (FK nullable).
- **Status:** `REQUESTED`, `ACCEPTED`, `ARRIVED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`.
- **Locations & Metrics:** `pickup_address`, `pickup_lat`, `pickup_lng`, `dropoff_address`, `dropoff_lat`, `dropoff_lng`, `distance_km`, `duration_min`.
- **GHS Fare Breakdown:** `base_fare_ghs`, `distance_fare_ghs`, `time_fare_ghs`, `parcel_surcharge_ghs`, `surge_multiplier`, `total_fare_ghs`, `currency_code`, `commission_ghs`, `rider_earnings_ghs`.
- **Payment:** `payment_method` (`CASH`, `MOMO_MTN`, `MOMO_TELECEL`, `MOMO_AT`, `CARD`), `payment_status` (`PENDING`, `PAID`, `FAILED`, `REFUNDED`).
- **Parcel Details (when `service_type = 'PARCEL'`):** `parcel_recipient_name`, `parcel_recipient_phone`, `parcel_size` (`SMALL|MEDIUM|LARGE`), `parcel_description`, `parcel_is_fragile`, `parcel_delivery_pin` (4-digit OTP), `parcel_pin_verified`.
- **Lifecycle Timestamps:** `requested_at`, `accepted_at`, `arrived_at`, `started_at`, `completed_at`, `cancelled_at`, `cancelled_by`, `cancellation_reason`, `notes`.

### 2.7 Remaining Operational Tables
- **`trip_location_logs`**: `id`, `trip_id`, `rider_id`, `lat`, `lng`, `heading`, `speed_kmh`, `recorded_at`.
- **`payments`**: `id`, `reference` (UNIQUE), `trip_id`, `payer_id`, `rider_id`, `amount_ghs`, `currency_code`, `method`, `provider`, `momo_network`, `momo_phone`, `status`, `provider_response_json`, `platform_commission_ghs`, `rider_net_ghs`, `paid_at`, `created_at`, `updated_at`.
- **`wallet_transactions`**: `id`, `rider_user_id`, `trip_id`, `payment_id`, `type`, `amount_ghs`, `balance_after_ghs`, `description`, `created_at`.
- **`payout_requests`**: `id`, `rider_user_id`, `amount_ghs`, `momo_network`, `momo_number`, `status`, `processed_by`, `notes`, `created_at`, `processed_at`.
- **`ratings`**: `id`, `trip_id`, `rater_id`, `ratee_id`, `score` (1–5), `tags_json`, `comment`, `created_at` (UNIQUE on `trip_id, rater_id`).
- **`trip_messages`**: `id`, `trip_id`, `sender_id`, `body`, `created_at`.
- **`notifications`**: `id`, `user_id`, `title`, `body`, `category`, `data_json`, `is_read`, `created_at`.
- **`sos_alerts`**: `id`, `trip_id`, `triggered_by_user_id`, `lat`, `lng`, `location_label`, `description`, `status`, `resolved_by`, `resolution_notes`, `created_at`, `resolved_at`.
- **`support_tickets`**: `id`, `ticket_code`, `user_id`, `trip_id`, `category`, `subject`, `description`, `priority`, `status`, `assigned_to`, `created_at`, `updated_at`.
- **`support_ticket_replies`**: `id`, `ticket_id`, `sender_id`, `message`, `created_at`.
- **`audit_logs`**: `id`, `actor_user_id`, `action`, `target_type`, `target_id`, `details_json`, `ip_address`, `created_at`.

---

## 3. Critical Database Indexes (Performance)

- `idx_users_phone` (`users.phone`) — instant login lookups.
- `idx_rider_online_avail` (`rider_profiles.is_online, is_available, verification_status`) — fast dispatch candidate filtering.
- `idx_rider_geo` (PostGIS `GIST` index on `ST_SetSRID(ST_MakePoint(current_lng, current_lat), 4326)`) — sub-millisecond nearest-rider radius search in production.
- `idx_trips_status_region` (`trips.region_id, status, requested_at DESC`) — live operations monitoring.
- `idx_trips_passenger` / `idx_trips_rider` — fast trip history pagination.
- `idx_payments_trip` & `idx_payments_ref` — idempotent webhook reconciliation.
- `idx_sos_status` (`sos_alerts.status, created_at DESC`) — instant active-emergency queries.
