import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import {
  MoMoNetwork,
  normalizeGhanaPhone,
  PaymentMethod,
  paymentMethodToMoMoNetwork,
  roundMoney,
} from '@kaf/shared';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware } from '../middleware/auth';
import { RealtimeService } from '../services/realtime';
import { initiateMobileMoneyCharge, verifyPaystackSignature } from '../services/paymentProvider';
import { notifyUser } from '../services/notifications';

const initiateMoMoSchema = z.object({
  tripId: z.string().min(1),
  method: z.enum(['MOMO_MTN', 'MOMO_TELECEL', 'MOMO_AT', 'CARD']).optional(),
  momoPhone: z.string().min(9).max(20).optional(),
  momoNetwork: z.enum(['MTN', 'TELECEL', 'AIRTELTIGO']).optional(),
});

const confirmPaymentSchema = z.object({
  outcome: z.enum(['APPROVE', 'FAIL']).default('APPROVE'),
});

export function createPaymentsRouter(db: KafDatabase, realtime: RealtimeService): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  async function settlePaidDigitalPayment(paymentId: string): Promise<Record<string, unknown> | null> {
    const payment = await db.queryOne<{
      id: string;
      trip_id: string;
      payer_id: string;
      rider_id: string | null;
      amount_ghs: number;
      method: string;
      status: string;
      platform_commission_ghs: number;
      rider_net_ghs: number;
    }>('SELECT * FROM payments WHERE id = ?', [paymentId]);

    if (!payment || payment.status === 'PAID') {
      return payment;
    }

    const nowIso = new Date().toISOString();
    await db.execute(
      `UPDATE payments SET status = 'PAID', paid_at = ?, updated_at = ? WHERE id = ?`,
      [nowIso, nowIso, payment.id]
    );

    const trip = await db.queryOne<{ id: string; booking_code: string; rider_id: string | null }>(
      'SELECT id, booking_code, rider_id FROM trips WHERE id = ?',
      [payment.trip_id]
    );
    const riderId = payment.rider_id || trip?.rider_id || null;

    await db.execute(
      `UPDATE trips SET payment_status = 'PAID', updated_at = ? WHERE id = ?`,
      [nowIso, payment.trip_id]
    );

    // Credit rider's KAF Wallet with 85% net earning (digital payment)
    if (riderId) {
      const rp = await db.queryOne<{ wallet_balance_ghs: number }>(
        'SELECT wallet_balance_ghs FROM rider_profiles WHERE user_id = ?',
        [riderId]
      );
      const newBalance = roundMoney(Number(rp?.wallet_balance_ghs ?? 0) + Number(payment.rider_net_ghs));
      await db.execute(
        `UPDATE rider_profiles SET wallet_balance_ghs = ?, updated_at = ? WHERE user_id = ?`,
        [newBalance, nowIso, riderId]
      );
      await db.execute(
        `INSERT INTO wallet_transactions (id, rider_user_id, trip_id, payment_id, type, amount_ghs, balance_after_ghs, description)
         VALUES (?, ?, ?, ?, 'TRIP_EARNING', ?, ?, ?)`,
        [
          crypto.randomUUID(),
          riderId,
          payment.trip_id,
          payment.id,
          Number(payment.rider_net_ghs),
          newBalance,
          `${payment.method} payment received for ${trip?.booking_code ?? payment.trip_id} (Net 85%)`,
        ]
      );

      await notifyUser(db, realtime, {
        userId: riderId,
        title: 'Mobile Money Payment Credited',
        body: `GH₵ ${Number(payment.rider_net_ghs).toFixed(2)} credited to your KAF Wallet for ${trip?.booking_code ?? 'trip'}.`,
        category: 'PAYMENT',
        data: { tripId: payment.trip_id, paymentId: payment.id },
      });
    }

    await notifyUser(db, realtime, {
      userId: payment.payer_id,
      title: 'Payment Confirmed',
      body: `Your GH₵ ${Number(payment.amount_ghs).toFixed(2)} payment for ${trip?.booking_code ?? 'trip'} succeeded.`,
      category: 'PAYMENT',
      data: { tripId: payment.trip_id, paymentId: payment.id },
    });

    const settled = await db.queryOne('SELECT * FROM payments WHERE id = ?', [payment.id]);
    realtime.emitToUser(payment.payer_id, 'payment:updated', settled);
    if (riderId) realtime.emitToUser(riderId, 'payment:updated', settled);
    realtime.emitToOps('admin:payment_updated', settled);
    return settled;
  }

  // POST /api/v1/payments/momo/initiate
  router.post('/momo/initiate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = initiateMoMoSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Mobile Money payment request.', details: parsed.error.flatten() });
      return;
    }

    const trip = await db.queryOne<{
      id: string;
      booking_code: string;
      passenger_id: string;
      rider_id: string | null;
      total_fare_ghs: number;
      commission_ghs: number;
      rider_earnings_ghs: number;
      payment_method: PaymentMethod;
      payment_status: string;
    }>('SELECT * FROM trips WHERE id = ?', [parsed.data.tripId]);

    if (!trip) {
      res.status(404).json({ error: 'Trip not found.' });
      return;
    }
    if (trip.passenger_id !== req.user!.userId && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Only the passenger can initiate payment for this trip.' });
      return;
    }
    if (trip.payment_status === 'PAID') {
      res.status(400).json({ error: 'This trip has already been paid.' });
      return;
    }

    const payer = await db.queryOne<{ email: string | null; phone: string }>(
      'SELECT email, phone FROM users WHERE id = ?',
      [trip.passenger_id]
    );

    const method: PaymentMethod = parsed.data.method || (trip.payment_method === 'CASH' ? 'MOMO_MTN' : trip.payment_method);
    const network: MoMoNetwork =
      parsed.data.momoNetwork || paymentMethodToMoMoNetwork(method) || 'MTN';
    const momoPhone = normalizeGhanaPhone(parsed.data.momoPhone || payer?.phone || req.user!.phone);
    const reference = `KAF-${network}-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    const chargeResult = await initiateMobileMoneyCharge({
      reference,
      amountGhs: Number(trip.total_fare_ghs),
      email: payer?.email || 'passenger@kaf.gh',
      momoPhone,
      momoNetwork: network,
      method,
    });

    const paymentId = crypto.randomUUID();
    await db.execute(
      `INSERT INTO payments (
        id, reference, trip_id, payer_id, rider_id, amount_ghs, currency_code,
        method, provider, momo_network, momo_phone, status, provider_response_json,
        platform_commission_ghs, rider_net_ghs
      ) VALUES (?, ?, ?, ?, ?, ?, 'GHS', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        paymentId,
        reference,
        trip.id,
        trip.passenger_id,
        trip.rider_id,
        trip.total_fare_ghs,
        method,
        chargeResult.provider,
        network,
        momoPhone,
        chargeResult.status,
        JSON.stringify(chargeResult.rawResponse),
        trip.commission_ghs,
        trip.rider_earnings_ghs,
      ]
    );

    // Sync trip payment_method if passenger switched from Cash to MoMo
    await db.execute('UPDATE trips SET payment_method = ?, updated_at = ? WHERE id = ?', [
      method,
      new Date().toISOString(),
      trip.id,
    ]);

    const payment = await db.queryOne('SELECT * FROM payments WHERE id = ?', [paymentId]);
    res.status(201).json({
      payment,
      promptMessage: chargeResult.promptMessage,
    });
  });

  // POST /api/v1/payments/:id/confirm (Sandbox MoMo PIN approval/decline simulation)
  router.post('/:id/confirm', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = confirmPaymentSchema.safeParse(req.body || {});
    const outcome = parsed.success ? parsed.data.outcome : 'APPROVE';

    const payment = await db.queryOne<{
      id: string;
      trip_id: string;
      payer_id: string;
      status: string;
    }>('SELECT id, trip_id, payer_id, status FROM payments WHERE id = ?', [req.params.id]);

    if (!payment) {
      res.status(404).json({ error: 'Payment transaction not found.' });
      return;
    }
    if (payment.payer_id !== req.user!.userId && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to confirm this payment.' });
      return;
    }
    if (payment.status === 'PAID') {
      const existing = await db.queryOne('SELECT * FROM payments WHERE id = ?', [payment.id]);
      res.json({ payment: existing });
      return;
    }

    if (outcome === 'FAIL') {
      const nowIso = new Date().toISOString();
      await db.execute(`UPDATE payments SET status = 'FAILED', updated_at = ? WHERE id = ?`, [
        nowIso,
        payment.id,
      ]);
      await db.execute(`UPDATE trips SET payment_status = 'FAILED', updated_at = ? WHERE id = ?`, [
        nowIso,
        payment.trip_id,
      ]);
      const failed = await db.queryOne('SELECT * FROM payments WHERE id = ?', [payment.id]);
      res.json({ payment: failed, message: 'MoMo prompt was declined or timed out. You can retry or switch to Cash.' });
      return;
    }

    const settled = await settlePaidDigitalPayment(payment.id);
    res.json({ payment: settled });
  });

  // POST /api/v1/payments/webhook/paystack (Production Paystack Ghana Webhook)
  router.post('/webhook/paystack', async (req: Request, res: Response) => {
    const signature = req.headers['x-paystack-signature'] as string | undefined;
    const rawBody = JSON.stringify(req.body);
    if (!verifyPaystackSignature(rawBody, signature)) {
      res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
      return;
    }

    const event = req.body as { event?: string; data?: { reference?: string } };
    if (event.event === 'charge.success' && event.data?.reference) {
      const payment = await db.queryOne<{ id: string }>('SELECT id FROM payments WHERE reference = ?', [
        event.data.reference,
      ]);
      if (payment) {
        await settlePaidDigitalPayment(payment.id);
      }
    }
    res.json({ received: true });
  });

  // GET /api/v1/payments/my
  router.get('/my', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const payments = await db.query(
      `SELECT p.*, t.booking_code, t.service_type, t.pickup_address, t.dropoff_address
       FROM payments p
       JOIN trips t ON t.id = p.trip_id
       WHERE p.payer_id = ? OR p.rider_id = ?
       ORDER BY p.created_at DESC
       LIMIT 50`,
      [req.user!.userId, req.user!.userId]
    );
    res.json({ payments });
  });

  return router;
}
