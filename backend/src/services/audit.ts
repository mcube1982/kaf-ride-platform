import crypto from 'crypto';
import { KafDatabase } from '../db/database';

export async function logAudit(
  db: KafDatabase,
  params: {
    actorUserId?: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    details?: Record<string, unknown>;
    ipAddress?: string | null;
  }
): Promise<void> {
  await db.execute(
    `INSERT INTO audit_logs (id, actor_user_id, action, target_type, target_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      params.actorUserId ?? null,
      params.action,
      params.targetType,
      params.targetId ?? null,
      JSON.stringify(params.details ?? {}),
      params.ipAddress ?? null,
    ]
  );
}
