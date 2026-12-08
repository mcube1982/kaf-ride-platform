import { Router, Response } from 'express';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware } from '../middleware/auth';

export function createNotificationsRouter(db: KafDatabase): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // GET /api/v1/notifications
  router.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const notifications = await db.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50',
      [req.user!.userId]
    );
    const unread = await db.queryOne<{ count: number }>(
      'SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND is_read = 0',
      [req.user!.userId]
    );
    res.json({ notifications, unreadCount: Number(unread?.count ?? 0) });
  });

  // PATCH /api/v1/notifications/:id/read
  router.patch('/:id/read', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    await db.execute('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [
      req.params.id,
      req.user!.userId,
    ]);
    res.json({ ok: true });
  });

  // POST /api/v1/notifications/read-all
  router.post('/read-all', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    await db.execute('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user!.userId]);
    res.json({ ok: true });
  });

  return router;
}
