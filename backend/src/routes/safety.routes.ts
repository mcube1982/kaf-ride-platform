import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { GHANA_EMERGENCY_NUMBERS } from '@kaf/shared';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware, requireRole } from '../middleware/auth';
import { RealtimeService } from '../services/realtime';
import { notifyUser, sendSms } from '../services/notifications';
import { logAudit } from '../services/audit';

const sosCreateSchema = z.object({
  tripId: z.string().optional().nullable(),
  lat: z.number().default(5.6037),
  lng: z.number().default(-0.187),
  locationLabel: z.string().max(200).optional(),
  description: z.string().max(400).optional().default('Emergency SOS button activated!'),
});

const sosUpdateSchema = z.object({
  status: z.enum(['ACKNOWLEDGED', 'RESOLVED']),
  resolutionNotes: z.string().max(500).optional(),
});

export function createSafetyRouter(db: KafDatabase, realtime: RealtimeService): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // GET /api/v1/safety/emergency-numbers
  router.get('/emergency-numbers', (_req: Request, res: Response) => {
    res.json({ country: 'Ghana', numbers: GHANA_EMERGENCY_NUMBERS });
  });

  // POST /api/v1/safety/sos (One-Tap Emergency Panic Alert)
  router.post('/sos', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = sosCreateSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid SOS payload.', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const alertId = crypto.randomUUID();
    const nowIso = new Date().toISOString();

    await db.execute(
      `INSERT INTO sos_alerts (id, trip_id, triggered_by_user_id, lat, lng, location_label, description, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
      [
        alertId,
        d.tripId ?? null,
        req.user!.userId,
        d.lat,
        d.lng,
        d.locationLabel ?? `GPS (${d.lat.toFixed(4)}, ${d.lng.toFixed(4)})`,
        d.description,
        nowIso,
      ]
    );

    const hydratedAlert = await db.queryOne<Record<string, unknown>>(
      `SELECT s.*,
              u.full_name AS user_name, u.phone AS user_phone, u.role AS user_role,
              u.emergency_contact_name, u.emergency_contact_phone,
              t.booking_code, t.pickup_address, t.dropoff_address,
              m.plate_number AS bike_plate
       FROM sos_alerts s
       JOIN users u ON u.id = s.triggered_by_user_id
       LEFT JOIN trips t ON t.id = s.trip_id
       LEFT JOIN motorbikes m ON m.id = t.motorbike_id
       WHERE s.id = ?`,
      [alertId]
    );

    // Broadcast instant RED ALERT to Admin & Support Dashboard
    realtime.emitToOps('admin:sos_alert', hydratedAlert);

    // Notify Emergency Contact via SMS if configured
    if (hydratedAlert?.emergency_contact_phone) {
      await sendSms(
        String(hydratedAlert.emergency_contact_phone),
        `KAF EMERGENCY ALERT: ${hydratedAlert.user_name} triggered SOS at ${hydratedAlert.location_label}. Trip: ${
          hydratedAlert.booking_code || 'N/A'
        }, Bike: ${hydratedAlert.bike_plate || 'N/A'}. Ghana Police: 191.`
      );
    }

    await notifyUser(db, realtime, {
      userId: req.user!.userId,
      title: 'SOS Emergency Alert Sent',
      body: 'KAF Accra 24/7 Safety Team has received your live GPS location and is responding immediately.',
      category: 'SAFETY',
      data: { alertId },
    });

    res.status(201).json({
      alert: hydratedAlert,
      emergencyNumbers: GHANA_EMERGENCY_NUMBERS,
    });
  });

  // GET /api/v1/safety/sos
  router.get('/sos', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const isOps = req.user!.role === 'admin' || req.user!.role === 'support';
    const alerts = await db.query(
      `SELECT s.*,
              u.full_name AS user_name, u.phone AS user_phone, u.role AS user_role,
              u.emergency_contact_name, u.emergency_contact_phone,
              t.booking_code, t.pickup_address, t.dropoff_address,
              m.plate_number AS bike_plate,
              res.full_name AS resolved_by_name
       FROM sos_alerts s
       JOIN users u ON u.id = s.triggered_by_user_id
       LEFT JOIN trips t ON t.id = s.trip_id
       LEFT JOIN motorbikes m ON m.id = t.motorbike_id
       LEFT JOIN users res ON res.id = s.resolved_by
       ${isOps ? '' : 'WHERE s.triggered_by_user_id = ?'}
       ORDER BY CASE s.status WHEN 'ACTIVE' THEN 0 WHEN 'ACKNOWLEDGED' THEN 1 ELSE 2 END, s.created_at DESC
       LIMIT 100`,
      isOps ? [] : [req.user!.userId]
    );

    res.json({ alerts });
  });

  // PATCH /api/v1/safety/sos/:id (Admin/Support acknowledge or resolve)
  router.patch(
    '/sos/:id',
    requireAuth,
    requireRole('admin', 'support'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = sosUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid SOS update.' });
        return;
      }

      const existing = await db.queryOne<{ id: string; triggered_by_user_id: string }>(
        'SELECT id, triggered_by_user_id FROM sos_alerts WHERE id = ?',
        [req.params.id]
      );
      if (!existing) {
        res.status(404).json({ error: 'SOS alert not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      await db.execute(
        `UPDATE sos_alerts
         SET status = ?, resolved_by = ?, resolution_notes = COALESCE(?, resolution_notes),
             resolved_at = CASE WHEN ? = 'RESOLVED' THEN ? ELSE resolved_at END
         WHERE id = ?`,
        [
          parsed.data.status,
          req.user!.userId,
          parsed.data.resolutionNotes ?? null,
          parsed.data.status,
          nowIso,
          existing.id,
        ]
      );

      await logAudit(db, {
        actorUserId: req.user!.userId,
        action: `SOS_${parsed.data.status}`,
        targetType: 'sos_alert',
        targetId: existing.id,
        details: parsed.data,
        ipAddress: req.ip,
      });

      await notifyUser(db, realtime, {
        userId: existing.triggered_by_user_id,
        title: `SOS Alert ${parsed.data.status === 'RESOLVED' ? 'Resolved' : 'Acknowledged'}`,
        body: parsed.data.resolutionNotes || 'KAF Safety Team has updated your emergency incident.',
        category: 'SAFETY',
        data: { alertId: existing.id },
      });

      const updated = await db.queryOne('SELECT * FROM sos_alerts WHERE id = ?', [existing.id]);
      realtime.emitToOps('admin:sos_updated', updated);
      res.json({ alert: updated });
    }
  );

  return router;
}
