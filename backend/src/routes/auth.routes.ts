import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { isValidPhone, normalizeGhanaPhone, UserRole } from '@kaf/shared';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware, signToken } from '../middleware/auth';
import { sendSms } from '../services/notifications';
import { logAudit } from '../services/audit';
import { config } from '../config';

const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  phone: z.string().min(9).max(20),
  email: z.string().email().optional().or(z.literal('')),
  password: z.string().min(6).max(100),
  role: z.enum(['passenger', 'rider']).default('passenger'),
  regionId: z.string().default('accra-gh'),
  emergencyContactName: z.string().max(120).optional(),
  emergencyContactPhone: z.string().max(20).optional(),
});

const loginSchema = z.object({
  phone: z.string().min(5),
  password: z.string().min(1),
});

const verifyOtpSchema = z.object({
  phone: z.string().min(9),
  code: z.string().length(6),
});

const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  email: z.string().email().optional().nullable(),
  emergencyContactName: z.string().max(120).optional().nullable(),
  emergencyContactPhone: z.string().max(20).optional().nullable(),
  pushToken: z.string().max(255).optional().nullable(),
});

export function createAuthRouter(db: KafDatabase): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  async function issueOtp(phone: string, purpose: string): Promise<string> {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    await db.execute(
      `INSERT INTO otp_codes (id, phone, code, purpose, expires_at) VALUES (?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), phone, code, purpose, expiresAt]
    );
    await sendSms(phone, `Your KAF verification code is ${code}. Valid for 10 minutes.`);
    return code;
  }

  // POST /api/v1/auth/register
  router.post('/register', async (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration input', details: parsed.error.flatten() });
      return;
    }

    const phone = normalizeGhanaPhone(parsed.data.phone);
    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Please provide a valid Ghana phone number (e.g. 0241234567 or +233241234567).' });
      return;
    }

    const existing = await db.queryOne<{ id: string }>('SELECT id FROM users WHERE phone = ?', [phone]);
    if (existing) {
      res.status(409).json({ error: 'An account with this phone number already exists.' });
      return;
    }

    const email = parsed.data.email?.trim() ? parsed.data.email.trim().toLowerCase() : null;
    if (email) {
      const existingEmail = await db.queryOne<{ id: string }>('SELECT id FROM users WHERE email = ?', [email]);
      if (existingEmail) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
    }

    const userId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const ecPhone = parsed.data.emergencyContactPhone
      ? normalizeGhanaPhone(parsed.data.emergencyContactPhone)
      : null;

    await db.execute(
      `INSERT INTO users (
        id, full_name, phone, email, password_hash, role, status, phone_verified,
        region_id, emergency_contact_name, emergency_contact_phone
      ) VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', 0, ?, ?, ?)`,
      [
        userId,
        parsed.data.fullName.trim(),
        phone,
        email,
        passwordHash,
        parsed.data.role,
        parsed.data.regionId,
        parsed.data.emergencyContactName?.trim() || null,
        ecPhone,
      ]
    );

    if (parsed.data.role === 'rider') {
      await db.execute(
        `INSERT INTO rider_profiles (user_id, verification_status, is_online, is_available)
         VALUES (?, 'UNSUBMITTED', 0, 1)`,
        [userId]
      );
    }

    const otpCode = await issueOtp(phone, 'REGISTER');
    const token = signToken({ userId, role: parsed.data.role as UserRole, phone });
    const user = await db.queryOne(
      `SELECT id, full_name, phone, email, role, status, phone_verified, avatar_url,
              rating_avg, rating_count, region_id, emergency_contact_name, emergency_contact_phone, created_at
       FROM users WHERE id = ?`,
      [userId]
    );

    res.status(201).json({
      token,
      user,
      otpSent: true,
      // Returned only in non-production for easy testing without paid SMS gateway
      ...(config.nodeEnv !== 'production' ? { devOtpCode: otpCode } : {}),
    });
  });

  // POST /api/v1/auth/verify-otp
  router.post('/verify-otp', async (req: Request, res: Response) => {
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Phone and 6-digit OTP code are required.' });
      return;
    }

    const phone = normalizeGhanaPhone(parsed.data.phone);
    const otp = await db.queryOne<{ id: string; expires_at: string }>(
      `SELECT id, expires_at FROM otp_codes
       WHERE phone = ? AND code = ? AND consumed_at IS NULL
       ORDER BY created_at DESC LIMIT 1`,
      [phone, parsed.data.code]
    );

    if (!otp || new Date(otp.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Invalid or expired OTP code.' });
      return;
    }

    const nowIso = new Date().toISOString();
    await db.execute('UPDATE otp_codes SET consumed_at = ? WHERE id = ?', [nowIso, otp.id]);
    await db.execute('UPDATE users SET phone_verified = 1, updated_at = ? WHERE phone = ?', [nowIso, phone]);

    res.json({ verified: true, phone });
  });

  // POST /api/v1/auth/resend-otp
  router.post('/resend-otp', async (req: Request, res: Response) => {
    const rawPhone = String(req.body?.phone || '');
    const phone = normalizeGhanaPhone(rawPhone);
    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Invalid phone number.' });
      return;
    }
    const otpCode = await issueOtp(phone, 'VERIFY');
    res.json({
      otpSent: true,
      ...(config.nodeEnv !== 'production' ? { devOtpCode: otpCode } : {}),
    });
  });

  // POST /api/v1/auth/login (supports Ghana phone OR email)
  router.post('/login', async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Phone (or email) and password are required.' });
      return;
    }

    const identifier = parsed.data.phone.trim();
    const isEmail = identifier.includes('@');
    const lookupValue = isEmail ? identifier.toLowerCase() : normalizeGhanaPhone(identifier);

    const user = await db.queryOne<{
      id: string;
      full_name: string;
      phone: string;
      email: string | null;
      password_hash: string;
      role: UserRole;
      status: string;
      phone_verified: number;
      avatar_url: string | null;
      rating_avg: number;
      rating_count: number;
      region_id: string;
      emergency_contact_name: string | null;
      emergency_contact_phone: string | null;
      created_at: string;
    }>(
      isEmail
        ? 'SELECT * FROM users WHERE LOWER(email) = ?'
        : 'SELECT * FROM users WHERE phone = ?',
      [lookupValue]
    );

    if (!user) {
      res.status(401).json({ error: 'Invalid credentials. Please check your phone number and password.' });
      return;
    }
    if (user.status !== 'ACTIVE') {
      res.status(403).json({ error: 'Your KAF account is suspended. Please contact Support.' });
      return;
    }

    const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials. Please check your phone number and password.' });
      return;
    }

    const token = signToken({ userId: user.id, role: user.role, phone: user.phone });
    const { password_hash: _ignored, ...safeUser } = user;

    let riderProfile = null;
    if (user.role === 'rider') {
      riderProfile = await db.queryOne('SELECT * FROM rider_profiles WHERE user_id = ?', [user.id]);
    }

    res.json({ token, user: safeUser, riderProfile });
  });

  // GET /api/v1/auth/me
  router.get('/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const user = await db.queryOne(
      `SELECT id, full_name, phone, email, role, status, phone_verified, avatar_url,
              rating_avg, rating_count, region_id, emergency_contact_name, emergency_contact_phone, created_at
       FROM users WHERE id = ?`,
      [req.user!.userId]
    );
    let riderProfile = null;
    let motorbikes: unknown[] = [];
    if (req.user!.role === 'rider') {
      riderProfile = await db.queryOne('SELECT * FROM rider_profiles WHERE user_id = ?', [req.user!.userId]);
      motorbikes = await db.query('SELECT * FROM motorbikes WHERE rider_user_id = ? ORDER BY created_at DESC', [
        req.user!.userId,
      ]);
    }
    res.json({ user, riderProfile, motorbikes });
  });

  // PATCH /api/v1/auth/me
  router.patch('/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const ecPhone = d.emergencyContactPhone
      ? normalizeGhanaPhone(d.emergencyContactPhone)
      : d.emergencyContactPhone;

    await db.execute(
      `UPDATE users SET
        full_name = COALESCE(?, full_name),
        email = COALESCE(?, email),
        emergency_contact_name = COALESCE(?, emergency_contact_name),
        emergency_contact_phone = COALESCE(?, emergency_contact_phone),
        push_token = COALESCE(?, push_token),
        updated_at = ?
       WHERE id = ?`,
      [
        d.fullName ?? null,
        d.email ?? null,
        d.emergencyContactName ?? null,
        ecPhone ?? null,
        d.pushToken ?? null,
        new Date().toISOString(),
        req.user!.userId,
      ]
    );

    const updated = await db.queryOne(
      `SELECT id, full_name, phone, email, role, status, phone_verified, avatar_url,
              rating_avg, rating_count, region_id, emergency_contact_name, emergency_contact_phone, created_at
       FROM users WHERE id = ?`,
      [req.user!.userId]
    );
    res.json({ user: updated });
  });

  // DELETE /api/v1/auth/me (Mandatory for Apple App Store & Google Play Account Deletion Policy)
  router.delete('/me', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.user!.userId;

    const activeTrip = await db.queryOne<{ id: string }>(
      `SELECT id FROM trips
       WHERE (passenger_id = ? OR rider_id = ?)
         AND status IN ('REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS')
       LIMIT 1`,
      [userId, userId]
    );
    if (activeTrip) {
      res.status(400).json({
        error: 'Please complete or cancel your active trip before deleting your KAF account.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const anonymizedPhone = `deleted_${userId.slice(0, 12)}_${Date.now()}`;

    await db.execute(
      `UPDATE users SET
        full_name = 'Deleted KAF User',
        phone = ?,
        email = NULL,
        status = 'SUSPENDED',
        emergency_contact_name = NULL,
        emergency_contact_phone = NULL,
        push_token = NULL,
        avatar_url = NULL,
        updated_at = ?
       WHERE id = ?`,
      [anonymizedPhone, nowIso, userId]
    );

    if (req.user!.role === 'rider') {
      await db.execute(
        `UPDATE rider_profiles SET
          is_online = 0,
          is_available = 0,
          ghana_card_number = NULL,
          ghana_card_doc_url = NULL,
          dvla_license_number = NULL,
          dvla_license_doc_url = NULL,
          momo_number = NULL,
          verification_status = 'SUSPENDED',
          updated_at = ?
         WHERE user_id = ?`,
        [nowIso, userId]
      );
    }

    await logAudit(db, {
      actorUserId: userId,
      action: 'USER_ACCOUNT_DELETED',
      targetType: 'user',
      targetId: userId,
      details: { selfInitiated: true },
      ipAddress: req.ip,
    });

    res.json({
      deleted: true,
      message: 'Your KAF account and personal data have been permanently anonymized and deactivated.',
    });
  });

  return router;
}
