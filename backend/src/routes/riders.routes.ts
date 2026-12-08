import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { haversineKm, normalizeGhanaPhone, roundMoney } from '@kaf/shared';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware, requireRole } from '../middleware/auth';
import { RealtimeService } from '../services/realtime';
import { notifyUser } from '../services/notifications';

const verificationSchema = z.object({
  ghanaCardNumber: z.string().min(6).max(50),
  ghanaCardDocUrl: z.string().max(500).optional().default('uploaded://ghana-card.jpg'),
  dvlaLicenseNumber: z.string().min(5).max(50),
  dvlaLicenseDocUrl: z.string().max(500).optional().default('uploaded://dvla-license.jpg'),
  momoNetwork: z.enum(['MTN', 'TELECEL', 'AIRTELTIGO']),
  momoNumber: z.string().min(9).max(20),
  helmetVerified: z.boolean().optional().default(true),
  motorbike: z.object({
    make: z.string().min(2).max(60),
    model: z.string().min(2).max(60),
    year: z.number().int().min(2005).max(2030),
    color: z.string().min(2).max(40),
    plateNumber: z.string().min(4).max(30),
    chassisNumber: z.string().max(60).optional(),
    insurancePolicyNumber: z.string().min(3).max(60),
    insuranceExpiry: z.string().min(8).max(20),
    roadworthyCertNumber: z.string().min(3).max(60),
    roadworthyExpiry: z.string().min(8).max(20),
    bikePhotoUrl: z.string().max(500).optional(),
  }),
});

