import bcrypt from 'bcryptjs';
import { KafDatabase } from './database';

export async function seedDatabase(db: KafDatabase): Promise<void> {
  const existingRegions = await db.queryOne<{ count: number }>(
    'SELECT COUNT(*) as count FROM regions'
  );
  if (Number(existingRegions?.count ?? 0) > 0) {
    return; // Already seeded
  }

  // 1. Seed Ghana Regions (Launch in Accra, expansion-ready for Kumasi, Takoradi & abroad)
  const regions = [
    {
      id: 'accra-gh',
      name: 'Greater Accra',
      country_code: 'GH',
      country_name: 'Ghana',
      currency_code: 'GHS',
      currency_symbol: 'GH₵',
      phone_prefix: '+233',
      center_lat: 5.6037,
      center_lng: -0.187,
      base_fare: 8.0,
      per_km_rate: 3.5,
      per_min_rate: 0.6,
      min_fare: 12.0,
      parcel_surcharge: 5.0,
      surge_multiplier: 1.0,
      commission_rate: 0.15,
    },
    {
      id: 'kumasi-gh',
      name: 'Kumasi (Ashanti)',
      country_code: 'GH',
      country_name: 'Ghana',
      currency_code: 'GHS',
      currency_symbol: 'GH₵',
      phone_prefix: '+233',
      center_lat: 6.6885,
      center_lng: -1.6244,
      base_fare: 7.0,
      per_km_rate: 3.0,
      per_min_rate: 0.5,
      min_fare: 10.0,
      parcel_surcharge: 4.5,
      surge_multiplier: 1.0,
      commission_rate: 0.15,
    },
    {
      id: 'takoradi-gh',
      name: 'Sekondi-Takoradi',
      country_code: 'GH',
      country_name: 'Ghana',
      currency_code: 'GHS',
      currency_symbol: 'GH₵',
      phone_prefix: '+233',
      center_lat: 4.8986,
      center_lng: -1.7603,
      base_fare: 7.0,
      per_km_rate: 3.2,
      per_min_rate: 0.5,
      min_fare: 10.0,
      parcel_surcharge: 4.5,
      surge_multiplier: 1.0,
      commission_rate: 0.15,
    },
  ];

  for (const r of regions) {
    await db.execute(
      `INSERT INTO regions (
        id, name, country_code, country_name, currency_code, currency_symbol,
        phone_prefix, center_lat, center_lng, base_fare, per_km_rate, per_min_rate,
        min_fare, parcel_surcharge, surge_multiplier, commission_rate
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.id,
        r.name,
        r.country_code,
        r.country_name,
        r.currency_code,
        r.currency_symbol,
        r.phone_prefix,
        r.center_lat,
        r.center_lng,
        r.base_fare,
        r.per_km_rate,
        r.per_min_rate,
        r.min_fare,
        r.parcel_surcharge,
        r.surge_multiplier,
        r.commission_rate,
      ]
    );
  }

  // 2. Seed Demo Users across all 4 roles (Password: KafPass123!)
  const passwordHash = await bcrypt.hash('KafPass123!', 10);

  const users = [
    {
      id: 'user-admin-1',
      full_name: 'Kwame Mensah',
      phone: '+233240000001',
      email: 'admin@kaf.gh',
      role: 'admin',
      rating_avg: 5.0,
      rating_count: 0,
      ec_name: null,
      ec_phone: null,
    },
    {
      id: 'user-support-1',
      full_name: 'Abena Boateng',
      phone: '+233240000002',
      email: 'support@kaf.gh',
      role: 'support',
      rating_avg: 5.0,
      rating_count: 0,
      ec_name: null,
      ec_phone: null,
    },
    {
      id: 'user-passenger-1',
      full_name: 'Ama Osei',
      phone: '+233241111111',
      email: 'ama@kaf.gh',
      role: 'passenger',
      rating_avg: 4.92,
      rating_count: 14,
      ec_name: 'Kofi Osei',
      ec_phone: '+233241119999',
    },
    {
      id: 'user-rider-1',
      full_name: 'Yaw Asante',
      phone: '+233242222222',
      email: 'yaw.rider@kaf.gh',
      role: 'rider',
      rating_avg: 4.88,
      rating_count: 42,
      ec_name: 'Akua Asante',
      ec_phone: '+233242229999',
    },
    {
      id: 'user-rider-2',
      full_name: 'Kofi Adjei',
      phone: '+233543333333',
      email: 'kofi.rider@kaf.gh',
      role: 'rider',
      rating_avg: 4.95,
      rating_count: 29,
      ec_name: 'Esi Adjei',
      ec_phone: '+233543339999',
    },
    {
      id: 'user-rider-pending',
      full_name: 'Nii Lamptey',
      phone: '+233554444444',
      email: 'nii.rider@kaf.gh',
      role: 'rider',
      rating_avg: 5.0,
      rating_count: 0,
      ec_name: 'Naa Lamptey',
      ec_phone: '+233554449999',
    },
  ];

  for (const u of users) {
    await db.execute(
      `INSERT INTO users (
        id, full_name, phone, email, password_hash, role, status, phone_verified,
        rating_avg, rating_count, region_id, emergency_contact_name, emergency_contact_phone
      ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', 1, ?, ?, 'accra-gh', ?, ?)`,
      [
        u.id,
        u.full_name,
        u.phone,
        u.email,
        passwordHash,
        u.role,
        u.rating_avg,
        u.rating_count,
        u.ec_name,
        u.ec_phone,
      ]
    );
  }

  // 3. Seed Independent Rider Profiles & Their Personally Owned Motorbikes
  const nowIso = new Date().toISOString();
  await db.execute(
    `INSERT INTO rider_profiles (
      user_id, ghana_card_number, ghana_card_doc_url, dvla_license_number, dvla_license_doc_url,
      verification_status, verification_notes, verified_by, verified_at,
      is_online, is_available, current_lat, current_lng, current_heading, last_location_at,
      momo_network, momo_number, wallet_balance_ghs, commission_owed_ghs, total_trips, total_earnings_ghs, helmet_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'user-rider-1',
      'GHA-721849302-4',
      'https://storage.kaf.gh/kyc/yaw-ghana-card.jpg',
      'DVLA-GR-2023-88412',
      'https://storage.kaf.gh/kyc/yaw-dvla.jpg',
      'APPROVED',
      'Verified Ghana Card, DVLA A-Class motorbike license, and spare helmet checked.',
      'user-admin-1',
      nowIso,
      1,
      1,
      5.5712,
      -0.2118,
      45,
      nowIso,
      'MTN',
      '+233242222222',
      145.5,
      12.0,
      42,
      1284.0,
      1,
    ]
  );

  await db.execute(
    `INSERT INTO rider_profiles (
      user_id, ghana_card_number, ghana_card_doc_url, dvla_license_number, dvla_license_doc_url,
      verification_status, verification_notes, verified_by, verified_at,
      is_online, is_available, current_lat, current_lng, current_heading, last_location_at,
      momo_network, momo_number, wallet_balance_ghs, commission_owed_ghs, total_trips, total_earnings_ghs, helmet_verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'user-rider-2',
      'GHA-619204811-9',
      'https://storage.kaf.gh/kyc/kofi-ghana-card.jpg',
      'DVLA-GR-2024-51209',
      'https://storage.kaf.gh/kyc/kofi-dvla.jpg',
      'APPROVED',
      'All motorbike documents and insurance verified at Osu onboarding desk.',
      'user-admin-1',
      nowIso,
      1,
      1,
      5.5582,
      -0.1805,
      120,
      nowIso,
      'TELECEL',
      '+233203333333',
      92.0,
      6.5,
      29,
      894.5,
      1,
    ]
  );

  await db.execute(
    `INSERT INTO rider_profiles (
      user_id, ghana_card_number, ghana_card_doc_url, dvla_license_number, dvla_license_doc_url,
      verification_status, verification_notes, is_online, is_available,
      current_lat, current_lng, momo_network, momo_number, helmet_verified
    ) VALUES (?, ?, ?, ?, ?, 'PENDING', ?, 0, 1, 5.6224, -0.1731, 'MTN', '+233554444444', 1)`,
    [
      'user-rider-pending',
      'GHA-883104921-1',
      'https://storage.kaf.gh/kyc/nii-ghana-card.jpg',
      'DVLA-GR-2025-10294',
      'https://storage.kaf.gh/kyc/nii-dvla.jpg',
      'Awaiting Admin document review.',
    ]
  );

  // Motorbikes
  await db.execute(
    `INSERT INTO motorbikes (
      id, rider_user_id, make, model, year, color, plate_number,
      insurance_policy_number, insurance_expiry, roadworthy_cert_number, roadworthy_expiry, is_active
    ) VALUES
      ('bike-1', 'user-rider-1', 'Honda', 'Ace CB125', 2024, 'Red / Black', 'M-24-GR-4821', 'ENT-GH-882910', '2027-08-31', 'RW-GR-2026-441', '2027-06-30', 1),
      ('bike-2', 'user-rider-2', 'Bajaj', 'Boxer BM150', 2023, 'Obsidian Black', 'M-23-GR-8194', 'SIC-GH-551029', '2027-04-15', 'RW-GR-2026-908', '2027-03-31', 1),
      ('bike-3', 'user-rider-pending', 'Royal', 'R150 Express', 2025, 'Gold / Black', 'M-25-GR-1029', 'HOL-GH-294810', '2027-11-20', 'RW-GR-2026-119', '2027-10-30', 1)`
  );

  // 4. Seed Sample Historical Trips (1 Completed Ride + 1 Completed Parcel Delivery)
  const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
  const twoHoursAgo = new Date(Date.now() - 7200_000).toISOString();

  await db.execute(
    `INSERT INTO trips (
      id, booking_code, region_id, service_type, passenger_id, rider_id, motorbike_id, status,
      pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng,
      distance_km, duration_min, base_fare_ghs, distance_fare_ghs, time_fare_ghs, parcel_surcharge_ghs,
      surge_multiplier, total_fare_ghs, currency_code, commission_ghs, rider_earnings_ghs,
      payment_method, payment_status, share_token, requested_at, accepted_at, arrived_at, started_at, completed_at
    ) VALUES (
      'trip-seed-1', 'KAF-260101', 'accra-gh', 'RIDE', 'user-passenger-1', 'user-rider-1', 'bike-1', 'COMPLETED',
      'Kwame Nkrumah Circle Interchange', 5.5701, -0.2143, 'Osu Oxford Street', 5.5560, -0.1818,
      5.02, 15, 8.00, 17.57, 9.00, 0.00,
      1.00, 35.00, 'GHS', 5.25, 29.75,
      'MOMO_MTN', 'PAID', 'share-seed-ride-01', ?, ?, ?, ?, ?
    )`,
    [twoHoursAgo, twoHoursAgo, twoHoursAgo, twoHoursAgo, oneHourAgo]
  );

  await db.execute(
    `INSERT INTO trips (
      id, booking_code, region_id, service_type, passenger_id, rider_id, motorbike_id, status,
      pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng,
      distance_km, duration_min, base_fare_ghs, distance_fare_ghs, time_fare_ghs, parcel_surcharge_ghs,
      surge_multiplier, total_fare_ghs, currency_code, commission_ghs, rider_earnings_ghs,
      payment_method, payment_status, parcel_recipient_name, parcel_recipient_phone,
      parcel_size, parcel_description, parcel_is_fragile, parcel_delivery_pin, parcel_pin_verified,
      share_token, requested_at, accepted_at, arrived_at, started_at, completed_at
    ) VALUES (
      'trip-seed-2', 'KAF-260102', 'accra-gh', 'PARCEL', 'user-passenger-1', 'user-rider-2', 'bike-2', 'COMPLETED',
      'Osu Oxford Street', 5.5560, -0.1818, 'A&C Mall, East Legon', 5.6355, -0.1563,
      11.88, 30, 8.00, 41.58, 18.00, 9.00,
      1.00, 77.00, 'GHS', 11.55, 65.45,
      'CASH', 'PAID', 'Kojo Mensah', '+233249998877',
      'MEDIUM', 'Sealed boutique fashion order (2 dresses)', 0, '4829', 1,
      'share-seed-parcel-02', ?, ?, ?, ?, ?
    )`,
    [oneHourAgo, oneHourAgo, oneHourAgo, oneHourAgo, nowIso]
  );

  // Sample Payments
  await db.execute(
    `INSERT INTO payments (
      id, reference, trip_id, payer_id, rider_id, amount_ghs, currency_code, method, provider,
      momo_network, momo_phone, status, platform_commission_ghs, rider_net_ghs, paid_at
    ) VALUES
      ('pay-seed-1', 'KAF-MOMO-SEED01', 'trip-seed-1', 'user-passenger-1', 'user-rider-1', 35.00, 'GHS', 'MOMO_MTN', 'SANDBOX_MOMO', 'MTN', '+233241111111', 'PAID', 5.25, 29.75, ?),
      ('pay-seed-2', 'KAF-CASH-SEED02', 'trip-seed-2', 'user-passenger-1', 'user-rider-2', 77.00, 'GHS', 'CASH', 'CASH', NULL, NULL, 'PAID', 11.55, 65.45, ?)`,
    [oneHourAgo, nowIso]
  );

  // Sample Wallet Transactions
  await db.execute(
    `INSERT INTO wallet_transactions (id, rider_user_id, trip_id, payment_id, type, amount_ghs, balance_after_ghs, description)
     VALUES
      ('wtx-seed-1', 'user-rider-1', 'trip-seed-1', 'pay-seed-1', 'TRIP_EARNING', 29.75, 145.50, 'MTN MoMo Ride KAF-260101 net earning (85%)'),
      ('wtx-seed-2', 'user-rider-2', 'trip-seed-2', 'pay-seed-2', 'CASH_COMMISSION', -11.55, 92.00, 'Platform commission (15%) on Cash Parcel KAF-260102')`
  );

  // Sample Rating
  await db.execute(
    `INSERT INTO ratings (id, trip_id, rater_id, ratee_id, score, tags_json, comment)
     VALUES ('rate-seed-1', 'trip-seed-1', 'user-passenger-1', 'user-rider-1', 5, '["Safe Riding","Helmet Provided","Fast Navigation"]', 'Very smooth ride past Circle traffic, spare helmet was clean!')`
  );

  // Sample Support Ticket
  await db.execute(
    `INSERT INTO support_tickets (id, ticket_code, user_id, trip_id, category, subject, description, priority, status, assigned_to)
     VALUES ('ticket-seed-1', 'SUP-2601', 'user-passenger-1', 'trip-seed-2', 'PAYMENT', 'Need VAT receipt for corporate parcel delivery', 'Hello KAF Support, please send an itemized receipt for parcel KAF-260102 to my office email.', 'MEDIUM', 'OPEN', 'user-support-1')`
  );

  await db.execute(
    `INSERT INTO notifications (id, user_id, title, body, category, data_json)
     VALUES
      ('notif-seed-1', 'user-passenger-1', 'Welcome to KAF Accra!', 'Book verified motorbike rides or send parcels across Accra with Cash or Mobile Money.', 'SYSTEM', '{}'),
      ('notif-seed-2', 'user-rider-1', 'Verification Active', 'Your Honda Ace CB125 (M-24-GR-4821) is verified and ready for Accra trips.', 'VERIFICATION', '{}')`
  );
}
