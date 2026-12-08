import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import {
  calculateFareEstimate,
  haversineKm,
  normalizeGhanaPhone,
  RegionConfig,
  roundMoney,
} from '@kaf/shared';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware, requireRole } from '../middleware/auth';
import { RealtimeService } from '../services/realtime';
import { notifyUser } from '../services/notifications';

const estimateSchema = z.object({
  regionId: z.string().default('accra-gh'),
  serviceType: z.enum(['RIDE', 'PARCEL']).default('RIDE'),
  parcelSize: z.enum(['SMALL', 'MEDIUM', 'LARGE']).optional(),
  pickupLat: z.number(),
  pickupLng: z.number(),
  dropoffLat: z.number(),
  dropoffLng: z.number(),
});

const createTripSchema = estimateSchema.extend({
  pickupAddress: z.string().min(2).max(240),
  dropoffAddress: z.string().min(2).max(240),
  paymentMethod: z.enum(['CASH', 'MOMO_MTN', 'MOMO_TELECEL', 'MOMO_AT', 'CARD']).default('CASH'),
  notes: z.string().max(300).optional(),
  parcelRecipientName: z.string().max(120).optional(),
  parcelRecipientPhone: z.string().max(25).optional(),
  parcelDescription: z.string().max(240).optional(),
  parcelIsFragile: z.boolean().optional().default(false),
});

const updateStatusSchema = z.object({
  status: z.enum(['ARRIVED', 'IN_PROGRESS', 'COMPLETED']),
  deliveryPin: z.string().optional(),
  confirmCashCollected: z.boolean().optional().default(true),
});

const cancelTripSchema = z.object({
  reason: z.string().min(2).max(240).default('Cancelled by user'),
});

const messageSchema = z.object({
  body: z.string().min(1).max(500),
});

const ratingSchema = z.object({
  score: z.number().int().min(1).max(5),
  tags: z.array(z.string()).optional().default([]),
  comment: z.string().max(400).optional(),
});

