import crypto from 'crypto';
import { Router, Response } from 'express';
import { z } from 'zod';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware, requireRole } from '../middleware/auth';
import { RealtimeService } from '../services/realtime';
import { notifyUser } from '../services/notifications';

const createTicketSchema = z.object({
  tripId: z.string().optional().nullable(),
  category: z.enum(['PAYMENT', 'LOST_ITEM', 'SAFETY', 'RIDER_ISSUE', 'APP_BUG', 'VERIFICATION', 'OTHER']).default('OTHER'),
  subject: z.string().min(3).max(180),
  description: z.string().min(5).max(1500),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM'),
});

const replySchema = z.object({
  message: z.string().min(1).max(1500),
});

const updateTicketSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  assignToMe: z.boolean().optional(),
});

export function createSupportRouter(db: KafDatabase, realtime: RealtimeService): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // POST /api/v1/support/tickets
  router.post('/tickets', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = createTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a subject and description.', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const ticketId = crypto.randomUUID();
    const ticketCode = `SUP-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();

    await db.execute(
      `INSERT INTO support_tickets (id, ticket_code, user_id, trip_id, category, subject, description, priority, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)`,
      [ticketId, ticketCode, req.user!.userId, d.tripId ?? null, d.category, d.subject.trim(), d.description.trim(), d.priority, nowIso, nowIso]
    );

    const ticket = await db.queryOne(
      `SELECT st.*, u.full_name AS user_name, u.phone AS user_phone, u.role AS user_role, t.booking_code
       FROM support_tickets st
       JOIN users u ON u.id = st.user_id
       LEFT JOIN trips t ON t.id = st.trip_id
       WHERE st.id = ?`,
      [ticketId]
    );

    realtime.emitToOps('admin:ticket_created', ticket);
    res.status(201).json({ ticket });
  });

  // GET /api/v1/support/tickets
  router.get('/tickets', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const isOps = req.user!.role === 'admin' || req.user!.role === 'support';
    const tickets = await db.query(
      `SELECT st.*, u.full_name AS user_name, u.phone AS user_phone, u.role AS user_role,
              a.full_name AS assigned_name, t.booking_code
       FROM support_tickets st
       JOIN users u ON u.id = st.user_id
       LEFT JOIN users a ON a.id = st.assigned_to
       LEFT JOIN trips t ON t.id = st.trip_id
       ${isOps ? '' : 'WHERE st.user_id = ?'}
       ORDER BY CASE st.status WHEN 'OPEN' THEN 0 WHEN 'IN_PROGRESS' THEN 1 ELSE 2 END, st.updated_at DESC
       LIMIT 100`,
      isOps ? [] : [req.user!.userId]
    );

    res.json({ tickets });
  });

  // GET /api/v1/support/tickets/:id
  router.get('/tickets/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ticket = await db.queryOne<{ id: string; user_id: string }>(
      `SELECT st.*, u.full_name AS user_name, u.phone AS user_phone, u.role AS user_role, t.booking_code
       FROM support_tickets st
       JOIN users u ON u.id = st.user_id
       LEFT JOIN trips t ON t.id = st.trip_id
       WHERE st.id = ?`,
      [req.params.id]
    );
    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }
    const isOps = req.user!.role === 'admin' || req.user!.role === 'support';
    if (!isOps && ticket.user_id !== req.user!.userId) {
      res.status(403).json({ error: 'Not authorized to view this ticket.' });
      return;
    }

    const replies = await db.query(
      `SELECT r.*, u.full_name AS sender_name, u.role AS sender_role
       FROM support_ticket_replies r
       JOIN users u ON u.id = r.sender_id
       WHERE r.ticket_id = ?
       ORDER BY r.created_at ASC`,
      [ticket.id]
    );

    res.json({ ticket, replies });
  });

  // POST /api/v1/support/tickets/:id/replies
  router.post('/tickets/:id/replies', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = replySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Reply message cannot be empty.' });
      return;
    }

    const ticket = await db.queryOne<{ id: string; ticket_code: string; user_id: string; status: string }>(
      'SELECT id, ticket_code, user_id, status FROM support_tickets WHERE id = ?',
      [req.params.id]
    );
    if (!ticket) {
      res.status(404).json({ error: 'Support ticket not found.' });
      return;
    }

    const isOps = req.user!.role === 'admin' || req.user!.role === 'support';
    if (!isOps && ticket.user_id !== req.user!.userId) {
      res.status(403).json({ error: 'Not authorized to reply on this ticket.' });
      return;
    }

    const replyId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    await db.execute(
      'INSERT INTO support_ticket_replies (id, ticket_id, sender_id, message, created_at) VALUES (?, ?, ?, ?, ?)',
      [replyId, ticket.id, req.user!.userId, parsed.data.message.trim(), nowIso]
    );

    if (isOps && ticket.status === 'OPEN') {
      await db.execute(
        `UPDATE support_tickets SET status = 'IN_PROGRESS', assigned_to = COALESCE(assigned_to, ?), updated_at = ? WHERE id = ?`,
        [req.user!.userId, nowIso, ticket.id]
      );
    } else {
      await db.execute('UPDATE support_tickets SET updated_at = ? WHERE id = ?', [nowIso, ticket.id]);
    }

    if (isOps && ticket.user_id !== req.user!.userId) {
      await notifyUser(db, realtime, {
        userId: ticket.user_id,
        title: `KAF Support replied on ${ticket.ticket_code}`,
        body: parsed.data.message.trim().slice(0, 140),
        category: 'SUPPORT',
        data: { ticketId: ticket.id },
      });
    }

    const reply = await db.queryOne(
      `SELECT r.*, u.full_name AS sender_name, u.role AS sender_role
       FROM support_ticket_replies r JOIN users u ON u.id = r.sender_id WHERE r.id = ?`,
      [replyId]
    );

    res.status(201).json({ reply });
  });

  // PATCH /api/v1/support/tickets/:id (Support & Admin)
  router.patch(
    '/tickets/:id',
    requireAuth,
    requireRole('admin', 'support'),
    async (req: AuthenticatedRequest, res: Response) => {
      const parsed = updateTicketSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid ticket update.' });
        return;
      }

      const existing = await db.queryOne<{ id: string; ticket_code: string; user_id: string }>(
        'SELECT id, ticket_code, user_id FROM support_tickets WHERE id = ?',
        [req.params.id]
      );
      if (!existing) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      const nowIso = new Date().toISOString();
      await db.execute(
        `UPDATE support_tickets SET
          status = COALESCE(?, status),
          priority = COALESCE(?, priority),
          assigned_to = CASE WHEN ? = 1 THEN ? ELSE assigned_to END,
          updated_at = ?
         WHERE id = ?`,
        [
          parsed.data.status ?? null,
          parsed.data.priority ?? null,
          parsed.data.assignToMe ? 1 : 0,
          req.user!.userId,
          nowIso,
          existing.id,
        ]
      );

      if (parsed.data.status === 'RESOLVED') {
        await notifyUser(db, realtime, {
          userId: existing.user_id,
          title: `Ticket ${existing.ticket_code} Resolved`,
          body: 'Your KAF Customer Support case has been marked as resolved.',
          category: 'SUPPORT',
          data: { ticketId: existing.id },
        });
      }

      const updated = await db.queryOne('SELECT * FROM support_tickets WHERE id = ?', [existing.id]);
      res.json({ ticket: updated });
    }
  );

  return router;
}
