-- KAF Motorbike Transportation & Parcel Delivery Platform
-- Production PostgreSQL 16 Schema (Auto-enables PostGIS spatial indexing when available)

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS postgis;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'PostGIS extension not available on this host; continuing with standard B-tree + Haversine dispatch.';
END
$$;

CREATE TABLE IF NOT EXISTS regions (
  id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  country_code CHAR(2) NOT NULL,
  country_name VARCHAR(100) NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'GHS',
  currency_symbol VARCHAR(10) NOT NULL DEFAULT 'GH₵',
  phone_prefix VARCHAR(10) NOT NULL DEFAULT '+233',
  center_lat DOUBLE PRECISION NOT NULL,
  center_lng DOUBLE PRECISION NOT NULL,
  base_fare NUMERIC(10, 2) NOT NULL DEFAULT 8.00,
  per_km_rate NUMERIC(10, 2) NOT NULL DEFAULT 3.50,
  per_min_rate NUMERIC(10, 2) NOT NULL DEFAULT 0.60,
  min_fare NUMERIC(10, 2) NOT NULL DEFAULT 12.00,
  parcel_surcharge NUMERIC(10, 2) NOT NULL DEFAULT 5.00,
  surge_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00,
  commission_rate NUMERIC(4, 2) NOT NULL DEFAULT 0.15,
  emergency_police VARCHAR(20) NOT NULL DEFAULT '191',
  emergency_ambulance VARCHAR(20) NOT NULL DEFAULT '193',
  is_active SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NOT NULL UNIQUE,
  email VARCHAR(160) UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('passenger', 'rider', 'support', 'admin')),
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  phone_verified SMALLINT NOT NULL DEFAULT 0,
  avatar_url TEXT,
  rating_avg NUMERIC(3, 2) NOT NULL DEFAULT 5.00,
  rating_count INTEGER NOT NULL DEFAULT 0,
  region_id VARCHAR(50) NOT NULL DEFAULT 'accra-gh' REFERENCES regions(id),
  emergency_contact_name VARCHAR(150),
  emergency_contact_phone VARCHAR(30),
  push_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id VARCHAR(64) PRIMARY KEY,
  phone VARCHAR(30) NOT NULL,
  code VARCHAR(10) NOT NULL,
  purpose VARCHAR(20) NOT NULL DEFAULT 'REGISTER',
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rider_profiles (
  user_id VARCHAR(64) PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  ghana_card_number VARCHAR(50),
  ghana_card_doc_url TEXT,
  dvla_license_number VARCHAR(50),
  dvla_license_doc_url TEXT,
  verification_status VARCHAR(20) NOT NULL DEFAULT 'UNSUBMITTED'
    CHECK (verification_status IN ('UNSUBMITTED', 'PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED')),
  verification_notes TEXT,
  verified_by VARCHAR(64) REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  is_online SMALLINT NOT NULL DEFAULT 0,
  is_available SMALLINT NOT NULL DEFAULT 1,
  current_lat DOUBLE PRECISION,
  current_lng DOUBLE PRECISION,
  current_heading DOUBLE PRECISION NOT NULL DEFAULT 0,
  last_location_at TIMESTAMPTZ,
  momo_network VARCHAR(20) CHECK (momo_network IS NULL OR momo_network IN ('MTN', 'TELECEL', 'AIRTELTIGO')),
  momo_number VARCHAR(30),
  wallet_balance_ghs NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  commission_owed_ghs NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  total_trips INTEGER NOT NULL DEFAULT 0,
  total_earnings_ghs NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  helmet_verified SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS motorbikes (
  id VARCHAR(64) PRIMARY KEY,
  rider_user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  make VARCHAR(80) NOT NULL,
  model VARCHAR(80) NOT NULL,
  year INTEGER NOT NULL,
  color VARCHAR(50) NOT NULL,
  plate_number VARCHAR(40) NOT NULL UNIQUE,
  chassis_number VARCHAR(80),
  insurance_policy_number VARCHAR(80),
  insurance_expiry VARCHAR(20),
  roadworthy_cert_number VARCHAR(80),
  roadworthy_expiry VARCHAR(20),
  bike_photo_url TEXT,
  is_active SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trips (
  id VARCHAR(64) PRIMARY KEY,
  booking_code VARCHAR(32) NOT NULL UNIQUE,
  region_id VARCHAR(50) NOT NULL DEFAULT 'accra-gh' REFERENCES regions(id),
  service_type VARCHAR(16) NOT NULL CHECK (service_type IN ('RIDE', 'PARCEL')),
  passenger_id VARCHAR(64) NOT NULL REFERENCES users(id),
  rider_id VARCHAR(64) REFERENCES users(id),
  motorbike_id VARCHAR(64) REFERENCES motorbikes(id),
  status VARCHAR(20) NOT NULL DEFAULT 'REQUESTED'
    CHECK (status IN ('REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  pickup_address TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION NOT NULL,
  pickup_lng DOUBLE PRECISION NOT NULL,
  dropoff_address TEXT NOT NULL,
  dropoff_lat DOUBLE PRECISION NOT NULL,
  dropoff_lng DOUBLE PRECISION NOT NULL,
  distance_km NUMERIC(8, 2) NOT NULL,
  duration_min INTEGER NOT NULL,
  base_fare_ghs NUMERIC(10, 2) NOT NULL,
  distance_fare_ghs NUMERIC(10, 2) NOT NULL,
  time_fare_ghs NUMERIC(10, 2) NOT NULL,
  parcel_surcharge_ghs NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  surge_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00,
  total_fare_ghs NUMERIC(10, 2) NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'GHS',
  commission_ghs NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  rider_earnings_ghs NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('CASH', 'MOMO_MTN', 'MOMO_TELECEL', 'MOMO_AT', 'CARD')),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING', 'PAID', 'FAILED', 'REFUNDED')),
  parcel_recipient_name VARCHAR(150),
  parcel_recipient_phone VARCHAR(30),
  parcel_size VARCHAR(16) CHECK (parcel_size IS NULL OR parcel_size IN ('SMALL', 'MEDIUM', 'LARGE')),
  parcel_description TEXT,
  parcel_is_fragile SMALLINT NOT NULL DEFAULT 0,
  parcel_delivery_pin VARCHAR(10),
  parcel_pin_verified SMALLINT NOT NULL DEFAULT 0,
  share_token VARCHAR(64) NOT NULL UNIQUE,
  cancelled_by VARCHAR(64) REFERENCES users(id),
  cancellation_reason TEXT,
  notes TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  arrived_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trip_location_logs (
  id VARCHAR(64) PRIMARY KEY,
  trip_id VARCHAR(64) NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  rider_id VARCHAR(64) NOT NULL REFERENCES users(id),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  heading DOUBLE PRECISION NOT NULL DEFAULT 0,
  speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(64) PRIMARY KEY,
  reference VARCHAR(80) NOT NULL UNIQUE,
  trip_id VARCHAR(64) NOT NULL REFERENCES trips(id),
  payer_id VARCHAR(64) NOT NULL REFERENCES users(id),
  rider_id VARCHAR(64) REFERENCES users(id),
  amount_ghs NUMERIC(10, 2) NOT NULL,
  currency_code CHAR(3) NOT NULL DEFAULT 'GHS',
  method VARCHAR(20) NOT NULL,
  provider VARCHAR(30) NOT NULL DEFAULT 'CASH',
  momo_network VARCHAR(20),
  momo_phone VARCHAR(30),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('INITIATED', 'PENDING', 'PAID', 'FAILED', 'REFUNDED')),
  provider_response_json TEXT,
  platform_commission_ghs NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  rider_net_ghs NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id VARCHAR(64) PRIMARY KEY,
  rider_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  trip_id VARCHAR(64) REFERENCES trips(id),
  payment_id VARCHAR(64) REFERENCES payments(id),
  type VARCHAR(30) NOT NULL CHECK (type IN ('TRIP_EARNING', 'CASH_COMMISSION', 'PAYOUT', 'BONUS', 'REFUND_ADJUSTMENT')),
  amount_ghs NUMERIC(10, 2) NOT NULL,
  balance_after_ghs NUMERIC(12, 2) NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payout_requests (
  id VARCHAR(64) PRIMARY KEY,
  rider_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  amount_ghs NUMERIC(10, 2) NOT NULL,
  momo_network VARCHAR(20) NOT NULL,
  momo_number VARCHAR(30) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'PAID', 'REJECTED')),
  processed_by VARCHAR(64) REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ratings (
  id VARCHAR(64) PRIMARY KEY,
  trip_id VARCHAR(64) NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  rater_id VARCHAR(64) NOT NULL REFERENCES users(id),
  ratee_id VARCHAR(64) NOT NULL REFERENCES users(id),
  score INTEGER NOT NULL CHECK (score >= 1 AND score <= 5),
  tags_json TEXT NOT NULL DEFAULT '[]',
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(trip_id, rater_id)
);

CREATE TABLE IF NOT EXISTS trip_messages (
  id VARCHAR(64) PRIMARY KEY,
  trip_id VARCHAR(64) NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  sender_id VARCHAR(64) NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  category VARCHAR(30) NOT NULL DEFAULT 'SYSTEM',
  data_json TEXT NOT NULL DEFAULT '{}',
  is_read SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sos_alerts (
  id VARCHAR(64) PRIMARY KEY,
  trip_id VARCHAR(64) REFERENCES trips(id),
  triggered_by_user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  location_label TEXT,
  description TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ACKNOWLEDGED', 'RESOLVED')),
  resolved_by VARCHAR(64) REFERENCES users(id),
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id VARCHAR(64) PRIMARY KEY,
  ticket_code VARCHAR(32) NOT NULL UNIQUE,
  user_id VARCHAR(64) NOT NULL REFERENCES users(id),
  trip_id VARCHAR(64) REFERENCES trips(id),
  category VARCHAR(30) NOT NULL DEFAULT 'OTHER',
  subject VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED')),
  assigned_to VARCHAR(64) REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_ticket_replies (
  id VARCHAR(64) PRIMARY KEY,
  ticket_id VARCHAR(64) NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
  sender_id VARCHAR(64) NOT NULL REFERENCES users(id),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  actor_user_id VARCHAR(64) REFERENCES users(id),
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(60) NOT NULL,
  target_id VARCHAR(64),
  details_json TEXT NOT NULL DEFAULT '{}',
  ip_address VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_rider_dispatch ON rider_profiles(is_online, is_available, verification_status);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_rider_geo_gist ON rider_profiles USING GIST (ST_SetSRID(ST_MakePoint(current_lng, current_lat), 4326)) WHERE current_lat IS NOT NULL AND current_lng IS NOT NULL';
  END IF;
END
$$;
CREATE INDEX IF NOT EXISTS idx_motorbikes_rider ON motorbikes(rider_user_id);
CREATE INDEX IF NOT EXISTS idx_trips_status ON trips(status, region_id);
CREATE INDEX IF NOT EXISTS idx_trips_passenger ON trips(passenger_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_trips_rider ON trips(rider_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_trip ON payments(trip_id);
CREATE INDEX IF NOT EXISTS idx_wallet_rider ON wallet_transactions(rider_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_sos_status ON sos_alerts(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON support_tickets(status, priority);