export function createTripsRouter(db: KafDatabase, realtime: RealtimeService): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  async function fetchHydratedTrip(tripId: string) {
    return db.queryOne(
      `SELECT t.*,
              p.full_name AS passenger_name, p.phone AS passenger_phone, p.rating_avg AS passenger_rating,
              r.full_name AS rider_name, r.phone AS rider_phone, r.rating_avg AS rider_rating,
              rp.current_lat AS rider_lat, rp.current_lng AS rider_lng, rp.current_heading AS rider_heading,
              m.plate_number AS bike_plate, m.make AS bike_make, m.model AS bike_model, m.color AS bike_color
       FROM trips t
       JOIN users p ON p.id = t.passenger_id
       LEFT JOIN users r ON r.id = t.rider_id
       LEFT JOIN rider_profiles rp ON rp.user_id = t.rider_id
       LEFT JOIN motorbikes m ON m.id = t.motorbike_id
       WHERE t.id = ?`,
      [tripId]
    );
  }

  // POST /api/v1/trips/estimate
  router.post('/estimate', async (req: Request, res: Response) => {
    const parsed = estimateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid estimate coordinates.', details: parsed.error.flatten() });
      return;
    }

    const region = await db.queryOne<RegionConfig>('SELECT * FROM regions WHERE id = ?', [parsed.data.regionId]);
    if (!region) {
      res.status(404).json({ error: 'Selected region is not supported yet.' });
      return;
    }

    const estimate = calculateFareEstimate({
      pickupLat: parsed.data.pickupLat,
      pickupLng: parsed.data.pickupLng,
      dropoffLat: parsed.data.dropoffLat,
      dropoffLng: parsed.data.dropoffLng,
      serviceType: parsed.data.serviceType,
      parcelSize: parsed.data.parcelSize,
      region,
    });

    const onlineCountRow = await db.queryOne<{ count: number }>(
      `SELECT COUNT(*) AS count FROM rider_profiles
       WHERE verification_status = 'APPROVED' AND is_online = 1 AND is_available = 1`
    );

    res.json({
      estimate,
      nearbyRidersCount: Number(onlineCountRow?.count ?? 0),
    });
  });

  // POST /api/v1/trips (Passenger books a Ride or Parcel Delivery)
  router.post('/', requireAuth, requireRole('passenger', 'admin'), async (req: AuthenticatedRequest, res: Response) => {
    const parsed = createTripSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid trip request.', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    if (d.serviceType === 'PARCEL') {
      if (!d.parcelRecipientName?.trim() || !d.parcelRecipientPhone?.trim() || !d.parcelDescription?.trim()) {
        res.status(400).json({
          error: 'Parcel deliveries require recipient name, recipient phone, and parcel description.',
        });
        return;
      }
    }

    const region = await db.queryOne<RegionConfig>('SELECT * FROM regions WHERE id = ?', [d.regionId]);
    if (!region) {
      res.status(404).json({ error: 'Region not found.' });
      return;
    }

    const fare = calculateFareEstimate({
      pickupLat: d.pickupLat,
      pickupLng: d.pickupLng,
      dropoffLat: d.dropoffLat,
      dropoffLng: d.dropoffLng,
      serviceType: d.serviceType,
      parcelSize: d.parcelSize,
      region,
    });

    const tripId = crypto.randomUUID();
    const bookingCode = `KAF-${Math.floor(100000 + Math.random() * 900000)}`;
    const shareToken = crypto.randomBytes(12).toString('hex');
    const parcelPin = d.serviceType === 'PARCEL' ? String(Math.floor(1000 + Math.random() * 9000)) : null;
    const recipientPhone = d.parcelRecipientPhone ? normalizeGhanaPhone(d.parcelRecipientPhone) : null;
    const nowIso = new Date().toISOString();

    await db.execute(
      `INSERT INTO trips (
        id, booking_code, region_id, service_type, passenger_id, status,
        pickup_address, pickup_lat, pickup_lng, dropoff_address, dropoff_lat, dropoff_lng,
        distance_km, duration_min, base_fare_ghs, distance_fare_ghs, time_fare_ghs,
        parcel_surcharge_ghs, surge_multiplier, total_fare_ghs, currency_code,
        commission_ghs, rider_earnings_ghs, payment_method, payment_status,
        parcel_recipient_name, parcel_recipient_phone, parcel_size, parcel_description,
        parcel_is_fragile, parcel_delivery_pin, parcel_pin_verified, share_token, notes, requested_at
      ) VALUES (?, ?, ?, ?, ?, 'REQUESTED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [
        tripId,
        bookingCode,
        region.id,
        d.serviceType,
        req.user!.userId,
        d.pickupAddress.trim(),
        d.pickupLat,
        d.pickupLng,
        d.dropoffAddress.trim(),
        d.dropoffLat,
        d.dropoffLng,
        fare.distanceKm,
        fare.durationMin,
        fare.baseFare,
        fare.distanceFare,
        fare.timeFare,
        fare.parcelSurcharge,
        fare.surgeMultiplier,
        fare.totalFare,
        fare.currencyCode,
        fare.commissionGhs,
        fare.riderEarningsGhs,
        d.paymentMethod,
        d.parcelRecipientName?.trim() || null,
        recipientPhone,
        d.serviceType === 'PARCEL' ? d.parcelSize || 'SMALL' : null,
        d.parcelDescription?.trim() || null,
        d.parcelIsFragile ? 1 : 0,
        parcelPin,
        shareToken,
        d.notes?.trim() || null,
        nowIso,
      ]
    );

    const trip = await fetchHydratedTrip(tripId);

    // Smart Dispatch: Find nearest verified, online, available riders and push real-time offer
    const candidateRiders = await db.query<{
      user_id: string;
      current_lat: number | null;
      current_lng: number | null;
    }>(
      `SELECT rp.user_id, rp.current_lat, rp.current_lng
       FROM rider_profiles rp
       JOIN users u ON u.id = rp.user_id
       WHERE rp.verification_status = 'APPROVED'
         AND rp.is_online = 1
         AND rp.is_available = 1
         AND u.status = 'ACTIVE'`
    );

    const rankedRiders = candidateRiders
      .map((r) => ({
        userId: r.user_id,
        pickupDistanceKm:
          r.current_lat != null && r.current_lng != null
            ? roundMoney(haversineKm(d.pickupLat, d.pickupLng, r.current_lat, r.current_lng))
            : 5,
      }))
      .sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm)
      .slice(0, 5);

    for (const candidate of rankedRiders) {
      realtime.emitToUser(candidate.userId, 'dispatch:new_offer', {
        trip,
        pickupDistanceKm: candidate.pickupDistanceKm,
      });
    }
    realtime.emitToOps('admin:trip_created', trip);

    res.status(201).json({
      trip,
      dispatchedToCount: rankedRiders.length,
    });
  });

  // GET /api/v1/trips/available (Verified online riders fetch open dispatch offers)
  router.get('/available', requireAuth, requireRole('rider'), async (req: AuthenticatedRequest, res: Response) => {
    const profile = await db.queryOne<{
      verification_status: string;
      is_online: number;
      current_lat: number | null;
      current_lng: number | null;
    }>('SELECT verification_status, is_online, current_lat, current_lng FROM rider_profiles WHERE user_id = ?', [
      req.user!.userId,
    ]);

    if (!profile || profile.verification_status !== 'APPROVED') {
      res.json({ trips: [], message: 'Complete rider verification to view available jobs.' });
      return;
    }

    const openTrips = await db.query<Record<string, unknown>>(
      `SELECT t.*, p.full_name AS passenger_name, p.phone AS passenger_phone, p.rating_avg AS passenger_rating
       FROM trips t
       JOIN users p ON p.id = t.passenger_id
       WHERE t.status = 'REQUESTED' AND t.rider_id IS NULL
       ORDER BY t.requested_at DESC
       LIMIT 20`
    );

    const rLat = profile.current_lat ?? 5.6037;
    const rLng = profile.current_lng ?? -0.187;

    const trips = openTrips.map((t) => ({
      ...t,
      pickupDistanceKm: roundMoney(
        haversineKm(rLat, rLng, Number(t.pickup_lat), Number(t.pickup_lng))
      ),
    }));

    res.json({ trips });
  });

  // GET /api/v1/trips/track/:shareToken (Public live safety tracking link)
  router.get('/track/:shareToken', async (req: Request, res: Response) => {
    const trip = await db.queryOne(
      `SELECT t.id, t.booking_code, t.service_type, t.status, t.pickup_address, t.pickup_lat, t.pickup_lng,
              t.dropoff_address, t.dropoff_lat, t.dropoff_lng, t.distance_km, t.duration_min,
              t.requested_at, t.started_at, t.completed_at,
              r.full_name AS rider_name, r.rating_avg AS rider_rating,
              rp.current_lat AS rider_lat, rp.current_lng AS rider_lng,
              m.plate_number AS bike_plate, m.make AS bike_make, m.model AS bike_model, m.color AS bike_color
       FROM trips t
       LEFT JOIN users r ON r.id = t.rider_id
       LEFT JOIN rider_profiles rp ON rp.user_id = t.rider_id
       LEFT JOIN motorbikes m ON m.id = t.motorbike_id
       WHERE t.share_token = ?`,
      [req.params.shareToken]
    );
    if (!trip) {
      res.status(404).json({ error: 'Tracking link not found.' });
      return;
    }
    res.json({ trip });
  });

  // GET /api/v1/trips (History & active trips scoped by role)
  router.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const statusFilter = req.query.status as string | undefined;
    const serviceFilter = req.query.serviceType as string | undefined;
    const where: string[] = [];
    const params: unknown[] = [];

    if (req.user!.role === 'passenger') {
      where.push('t.passenger_id = ?');
      params.push(req.user!.userId);
    } else if (req.user!.role === 'rider') {
      where.push('t.rider_id = ?');
      params.push(req.user!.userId);
    }

    if (statusFilter) {
      where.push('t.status = ?');
      params.push(statusFilter);
    }
    if (serviceFilter) {
      where.push('t.service_type = ?');
      params.push(serviceFilter);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const trips = await db.query(
      `SELECT t.*,
              p.full_name AS passenger_name, p.phone AS passenger_phone, p.rating_avg AS passenger_rating,
              r.full_name AS rider_name, r.phone AS rider_phone, r.rating_avg AS rider_rating,
              rp.current_lat AS rider_lat, rp.current_lng AS rider_lng,
              m.plate_number AS bike_plate, m.make AS bike_make, m.model AS bike_model, m.color AS bike_color
       FROM trips t
       JOIN users p ON p.id = t.passenger_id
       LEFT JOIN users r ON r.id = t.rider_id
       LEFT JOIN rider_profiles rp ON rp.user_id = t.rider_id
       LEFT JOIN motorbikes m ON m.id = t.motorbike_id
       ${whereClause}
       ORDER BY t.requested_at DESC
       LIMIT 100`,
      params
    );

    res.json({ trips });
  });

  // GET /api/v1/trips/:id
  router.get('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const trip = (await fetchHydratedTrip(String(req.params.id))) as Record<string, unknown> | null;
    if (!trip) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }

    const isParticipant =
      trip.passenger_id === req.user!.userId ||
      trip.rider_id === req.user!.userId ||
      req.user!.role === 'admin' ||
      req.user!.role === 'support';

    if (!isParticipant) {
      res.status(403).json({ error: 'You do not have access to this trip.' });
      return;
    }

    const messages = await db.query(
      `SELECT tm.*, u.full_name AS sender_name, u.role AS sender_role
       FROM trip_messages tm
       JOIN users u ON u.id = tm.sender_id
       WHERE tm.trip_id = ?
       ORDER BY tm.created_at ASC`,
      [trip.id]
    );
    const ratings = await db.query('SELECT * FROM ratings WHERE trip_id = ?', [trip.id]);
    const payments = await db.query('SELECT * FROM payments WHERE trip_id = ? ORDER BY created_at DESC', [trip.id]);
    const breadcrumbs = await db.query(
      'SELECT lat, lng, heading, speed_kmh, recorded_at FROM trip_location_logs WHERE trip_id = ? ORDER BY recorded_at ASC',
      [trip.id]
    );

    res.json({ trip, messages, ratings, payments, breadcrumbs });
  });

  // POST /api/v1/trips/:id/accept (Verified Rider accepts open Ride/Parcel job)
  router.post('/:id/accept', requireAuth, requireRole('rider'), async (req: AuthenticatedRequest, res: Response) => {
    const profile = await db.queryOne<{ verification_status: string; is_online: number }>(
      'SELECT verification_status, is_online FROM rider_profiles WHERE user_id = ?',
      [req.user!.userId]
    );
    if (!profile || profile.verification_status !== 'APPROVED') {
      res.status(403).json({ error: 'Only KAF-verified riders can accept jobs.' });
      return;
    }

    const bike = await db.queryOne<{ id: string }>(
      'SELECT id FROM motorbikes WHERE rider_user_id = ? AND is_active = 1 LIMIT 1',
      [req.user!.userId]
    );
    if (!bike) {
      res.status(400).json({ error: 'No active registered motorbike found on your rider profile.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const result = await db.execute(
      `UPDATE trips
       SET rider_id = ?, motorbike_id = ?, status = 'ACCEPTED', accepted_at = ?, updated_at = ?
       WHERE id = ? AND status = 'REQUESTED' AND rider_id IS NULL`,
      [req.user!.userId, bike.id, nowIso, nowIso, req.params.id]
    );

    if (result.changes === 0) {
      res.status(409).json({ error: 'This job was already accepted by another rider or cancelled.' });
      return;
    }

    await db.execute(
      'UPDATE rider_profiles SET is_online = 1, is_available = 0, updated_at = ? WHERE user_id = ?',
      [nowIso, req.user!.userId]
    );

    const trip = (await fetchHydratedTrip(String(req.params.id))) as Record<string, unknown>;
    realtime.emitToUser(String(trip.passenger_id), 'trip:updated', trip);
    realtime.emitToTrip(String(trip.id), 'trip:updated', trip);
    realtime.emitToOps('admin:trip_updated', trip);
    realtime.emitToAllRiders('dispatch:offer_taken', { tripId: trip.id });

    await notifyUser(db, realtime, {
      userId: String(trip.passenger_id),
      title: 'KAF Rider Assigned!',
      body: `${trip.rider_name} (${trip.bike_color} ${trip.bike_make} ${trip.bike_model}, Plate ${trip.bike_plate}) is on the way.`,
      category: 'TRIP',
      data: { tripId: trip.id },
    });

    res.json({ trip });
  });

  // POST /api/v1/trips/:id/status (ARRIVED -> IN_PROGRESS -> COMPLETED)
  router.post('/:id/status', requireAuth, requireRole('rider', 'admin'), async (req: AuthenticatedRequest, res: Response) => {
    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status update.', details: parsed.error.flatten() });
      return;
    }

    const trip = await db.queryOne<{
      id: string;
      booking_code: string;
      service_type: string;
      passenger_id: string;
      rider_id: string | null;
      status: string;
      total_fare_ghs: number;
      commission_ghs: number;
      rider_earnings_ghs: number;
      payment_method: string;
      payment_status: string;
      parcel_delivery_pin: string | null;
    }>('SELECT * FROM trips WHERE id = ?', [req.params.id]);

    if (!trip) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    if (req.user!.role === 'rider' && trip.rider_id !== req.user!.userId) {
      res.status(403).json({ error: 'You are not the assigned rider for this trip.' });
      return;
    }

    const allowedNext: Record<string, string[]> = {
      ACCEPTED: ['ARRIVED', 'IN_PROGRESS'],
      ARRIVED: ['IN_PROGRESS'],
      IN_PROGRESS: ['COMPLETED'],
    };

    const nextStatus = parsed.data.status;
    if (!allowedNext[trip.status]?.includes(nextStatus)) {
      res.status(400).json({
        error: `Cannot transition trip from ${trip.status} to ${nextStatus}.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();

    if (nextStatus === 'ARRIVED') {
      await db.execute(
        `UPDATE trips SET status = 'ARRIVED', arrived_at = ?, updated_at = ? WHERE id = ?`,
        [nowIso, nowIso, trip.id]
      );
      await notifyUser(db, realtime, {
        userId: trip.passenger_id,
        title: 'Your KAF Rider Has Arrived',
        body: `Your rider for ${trip.booking_code} is waiting at the pickup location.`,
        category: 'TRIP',
        data: { tripId: trip.id },
      });
    } else if (nextStatus === 'IN_PROGRESS') {
      await db.execute(
        `UPDATE trips SET status = 'IN_PROGRESS', started_at = ?, updated_at = ? WHERE id = ?`,
        [nowIso, nowIso, trip.id]
      );
      await notifyUser(db, realtime, {
        userId: trip.passenger_id,
        title: trip.service_type === 'PARCEL' ? 'Parcel Picked Up & In Transit' : 'Trip Started',
        body:
          trip.service_type === 'PARCEL'
            ? `Parcel ${trip.booking_code} is on the way! Share Delivery PIN ${trip.parcel_delivery_pin} with the recipient.`
            : `Enjoy your safe ride with KAF (${trip.booking_code}). Remember to wear your helmet!`,
        category: 'TRIP',
        data: { tripId: trip.id },
      });
    } else if (nextStatus === 'COMPLETED') {
      // Parcel deliveries require 4-digit PIN handoff confirmation (unless admin override)
      if (trip.service_type === 'PARCEL' && req.user!.role !== 'admin') {
        if (!parsed.data.deliveryPin || parsed.data.deliveryPin.trim() !== trip.parcel_delivery_pin) {
          res.status(400).json({
            error: 'Valid 4-digit Recipient Delivery PIN is required to complete this parcel delivery.',
          });
          return;
        }
      }

      const isCashSettled = trip.payment_method === 'CASH' && parsed.data.confirmCashCollected;
      const newPaymentStatus = isCashSettled ? 'PAID' : trip.payment_status;

      await db.execute(
        `UPDATE trips
         SET status = 'COMPLETED', completed_at = ?, updated_at = ?,
             parcel_pin_verified = CASE WHEN service_type = 'PARCEL' THEN 1 ELSE parcel_pin_verified END,
             payment_status = ?
         WHERE id = ?`,
        [nowIso, nowIso, newPaymentStatus, trip.id]
      );

      if (trip.rider_id) {
        const rp = await db.queryOne<{
          wallet_balance_ghs: number;
          commission_owed_ghs: number;
          total_trips: number;
          total_earnings_ghs: number;
        }>('SELECT wallet_balance_ghs, commission_owed_ghs, total_trips, total_earnings_ghs FROM rider_profiles WHERE user_id = ?', [
          trip.rider_id,
        ]);

        const newCommissionOwed = isCashSettled
          ? roundMoney(Number(rp?.commission_owed_ghs ?? 0) + Number(trip.commission_ghs))
          : Number(rp?.commission_owed_ghs ?? 0);

        await db.execute(
          `UPDATE rider_profiles
           SET is_available = 1,
               total_trips = total_trips + 1,
               total_earnings_ghs = total_earnings_ghs + ?,
               commission_owed_ghs = ?,
               updated_at = ?
           WHERE user_id = ?`,
          [Number(trip.rider_earnings_ghs), newCommissionOwed, nowIso, trip.rider_id]
        );

        if (isCashSettled) {
          const paymentId = crypto.randomUUID();
          await db.execute(
            `INSERT INTO payments (
              id, reference, trip_id, payer_id, rider_id, amount_ghs, currency_code,
              method, provider, status, platform_commission_ghs, rider_net_ghs, paid_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'GHS', 'CASH', 'CASH', 'PAID', ?, ?, ?)`,
            [
              paymentId,
              `KAF-CASH-${Date.now()}`,
              trip.id,
              trip.passenger_id,
              trip.rider_id,
              trip.total_fare_ghs,
              trip.commission_ghs,
              trip.rider_earnings_ghs,
              nowIso,
            ]
          );

          await db.execute(
            `INSERT INTO wallet_transactions (id, rider_user_id, trip_id, payment_id, type, amount_ghs, balance_after_ghs, description)
             VALUES (?, ?, ?, ?, 'CASH_COMMISSION', ?, ?, ?)`,
            [
              crypto.randomUUID(),
              trip.rider_id,
              trip.id,
              paymentId,
              -Number(trip.commission_ghs),
              Number(rp?.wallet_balance_ghs ?? 0),
              `Cash trip ${trip.booking_code} completed — GH₵ ${Number(trip.commission_ghs).toFixed(2)} KAF commission logged`,
            ]
          );
        }
      }

      await notifyUser(db, realtime, {
        userId: trip.passenger_id,
        title: trip.service_type === 'PARCEL' ? 'Parcel Delivered!' : 'Trip Completed!',
        body:
          newPaymentStatus === 'PAID'
            ? `Total fare GH₵ ${Number(trip.total_fare_ghs).toFixed(2)} paid. Please rate your KAF rider!`
            : `Total fare GH₵ ${Number(trip.total_fare_ghs).toFixed(2)}. Please complete your Mobile Money payment & rate your rider.`,
        category: 'TRIP',
        data: { tripId: trip.id },
      });
    }

    const updatedTrip = await fetchHydratedTrip(trip.id);
    realtime.emitToUser(trip.passenger_id, 'trip:updated', updatedTrip);
    if (trip.rider_id) realtime.emitToUser(trip.rider_id, 'trip:updated', updatedTrip);
    realtime.emitToTrip(trip.id, 'trip:updated', updatedTrip);
    realtime.emitToOps('admin:trip_updated', updatedTrip);

    res.json({ trip: updatedTrip });
  });

  // POST /api/v1/trips/:id/cancel
  router.post('/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = cancelTripSchema.safeParse(req.body || {});
    const reason = parsed.success ? parsed.data.reason : 'Cancelled';

    const trip = await db.queryOne<{
      id: string;
      booking_code: string;
      passenger_id: string;
      rider_id: string | null;
      status: string;
    }>('SELECT id, booking_code, passenger_id, rider_id, status FROM trips WHERE id = ?', [req.params.id]);

    if (!trip) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }

    const canCancel =
      trip.passenger_id === req.user!.userId ||
      trip.rider_id === req.user!.userId ||
      req.user!.role === 'admin' ||
      req.user!.role === 'support';

    if (!canCancel) {
      res.status(403).json({ error: 'Not authorized to cancel this trip.' });
      return;
    }
    if (trip.status === 'COMPLETED' || trip.status === 'CANCELLED') {
      res.status(400).json({ error: `Trip is already ${trip.status}.` });
      return;
    }

    const nowIso = new Date().toISOString();
    await db.execute(
      `UPDATE trips SET status = 'CANCELLED', cancelled_by = ?, cancellation_reason = ?, cancelled_at = ?, updated_at = ?
       WHERE id = ?`,
      [req.user!.userId, reason, nowIso, nowIso, trip.id]
    );

    if (trip.rider_id) {
      await db.execute('UPDATE rider_profiles SET is_available = 1, updated_at = ? WHERE user_id = ?', [
        nowIso,
        trip.rider_id,
      ]);
      if (trip.rider_id !== req.user!.userId) {
        await notifyUser(db, realtime, {
          userId: trip.rider_id,
          title: 'Trip Cancelled',
          body: `Trip ${trip.booking_code} was cancelled (${reason}). You are back online for new requests.`,
          category: 'TRIP',
        });
      }
    }

    if (trip.passenger_id !== req.user!.userId) {
      await notifyUser(db, realtime, {
        userId: trip.passenger_id,
        title: 'Trip Cancelled',
        body: `Trip ${trip.booking_code} was cancelled (${reason}).`,
        category: 'TRIP',
      });
    }

    const updatedTrip = await fetchHydratedTrip(trip.id);
    realtime.emitToUser(trip.passenger_id, 'trip:updated', updatedTrip);
    if (trip.rider_id) realtime.emitToUser(trip.rider_id, 'trip:updated', updatedTrip);
    realtime.emitToTrip(trip.id, 'trip:updated', updatedTrip);
    realtime.emitToOps('admin:trip_updated', updatedTrip);

    res.json({ trip: updatedTrip });
  });

  // POST /api/v1/trips/:id/messages (In-Trip Chat)
  router.post('/:id/messages', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = messageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const trip = await db.queryOne<{ id: string; passenger_id: string; rider_id: string | null }>(
      'SELECT id, passenger_id, rider_id FROM trips WHERE id = ?',
      [req.params.id]
    );
    if (!trip) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    if (trip.passenger_id !== req.user!.userId && trip.rider_id !== req.user!.userId) {
      res.status(403).json({ error: 'Only trip participants can send chat messages.' });
      return;
    }

    const msgId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    await db.execute(
      'INSERT INTO trip_messages (id, trip_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)',
      [msgId, trip.id, req.user!.userId, parsed.data.body.trim(), nowIso]
    );

    const message = await db.queryOne(
      `SELECT tm.*, u.full_name AS sender_name, u.role AS sender_role
       FROM trip_messages tm JOIN users u ON u.id = tm.sender_id WHERE tm.id = ?`,
      [msgId]
    );

    realtime.emitToTrip(trip.id, 'trip:message', message);
    const otherUserId = trip.passenger_id === req.user!.userId ? trip.rider_id : trip.passenger_id;
    if (otherUserId) {
      realtime.emitToUser(otherUserId, 'trip:message', message);
    }

    res.status(201).json({ message });
  });

  // POST /api/v1/trips/:id/rate (Bidirectional Rating & Review)
  router.post('/:id/rate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = ratingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Score must be between 1 and 5.' });
      return;
    }

    const trip = await db.queryOne<{
      id: string;
      passenger_id: string;
      rider_id: string | null;
      status: string;
    }>('SELECT id, passenger_id, rider_id, status FROM trips WHERE id = ?', [req.params.id]);

    if (!trip || trip.status !== 'COMPLETED' || !trip.rider_id) {
      res.status(400).json({ error: 'Only completed trips with an assigned rider can be rated.' });
      return;
    }

    let rateeId: string;
    if (req.user!.userId === trip.passenger_id) {
      rateeId = trip.rider_id;
    } else if (req.user!.userId === trip.rider_id) {
      rateeId = trip.passenger_id;
    } else {
      res.status(403).json({ error: 'Only participants of this trip can submit a rating.' });
      return;
    }

    const existing = await db.queryOne('SELECT id FROM ratings WHERE trip_id = ? AND rater_id = ?', [
      trip.id,
      req.user!.userId,
    ]);
    if (existing) {
      res.status(409).json({ error: 'You have already rated this trip.' });
      return;
    }

    const ratingId = crypto.randomUUID();
    await db.execute(
      `INSERT INTO ratings (id, trip_id, rater_id, ratee_id, score, tags_json, comment)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        ratingId,
        trip.id,
        req.user!.userId,
        rateeId,
        parsed.data.score,
        JSON.stringify(parsed.data.tags),
        parsed.data.comment?.trim() || null,
      ]
    );

    // Recalculate ratee rolling rating average
    const stats = await db.queryOne<{ avg_score: number; total: number }>(
      'SELECT AVG(score) AS avg_score, COUNT(*) AS total FROM ratings WHERE ratee_id = ?',
      [rateeId]
    );
    if (stats) {
      await db.execute('UPDATE users SET rating_avg = ?, rating_count = ?, updated_at = ? WHERE id = ?', [
        roundMoney(Number(stats.avg_score)),
        Number(stats.total),
        new Date().toISOString(),
        rateeId,
      ]);
    }

    const rating = await db.queryOne('SELECT * FROM ratings WHERE id = ?', [ratingId]);
    res.status(201).json({ rating });
  });

  return router;
}
