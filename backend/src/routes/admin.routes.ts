import crypto from 'crypto';
import { Router, Response } from 'express';
import { z } from 'zod';
import { roundMoney } from '@kaf/shared';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware, requireRole } from '../middleware/auth';
import { RealtimeService } from '../services/realtime';
import { notifyUser } from '../services/notifications';
import { logAudit } from '../services/audit';

const verificationDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED']),
  notes: z.string().min(2).max(500),
});

const userStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  reason: z.string().max(300).optional(),
});

const payoutDecisionSchema = z.object({
  decision: z.enum(['PAID', 'REJECTED']),
  notes: z.string().max(300).optional(),
});

export function createAdminRouter(db: KafDatabase, realtime: RealtimeService): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // GET /api/v1/admin/overview (Admin & Support KPIs)
  router.get(
    '/overview',
    requireAuth,
    requireRole('admin', 'support'),
    async (_req: AuthenticatedRequest, res: Response) => {
      const [
        tripStats,
        paymentStats,
        riderStats,
        userStats,
        sosStats,
        ticketStats,
        paymentBreakdown,
        serviceBreakdown,
      ] = await Promise.all([
        db.queryOne<{
          total_trips: number;
          completed_trips: number;
          active_trips: number;
          cancelled_trips: number;
          gross_revenue_ghs: number;
          platform_commission_ghs: number;
        }>(
          `SELECT
            COUNT(*) AS total_trips,
            SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) AS completed_trips,
            SUM(CASE WHEN status IN ('REQUESTED','ACCEPTED','ARRIVED','IN_PROGRESS') THEN 1 ELSE 0 END) AS active_trips,
            SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled_trips,
            COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN total_fare_ghs ELSE 0 END), 0) AS gross_revenue_ghs,
            COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN commission_ghs ELSE 0 END), 0) AS platform_commission_ghs
           FROM trips`
        ),
        db.queryOne<{ paid_volume_ghs: number; momo_volume_ghs: number; cash_volume_ghs: number }>(
          `SELECT
            COALESCE(SUM(CASE WHEN status = 'PAID' THEN amount_ghs ELSE 0 END), 0) AS paid_volume_ghs,
            COALESCE(SUM(CASE WHEN status = 'PAID' AND method != 'CASH' THEN amount_ghs ELSE 0 END), 0) AS momo_volume_ghs,
            COALESCE(SUM(CASE WHEN status = 'PAID' AND method = 'CASH' THEN amount_ghs ELSE 0 END), 0) AS cash_volume_ghs
           FROM payments`
        ),
        db.queryOne<{
          total_riders: number;
          verified_riders: number;
          pending_verifications: number;
          online_riders: number;
        }>(
          `SELECT
            COUNT(*) AS total_riders,
            SUM(CASE WHEN verification_status = 'APPROVED' THEN 1 ELSE 0 END) AS verified_riders,
            SUM(CASE WHEN verification_status = 'PENDING' THEN 1 ELSE 0 END) AS pending_verifications,
            SUM(CASE WHEN is_online = 1 AND verification_status = 'APPROVED' THEN 1 ELSE 0 END) AS online_riders
           FROM rider_profiles`
        ),
        db.queryOne<{ total_passengers: number }>(
          `SELECT COUNT(*) AS total_passengers FROM users WHERE role = 'passenger'`
        ),
        db.queryOne<{ active_sos: number }>(
          `SELECT COUNT(*) AS active_sos FROM sos_alerts WHERE status IN ('ACTIVE','ACKNOWLEDGED')`
        ),
        db.queryOne<{ open_tickets: number }>(
          `SELECT COUNT(*) AS open_tickets FROM support_tickets WHERE status IN ('OPEN','IN_PROGRESS')`
        ),
        db.query<{ method: string; count: number; total_ghs: number }>(
          `SELECT method, COUNT(*) AS count, COALESCE(SUM(amount_ghs), 0) AS total_ghs
           FROM payments WHERE status = 'PAID'
           GROUP BY method`
        ),
        db.query<{ service_type: string; count: number; total_ghs: number }>(
          `SELECT service_type, COUNT(*) AS count, COALESCE(SUM(total_fare_ghs), 0) AS total_ghs
           FROM trips
           GROUP BY service_type`
        ),
      ]);

      res.json({
        kpis: {
          totalTrips: Number(tripStats?.total_trips ?? 0),
          completedTrips: Number(tripStats?.completed_trips ?? 0),
          activeTrips: Number(tripStats?.active_trips ?? 0),
          cancelledTrips: Number(tripStats?.cancelled_trips ?? 0),
          grossRevenueGhs: roundMoney(Number(tripStats?.gross_revenue_ghs ?? 0)),
          platformCommissionGhs: roundMoney(Number(tripStats?.platform_commission_ghs ?? 0)),
          paidVolumeGhs: roundMoney(Number(paymentStats?.paid_volume_ghs ?? 0)),
          momoVolumeGhs: roundMoney(Number(paymentStats?.momo_volume_ghs ?? 0)),
          cashVolumeGhs: roundMoney(Number(paymentStats?.cash_volume_ghs ?? 0)),
          totalRiders: Number(riderStats?.total_riders ?? 0),
          verifiedRiders: Number(riderStats?.verified_riders ?? 0),
          pendingVerifications: Number(riderStats?.pending_verifications ?? 0),
          onlineRiders: Number(riderStats?.online_riders ?? 0),
          totalPassengers: Number(userStats?.total_passengers ?? 0),
          activeSosAlerts: Number(sosStats?.active_sos ?? 0),
          openSupportTickets: Number(ticketStats?.open_tickets ?? 0),
        },
        paymentBreakdown,
        serviceBreakdown,
      });
    }
  );

  // GET /api/v1/admin/live-map (Online Accra Bikes + Active Trips + Active SOS)
  router.get(
    '/live-map',
    requireAuth,
    requireRole('admin', 'support'),
    async (_req: AuthenticatedRequest, res: Response) => {
      const [riders, activeTrips, activeSos] = await Promise.all([
        db.query(
          `SELECT rp.user_id, u.full_name, u.phone, u.rating_avg,
                  rp.is_online, rp.is_available, rp.verification_status,
                  rp.current_lat, rp.current_lng, rp.current_heading, rp.last_location_at,
                  m.plate_number, m.make, m.model, m.color
           FROM rider_profiles rp
           JOIN users u ON u.id = rp.user_id
           LEFT JOIN motorbikes m ON m.rider_user_id = rp.user_id AND m.is_active = 1
           WHERE rp.current_lat IS NOT NULL AND rp.current_lng IS NOT NULL`
        ),
        db.query(
          `SELECT t.*, p.full_name AS passenger_name, r.full_name AS rider_name, m.plate_number AS bike_plate
           FROM trips t
           JOIN users p ON p.id = t.passenger_id
           LEFT JOIN users r ON r.id = t.rider_id
           LEFT JOIN motorbikes m ON m.id = t.motorbike_id
           WHERE t.status IN ('REQUESTED','ACCEPTED','ARRIVED','IN_PROGRESS')
           ORDER BY t.requested_at DESC`
        ),
        db.query(
          `SELECT s.*, u.full_name AS user_name, u.phone AS user_phone, t.booking_code
           FROM sos_alerts s
           JOIN users u ON u.id = s.triggered_by_user_id
           LEFT JOIN trips t ON t.id = s.trip_id
           WHERE s.status IN ('ACTIVE','ACKNOWLEDGED')`
        ),
      ]);

      res.json({ riders, activeTrips, activeSos });
    }
  );

  // GET /api/v1/admin/verifications (Independent Rider KYC + Owned Bike Queue)
  router.get(
    '/verifications',
    requireAuth,
    requireRole('admin', 'support'),
    async (_req: AuthenticatedRequest, res: Response) => {
      const riders = await db.query(
        `SELECT rp.*,
                u.full_name, u.phone, u.email, u.status AS user_status, u.rating_avg, u.created_at AS user_created_at,
                m.id AS bike_id, m.make, m.model, m.year, m.color, m.plate_number,
                m.insurance_policy_number, m.insurance_expiry,
                m.roadworthy_cert_number, m.roadworthy_expiry, m.bike_photo_url
         FROM rider_profiles rp
         JOIN users u ON u.id = rp.user_id
         LEFT JOIN motorbikes m ON m.rider_user_id = rp.user_id AND m.is_active = 1
         ORDER BY
           CASE rp.verification_status
             WHEN 'PENDING' THEN 0
             WHEN 'UNSUBMITTED' THEN 1
             WHEN 'REJECTED' THEN 2
             WHEN 'SUSPENDED' THEN 3
             ELSE 4
           END,
           rp.updated_at DESC`
      );
      res.json({ verifications: riders });
    }
  );

  // POST /api/v1/admin/verifications/:riderId/decision (Admin Only)
  router.post(
    '/verifications/:riderId/decision',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = verificationDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Decision and verification notes are required.' });
        return;
      }

      const riderId = String(req.params.riderId);
      const existing = await db.queryOne('SELECT user_id FROM rider_profiles WHERE user_id = ?', [riderId]);
      if (!existing) {
        res.status(404).json({ error: 'Rider profile not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      const forceOffline = parsed.data.decision !== 'APPROVED';

      await db.execute(
        `UPDATE rider_profiles
         SET verification_status = ?,
             verification_notes = ?,
             verified_by = ?,
             verified_at = ?,
             is_online = CASE WHEN ? = 1 THEN 0 ELSE is_online END,
             updated_at = ?
         WHERE user_id = ?`,
        [
          parsed.data.decision,
          parsed.data.notes.trim(),
          req.user!.userId,
          nowIso,
          forceOffline ? 1 : 0,
          nowIso,
          riderId,
        ]
      );

      await logAudit(db, {
        actorUserId: req.user!.userId,
        action: `RIDER_VERIFICATION_${parsed.data.decision}`,
        targetType: 'rider_profile',
        targetId: riderId,
        details: parsed.data,
        ipAddress: req.ip,
      });

      await notifyUser(db, realtime, {
        userId: riderId,
        title: `Rider Verification ${parsed.data.decision}`,
        body: parsed.data.notes.trim(),
        category: 'VERIFICATION',
        data: { status: parsed.data.decision },
      });

      const updated = await db.queryOne('SELECT * FROM rider_profiles WHERE user_id = ?', [riderId]);
      realtime.emitToUser(riderId, 'rider:verification_updated', updated);
      res.json({ profile: updated });
    }
  );

  // GET /api/v1/admin/users
  router.get('/users', requireAuth, requireRole('admin', 'support'), async (_req: AuthenticatedRequest, res: Response) => {
    const users = await db.query(
      `SELECT u.id, u.full_name, u.phone, u.email, u.role, u.status, u.phone_verified,
              u.rating_avg, u.rating_count, u.region_id, u.created_at,
              rp.verification_status, rp.is_online, rp.wallet_balance_ghs, rp.total_trips
       FROM users u
       LEFT JOIN rider_profiles rp ON rp.user_id = u.id
       ORDER BY u.created_at DESC
       LIMIT 200`
    );
    res.json({ users });
  });

  // PATCH /api/v1/admin/users/:id/status (Admin Only)
  router.patch(
    '/users/:id/status',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = userStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid status update.' });
        return;
      }

      const targetId = String(req.params.id);
      if (targetId === req.user!.userId) {
        res.status(400).json({ error: 'You cannot suspend your own admin account.' });
        return;
      }

      const nowIso = new Date().toISOString();
      await db.execute('UPDATE users SET status = ?, updated_at = ? WHERE id = ?', [
        parsed.data.status,
        nowIso,
        targetId,
      ]);

      if (parsed.data.status === 'SUSPENDED') {
        await db.execute('UPDATE rider_profiles SET is_online = 0, updated_at = ? WHERE user_id = ?', [
          nowIso,
          targetId,
        ]);
      }

      await logAudit(db, {
        actorUserId: req.user!.userId,
        action: `USER_STATUS_${parsed.data.status}`,
        targetType: 'user',
        targetId,
        details: parsed.data,
        ipAddress: req.ip,
      });

      const updated = await db.queryOne(
        'SELECT id, full_name, phone, email, role, status FROM users WHERE id = ?',
        [targetId]
      );
      res.json({ user: updated });
    }
  );

  // GET /api/v1/admin/payments
  router.get('/payments', requireAuth, requireRole('admin', 'support'), async (_req: AuthenticatedRequest, res: Response) => {
    const payments = await db.query(
      `SELECT p.*, t.booking_code, t.service_type,
              u1.full_name AS payer_name, u2.full_name AS rider_name
       FROM payments p
       JOIN trips t ON t.id = p.trip_id
       JOIN users u1 ON u1.id = p.payer_id
       LEFT JOIN users u2 ON u2.id = p.rider_id
       ORDER BY p.created_at DESC
       LIMIT 100`
    );
    res.json({ payments });
  });

  // GET /api/v1/admin/payouts
  router.get('/payouts', requireAuth, requireRole('admin', 'support'), async (_req: AuthenticatedRequest, res: Response) => {
    const payouts = await db.query(
      `SELECT pr.*, u.full_name AS rider_name, u.phone AS rider_phone
       FROM payout_requests pr
       JOIN users u ON u.id = pr.rider_user_id
       ORDER BY CASE pr.status WHEN 'PENDING' THEN 0 ELSE 1 END, pr.created_at DESC
       LIMIT 100`
    );
    res.json({ payouts });
  });

  // POST /api/v1/admin/payouts/:id/decision (Admin approves/pays or rejects rider MoMo withdrawal)
  router.post(
    '/payouts/:id/decision',
    requireAuth,
    requireRole('admin'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = payoutDecisionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid payout decision is required.' });
        return;
      }

      const payout = await db.queryOne<{
        id: string;
        rider_user_id: string;
        amount_ghs: number;
        status: string;
        momo_network: string;
        momo_number: string;
      }>('SELECT * FROM payout_requests WHERE id = ?', [req.params.id]);

      if (!payout || payout.status !== 'PENDING') {
        res.status(400).json({ error: 'Payout request not found or already processed.' });
        return;
      }

      const nowIso = new Date().toISOString();
      await db.execute(
        `UPDATE payout_requests SET status = ?, processed_by = ?, notes = ?, processed_at = ? WHERE id = ?`,
        [parsed.data.decision, req.user!.userId, parsed.data.notes ?? null, nowIso, payout.id]
      );

      // Refund rider wallet if payout rejected
      if (parsed.data.decision === 'REJECTED') {
        const rp = await db.queryOne<{ wallet_balance_ghs: number }>(
          'SELECT wallet_balance_ghs FROM rider_profiles WHERE user_id = ?',
          [payout.rider_user_id]
        );
        const refundedBalance = roundMoney(Number(rp?.wallet_balance_ghs ?? 0) + Number(payout.amount_ghs));
        await db.execute('UPDATE rider_profiles SET wallet_balance_ghs = ?, updated_at = ? WHERE user_id = ?', [
          refundedBalance,
          nowIso,
          payout.rider_user_id,
        ]);
        await db.execute(
          `INSERT INTO wallet_transactions (id, rider_user_id, type, amount_ghs, balance_after_ghs, description)
           VALUES (?, ?, 'REFUND_ADJUSTMENT', ?, ?, ?)`,
          [
            crypto.randomUUID(),
            payout.rider_user_id,
            Number(payout.amount_ghs),
            refundedBalance,
            `Payout request rejected & refunded (${parsed.data.notes || 'Admin review'})`,
          ]
        );
      }

      await notifyUser(db, realtime, {
        userId: payout.rider_user_id,
        title: parsed.data.decision === 'PAID' ? 'MoMo Payout Disbursed!' : 'Payout Request Rejected',
        body:
          parsed.data.decision === 'PAID'
            ? `GH₵ ${Number(payout.amount_ghs).toFixed(2)} sent to your ${payout.momo_network} MoMo (${payout.momo_number}).`
            : `Your GH₵ ${Number(payout.amount_ghs).toFixed(2)} payout request was rejected and refunded to your wallet.`,
        category: 'PAYMENT',
      });

      await logAudit(db, {
        actorUserId: req.user!.userId,
        action: `PAYOUT_${parsed.data.decision}`,
        targetType: 'payout_request',
        targetId: payout.id,
        details: parsed.data,
        ipAddress: req.ip,
      });

      const updated = await db.queryOne('SELECT * FROM payout_requests WHERE id = ?', [payout.id]);
      res.json({ payout: updated });
    }
  );

  // GET /api/v1/admin/audit-logs
  router.get('/audit-logs', requireAuth, requireRole('admin'), async (_req: AuthenticatedRequest, res: Response) => {
    const logs = await db.query(
      `SELECT al.*, u.full_name AS actor_name, u.role AS actor_role
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_user_id
       ORDER BY al.created_at DESC
       LIMIT 100`
    );
    res.json({ logs });
  });

  return router;
}
