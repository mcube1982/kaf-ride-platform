import crypto from 'crypto';
import { KafDatabase } from '../db/database';
import { RealtimeService } from './realtime';
import { config } from '../config';

export type NotificationCategory =
  | 'TRIP'
  | 'PAYMENT'
  | 'VERIFICATION'
  | 'SAFETY'
  | 'SUPPORT'
  | 'SYSTEM';

export async function notifyUser(
  db: KafDatabase,
  realtime: RealtimeService,
  params: {
    userId: string;
    title: string;
    body: string;
    category: NotificationCategory;
    data?: Record<string, unknown>;
  }
): Promise<void> {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  await db.execute(
    `INSERT INTO notifications (id, user_id, title, body, category, data_json, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    [id, params.userId, params.title, params.body, params.category, JSON.stringify(params.data ?? {}), createdAt]
  );

  realtime.emitToUser(params.userId, 'notification:new', {
    id,
    title: params.title,
    body: params.body,
    category: params.category,
    data: params.data ?? {},
    is_read: 0,
    created_at: createdAt,
  });

  // Production Push Hook (FCM / Expo Push)
  if (config.fcmServerKey) {
    const user = await db.queryOne<{ push_token: string | null }>(
      'SELECT push_token FROM users WHERE id = ?',
      [params.userId]
    );
    if (user?.push_token) {
      // Production integration point for Expo Push / Firebase Cloud Messaging
      console.log(`[PUSH->${user.push_token}] ${params.title}: ${params.body}`);
    }
  }
}

export async function sendSms(phone: string, message: string): Promise<{ provider: string; sent: boolean }> {
  if (config.smsProvider === 'hubtel' && config.hubtelClientId && config.hubtelClientSecret) {
    try {
      const auth = Buffer.from(`${config.hubtelClientId}:${config.hubtelClientSecret}`).toString('base64');
      const res = await fetch('https://smsc.hubtel.com/v1/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          From: config.hubtelSenderId,
          To: phone.replace('+', ''),
          Content: message,
        }),
      });
      return { provider: 'hubtel', sent: res.ok };
    } catch (err) {
      console.error('[Hubtel SMS Error]', err);
      return { provider: 'hubtel', sent: false };
    }
  }

  // Dev / Sandbox console SMS logger
  if (config.nodeEnv !== 'test') {
    console.log(`[KAF SMS -> ${phone}] ${message}`);
  }
  return { provider: 'console', sent: true };
}