const availabilitySchema = z.object({
  isOnline: z.boolean(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  heading: z.number().optional().default(0),
  speedKmh: z.number().optional().default(0),
  tripId: z.string().optional(),
});

const payoutSchema = z.object({
  amountGhs: z.number().min(10),
  momoNetwork: z.enum(['MTN', 'TELECEL', 'AIRTELTIGO']).optional(),
  momoNumber: z.string().optional(),
});

export function createRidersRouter(db: KafDatabase, realtime: RealtimeService): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // GET /api/v1/riders/nearby?lat=5.57&lng=-0.21&radiusKm=10
  router.get('/nearby', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat ?? 5.6037);
    const lng = Number(req.query.lng ?? -0.187);
    const radiusKm = Number(req.query.radiusKm ?? 15);

    const onlineRiders = await db.query<{
      user_id: string;
      full_name: string;
      rating_avg: number;
      current_lat: number;
      current_lng: number;
      current_heading: number;
      is_available: number;
      plate_number: string | null;
      make: string | null;
      model: string | null;
      color: string | null;
    }>(
      `SELECT rp.user_id, u.full_name, u.rating_avg, rp.current_lat, rp.current_lng,
              rp.current_heading, rp.is_available, m.plate_number, m.make, m.model, m.color
       FROM rider_profiles rp
       JOIN users u ON u.id = rp.user_id
       LEFT JOIN motorbikes m ON m.rider_user_id = rp.user_id AND m.is_active = 1
       WHERE rp.verification_status = 'APPROVED'
         AND rp.is_online = 1
         AND u.status = 'ACTIVE'
         AND rp.current_lat IS NOT NULL
         AND rp.current_lng IS NOT NULL`
    );

    const riders = onlineRiders
      .map((r) => ({
        ...r,
        distanceKm: roundMoney(haversineKm(lat, lng, r.current_lat, r.current_lng)),
      }))
      .filter((r) => r.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);

    res.json({ riders });
  });

  // GET /api/v1/riders/me
  router.get('/me', requireAuth, requireRole('rider'), async (req: AuthenticatedRequest, res: Response) => {
    const profile = await db.queryOne('SELECT * FROM rider_profiles WHERE user_id = ?', [req.user!.userId]);
    const motorbikes = await db.query(
      'SELECT * FROM motorbikes WHERE rider_user_id = ? ORDER BY created_at DESC',
      [req.user!.userId]
    );
    const walletTransactions = await db.query(
      'SELECT * FROM wallet_transactions WHERE rider_user_id = ? ORDER BY created_at DESC LIMIT 30',
      [req.user!.userId]
    );
    const payoutRequests = await db.query(
      'SELECT * FROM payout_requests WHERE rider_user_id = ? ORDER BY created_at DESC LIMIT 20',
      [req.user!.userId]
    );

    res.json({ profile, motorbikes, walletTransactions, payoutRequests });
  });

  // POST /api/v1/riders/verification (Independent Rider KYC + Owned Motorbike Registration)
  router.post('/verification', requireAuth, requireRole('rider'), async (req: AuthenticatedRequest, res: Response) => {
    const parsed = verificationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required rider & motorbike verification fields.', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const momoPhone = normalizeGhanaPhone(d.momoNumber);
    const plateNormalized = d.motorbike.plateNumber.trim().toUpperCase();
    const nowIso = new Date().toISOString();

    // Check duplicate plate belonging to another rider
    const plateConflict = await db.queryOne<{ id: string; rider_user_id: string }>(
      'SELECT id, rider_user_id FROM motorbikes WHERE plate_number = ?',
      [plateNormalized]
    );
    if (plateConflict && plateConflict.rider_user_id !== req.user!.userId) {
      res.status(409).json({ error: `Motorbike plate ${plateNormalized} is already registered to another rider.` });
      return;
    }

    // Ensure rider_profiles row exists
    const existingProfile = await db.queryOne('SELECT user_id FROM rider_profiles WHERE user_id = ?', [
      req.user!.userId,
    ]);
    if (!existingProfile) {
      await db.execute('INSERT INTO rider_profiles (user_id) VALUES (?)', [req.user!.userId]);
    }

    await db.execute(
      `UPDATE rider_profiles SET
        ghana_card_number = ?,
        ghana_card_doc_url = ?,
        dvla_license_number = ?,
        dvla_license_doc_url = ?,
        momo_network = ?,
        momo_number = ?,
        helmet_verified = ?,
        verification_status = 'PENDING',
        verification_notes = 'Submitted for KAF Accra compliance review.',
        updated_at = ?
       WHERE user_id = ?`,
      [
        d.ghanaCardNumber.trim().toUpperCase(),
        d.ghanaCardDocUrl,
        d.dvlaLicenseNumber.trim().toUpperCase(),
        d.dvlaLicenseDocUrl,
        d.momoNetwork,
        momoPhone,
        d.helmetVerified ? 1 : 0,
        nowIso,
        req.user!.userId,
      ]
    );

    if (plateConflict) {
      await db.execute(
        `UPDATE motorbikes SET
          make = ?, model = ?, year = ?, color = ?, chassis_number = ?,
          insurance_policy_number = ?, insurance_expiry = ?,
          roadworthy_cert_number = ?, roadworthy_expiry = ?,
          bike_photo_url = ?, is_active = 1, updated_at = ?
         WHERE id = ?`,
        [
          d.motorbike.make,
          d.motorbike.model,
          d.motorbike.year,
          d.motorbike.color,
          d.motorbike.chassisNumber ?? null,
          d.motorbike.insurancePolicyNumber,
          d.motorbike.insuranceExpiry,
          d.motorbike.roadworthyCertNumber,
          d.motorbike.roadworthyExpiry,
          d.motorbike.bikePhotoUrl ?? null,
          nowIso,
          plateConflict.id,
        ]
      );
    } else {
      // Deactivate previous bikes and insert new primary bike
      await db.execute('UPDATE motorbikes SET is_active = 0 WHERE rider_user_id = ?', [req.user!.userId]);
      await db.execute(
        `INSERT INTO motorbikes (
          id, rider_user_id, make, model, year, color, plate_number, chassis_number,
          insurance_policy_number, insurance_expiry, roadworthy_cert_number, roadworthy_expiry,
          bike_photo_url, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          crypto.randomUUID(),
          req.user!.userId,
          d.motorbike.make,
          d.motorbike.model,
          d.motorbike.year,
          d.motorbike.color,
          plateNormalized,
          d.motorbike.chassisNumber ?? null,
          d.motorbike.insurancePolicyNumber,
          d.motorbike.insuranceExpiry,
          d.motorbike.roadworthyCertNumber,
          d.motorbike.roadworthyExpiry,
          d.motorbike.bikePhotoUrl ?? null,
        ]
      );
    }

    realtime.emitToOps('admin:verification_submitted', {
      riderUserId: req.user!.userId,
      plateNumber: plateNormalized,
      submittedAt: nowIso,
    });

    await notifyUser(db, realtime, {
      userId: req.user!.userId,
      title: 'Verification Documents Received',
      body: `Your Ghana Card, DVLA license, and motorbike (${plateNormalized}) are under KAF review.`,
      category: 'VERIFICATION',
    });

    const profile = await db.queryOne('SELECT * FROM rider_profiles WHERE user_id = ?', [req.user!.userId]);
    const motorbikes = await db.query('SELECT * FROM motorbikes WHERE rider_user_id = ?', [req.user!.userId]);

    res.status(201).json({ profile, motorbikes });
  });

  // PATCH /api/v1/riders/availability (Go Online / Offline)
  router.patch('/availability', requireAuth, requireRole('rider'), async (req: AuthenticatedRequest, res: Response) => {
    const parsed = availabilitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid availability payload.' });
      return;
    }

    const profile = await db.queryOne<{ verification_status: string; current_lat: number | null; current_lng: number | null }>(
      'SELECT verification_status, current_lat, current_lng FROM rider_profiles WHERE user_id = ?',
      [req.user!.userId]
    );
    if (!profile) {
      res.status(404).json({ error: 'Rider profile not found.' });
      return;
    }

    if (parsed.data.isOnline && profile.verification_status !== 'APPROVED') {
      res.status(403).json({
        error: `You cannot go online until KAF approves your rider & motorbike verification (Current status: ${profile.verification_status}).`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const lat = parsed.data.lat ?? profile.current_lat ?? 5.6037;
    const lng = parsed.data.lng ?? profile.current_lng ?? -0.187;

    await db.execute(
      `UPDATE rider_profiles SET is_online = ?, current_lat = ?, current_lng = ?, last_location_at = ?, updated_at = ?
       WHERE user_id = ?`,
      [parsed.data.isOnline ? 1 : 0, lat, lng, nowIso, nowIso, req.user!.userId]
    );

    realtime.emitToOps('admin:rider_status', {
      riderId: req.user!.userId,
      isOnline: parsed.data.isOnline,
      lat,
      lng,
    });

    const updated = await db.queryOne('SELECT * FROM rider_profiles WHERE user_id = ?', [req.user!.userId]);
    res.json({ profile: updated });
  });

  // POST /api/v1/riders/location (REST fallback for GPS updates)
  router.post('/location', requireAuth, requireRole('rider'), async (req: AuthenticatedRequest, res: Response) => {
    const parsed = locationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid lat/lng coordinates are required.' });
      return;
    }

    const { lat, lng, heading, speedKmh, tripId } = parsed.data;
    const nowIso = new Date().toISOString();

    await db.execute(
      `UPDATE rider_profiles
       SET current_lat = ?, current_lng = ?, current_heading = ?, last_location_at = ?, updated_at = ?
       WHERE user_id = ?`,
      [lat, lng, heading, nowIso, nowIso, req.user!.userId]
    );

    const activeTrip = tripId
      ? await db.queryOne<{ id: string; passenger_id: string }>(
          `SELECT id, passenger_id FROM trips WHERE id = ? AND rider_id = ? AND status IN ('ACCEPTED','ARRIVED','IN_PROGRESS')`,
          [tripId, req.user!.userId]
        )
      : await db.queryOne<{ id: string; passenger_id: string }>(
          `SELECT id, passenger_id FROM trips WHERE rider_id = ? AND status IN ('ACCEPTED','ARRIVED','IN_PROGRESS') ORDER BY requested_at DESC LIMIT 1`,
          [req.user!.userId]
        );

    const locationEvent = {
      riderId: req.user!.userId,
      tripId: activeTrip?.id ?? null,
      lat,
      lng,
      heading,
      speedKmh,
      recordedAt: nowIso,
    };

    if (activeTrip) {
      await db.execute(
        `INSERT INTO trip_location_logs (id, trip_id, rider_id, lat, lng, heading, speed_kmh, recorded_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [crypto.randomUUID(), activeTrip.id, req.user!.userId, lat, lng, heading, speedKmh, nowIso]
      );
      realtime.emitToUser(activeTrip.passenger_id, 'rider:location', locationEvent);
      realtime.emitToTrip(activeTrip.id, 'rider:location', locationEvent);
    }
    realtime.emitToOps('admin:rider_location', locationEvent);

    res.json({ ok: true, location: locationEvent });
  });

  // POST /api/v1/riders/payouts (Request MoMo Payout from Wallet)
  router.post('/payouts', requireAuth, requireRole('rider'), async (req: AuthenticatedRequest, res: Response) => {
    const parsed = payoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Minimum payout request is GH₵ 10.00.', details: parsed.error.flatten() });
      return;
    }

    const profile = await db.queryOne<{
      wallet_balance_ghs: number;
      momo_network: string | null;
      momo_number: string | null;
    }>('SELECT wallet_balance_ghs, momo_network, momo_number FROM rider_profiles WHERE user_id = ?', [
      req.user!.userId,
    ]);

    if (!profile) {
      res.status(404).json({ error: 'Rider profile not found.' });
      return;
    }

    const amount = roundMoney(parsed.data.amountGhs);
    if (amount > Number(profile.wallet_balance_ghs)) {
      res.status(400).json({
        error: `Insufficient wallet balance. Available: GH₵ ${Number(profile.wallet_balance_ghs).toFixed(2)}.`,
      });
      return;
    }

    const network = parsed.data.momoNetwork || profile.momo_network || 'MTN';
    const momoNum = normalizeGhanaPhone(parsed.data.momoNumber || profile.momo_number || req.user!.phone);
    const newBalance = roundMoney(Number(profile.wallet_balance_ghs) - amount);
    const payoutId = crypto.randomUUID();

    await db.execute('UPDATE rider_profiles SET wallet_balance_ghs = ?, updated_at = ? WHERE user_id = ?', [
      newBalance,
      new Date().toISOString(),
      req.user!.userId,
    ]);

    await db.execute(
      `INSERT INTO payout_requests (id, rider_user_id, amount_ghs, momo_network, momo_number, status)
       VALUES (?, ?, ?, ?, ?, 'PENDING')`,
      [payoutId, req.user!.userId, amount, network, momoNum]
    );

    await db.execute(
      `INSERT INTO wallet_transactions (id, rider_user_id, type, amount_ghs, balance_after_ghs, description)
       VALUES (?, ?, 'PAYOUT', ?, ?, ?)`,
      [
        crypto.randomUUID(),
        req.user!.userId,
        -amount,
        newBalance,
        `Requested ${network} MoMo payout to ${momoNum}`,
      ]
    );

    const payout = await db.queryOne('SELECT * FROM payout_requests WHERE id = ?', [payoutId]);
    res.status(201).json({ payout, walletBalanceGhs: newBalance });
  });

  return router;
}
