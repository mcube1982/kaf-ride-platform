-- KAF Motorbike Transportation & Parcel Delivery Platform
-- SQLite Schema (Zero-Setup Local Development, mirrors PostgreSQL 16 schema 1:1)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS regions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  country_code TEXT NOT NULL,
  country_name TEXT NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'GHS',
  currency_symbol TEXT NOT NULL DEFAULT 'GH₵',
  phone_prefix TEXT NOT NULL DEFAULT '+233',
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  base_fare REAL NOT NULL DEFAULT 8.00,
  per_km_rate REAL NOT NULL DEFAULT 3.50,
  per_min_rate REAL NOT NULL DEFAULT 0.60,
  min_fare REAL NOT NULL DEFAULT 12.00,
  parcel_surcharge REAL NOT NULL DEFAULT 5.00,
  surge_multiplier REAL NOT NULL DEFAULT 1.00,
  commission_rate REAL NOT NULL DEFAULT 0.15,
  emergency_police TEXT NOT NULL DEFAULT '191',
  emergency_ambulance TEXT NOT NULL DEFAULT '193',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('passenger', 'rider', 'support', 'admin')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  phone_verified INTEGER NOT NULL DEFAULT 0,
  avatar_url TEXT,
  rating_avg REAL NOT NULL DEFAULT 5.00,
  rating_count INTEGER NOT NULL DEFAULT 0,
  region_id TEXT NOT NULL DEFAULT 'accra-gh' REFERENCES regions(id),
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  push_token TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  code TEXT NOT NULL,
  purpose TEXT NOT NULL DEFAULT 'REGISTER',
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS rider_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  ghana_card_number TEXT,
  ghana_card_doc_url TEXT,
  dvla_license_number TEXT,
  dvla_license_doc_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'UNSUBMITTED'
    CHECK (verification_status IN ('UNSUBMITTED', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')),
  verification_notes TEXT,
  verified_by TEXT REFERENCES users(id),
  verified_at TEXT,
  is_online INTEGER NOT NULL DEFAULT 0,
  is_available INTEGER NOT NULL DEFAULT 1,
  current_lat REAL,
  current_lng REAL,
  current_heading REAL NOT NULL DEFAULT 0,
  last_location_at TEXT,
  momo_network TEXT CHECK (momo_network IS NULL OR momo_network IN ('MTN', 'TELECEL', 'AIRTELTIGO')),
  momo_number TEXT,
  wallet_balance_ghs REAL NOT NULL DEFAULT 0.00,
  commission_owed_ghs REAL NOT NULL DEFAULT 0.00,
  total_trips INTEGER NOT NULL DEFAULT 0,
  total_earnings_ghs REAL NOT NULL DEFAULT 0.00,
  helmet_verified INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS motorbikes (
  id TEXT PRIMARY KEY,
  rider_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  year INTEGER NOT NULL,
  color TEXT NOT NULL,
  plate_number TEXT NOT NULL UNIQUE,
  chassis_number TEXT,
  insurance_policy_number TEXT,
  insurance_expiry TEXT,
  roadworthy_cert_number TEXT,
  roadworthy_expiry TEXT,
  bike_photo_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  booking_code TEXT NOT NULL UNIQUE,
  region_id TEXT NOT NULL DEFAULT 'accra-gh' REFERENCES regions(id),
  service_type TEXT NOT NULL CHECK (service_type IN ('RIDE', 'PARCEL')),
  passenger_id TEXT NOT NULL REFERENCES users(id),
  rider_id TEXT REFERENCES users(id),
  motorbike_id TEXT REFERENCES motorbikes(id),
  status TEXT NOT NULL DEFAULT 'REQUESTED'
    CHECK (status IN ('REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  pickup_address TEXT NOT NULL,
  pickup_lat REAL NOT NULL,
  pickup_lng REAL NOT NULL,
  dropoff_address TEXT NOT NULL,
  dropoff_lat REAL NOT NULL,
  dropoff_lng REAL NOT NULL,
  distance_km REAL NOT NULL,
  duration_min INTEGER NOT NULL,
  base_fare_ghs REAL NOT NULL,
  distance_fare_ghs REAL NOT NULL,
  time_fare_ghs REAL NOT NULL,
  parcel_surcharge_ghs REAL NOT NULL DEFAULT 0.00,
  surge_multiplier REAL NOT NULL DEFAULT 1.00,
  total_fare_ghs REAL NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'GHS',
  commission_ghs REAL NOT NULL DEFAULT 0.00,
  rider_earnings_ghs REAL NOT NULL DEFAULT 0.00,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('CASH', 'MOMO_MTN', 'MOMO_TELECEL', 'MOMO_AT', 'CARD')),
  payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING', 'PAID', 'FAILED', 'REFUNDED')),
  parcel_recipient_name TEXT,
  parcel_recipient_phone TEXT,
  parcel_size TEXT CHECK (parcel_size IS NULL OR parcel_size IN ('SMALL', 'MEDIUM', 'LARGE')),
  parcel_description TEXT,
  parcel_is_fragile INTEGER NOT NULL DEFAULT 0,
  parcel_delivery_pin TEXT,
  parcel_pin_verified INTEGER NOT NULL DEFAULT 0,
  share_token TEXT NOT NULL UNIQUE,
  cancelled_by TEXT REFERENCES users(id),
  cancellation_reason TEXT,
  notes TEXT,
  requested_at TEXT NOT NULL DEFAULT (datetime('now')),
  accepted_at TEXT,
  arrived_at TEXT,
  started_at TEXT,
  completed_at TEXT,
  cancelled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS trip_location_logs (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  rider_id TEXT NOT NULL REFERENCES users(id),
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  heading REAL NOT NULL DEFAULT 0,
  speed_kmh REAL NOT NULL DEFAULT 0,
  recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  trip_id TEXT NOT NULL REFERENCES trips(id),
  payer_id TEXT NOT NULL REFERENCES users(id),
  rider_id TEXT REFERENCES users(id),
  amount_ghs REAL NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'GHS',
  method TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'CASH',
  momo_network TEXT,
  momo_phone TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('INITIATED', 'PENDING', 'PAID', 'FAILED', 'REFUNDED')),
  provider_response_json TEXT,
  platform_commission_ghs REAL NOT NULL DEFAULT 0.00,
  rider_net_ghs REAL NOT NULL DEFAULT 0.00,
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id TEXT PRIMARY KEY,
  rider_user_id TEXT NOT NULL REFERENCES users(id),
  trip_id TEXT REFERENCES trips(id),
  payment_id TEXT REFERENCES payments(id),
  type TEXT NOT NULL CHECK (type IN ('TRIP_EARNING', 'CASH_COMMISSION', 'PAYOUT', 'BONUS', 'REFUND_ADJUSTMENT')),
  amount_ghs REAL NOT NULL,
  balance_after_ghs REAL NOT NULL,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payout_requests (
  id TEXT PRIMARY KEY,
  rider_user_id TEXT NOT NULL REFERENCES users(id),
  amount_ghs REAL NOT NULL,
  momo_network TEXT NOT NULL,
  momo_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'PAID', 'REJECTED')),
  processed_by TEXT REFERENCES users(id),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  processed_at TEXT
);

CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  rater_id TEXT NOT NULL REFERENCES users(id),
  ratee_id TEXT NOT NULL REFERENCES users(id),
  score INTEGER NOT NULL CHECK (score >= 1 AND score <= 5),
  tags_json TEXT NOT NULL DEFAULT '[]',
  comment TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(trip_id, rater_id)
);

CREATE TABLE IF NOT EXISTS trip_messages (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'SYSTEM',
  data_json TEXT NOT NULL DEFAULT '{}',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sos_alerts (
  id TEXT PRIMARY KEY,
  trip_id TEXT REFERENCES trips(id),
  triggered_by_user_id TEXT NOT NULL REFERENCES users(id),
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  location_label TEXT,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED')),
  resolved_by TEXT REFERENCES users(id),
  resolution_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  ticket_code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id),
  trip_id TEXT REFERENCES trips(id),
  category TEXT NOT NULL DEFAULT 'OTHER',
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')),
  assigned_to TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS support_ticket_replies (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id),
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  ip_address TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_rider_dispatch ON rider_profiles(is_online, is_available, verification_status);
CREATE INDEX IF NOT EXISTS idx_motorbikes_rider ON motorbikes(rider_user_id);
CREATE INDEX IF NOT EXISTS idx_trips_status ON trips(status, region_id);
CREATE INDEX IF NOT EXISTS idx_trips_passenger ON trips(passenger_id, requested_at);
CREATE INDEX IF NOT EXISTS idx_trips_rider ON trips(rider_id, requested_at);
CREATE INDEX IF NOT EXISTS idx_payments_trip ON payments(trip_id);
CREATE INDEX IF NOT EXISTS idx_wallet_rider ON wallet_transactions(rider_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_sos_status ON sos_alerts(status, created_at);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets(status, priority);
