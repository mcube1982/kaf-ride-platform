import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router, Response } from 'express';
import { z } from 'zod';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware } from '../middleware/auth';

const uploadSchema = z.object({
  category: z.enum(['ghana_card', 'dvla_license', 'motorbike', 'avatar']).default('motorbike'),
  dataUrl: z.string().min(20),
});

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB max per KYC document image

export function getUploadsDir(): string {
  const dir = path.resolve(__dirname, '../../uploads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function createUploadsRouter(db: KafDatabase): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // POST /api/v1/uploads/kyc — Upload Ghana Card, DVLA License, Motorbike or Profile photo
  router.post('/kyc', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = uploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid image dataUrl is required.' });
      return;
    }

    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\r\n]+)$/.exec(
      parsed.data.dataUrl.trim()
    );
    if (!match) {
      res.status(400).json({
        error: 'Unsupported file format. Please upload a JPG, PNG, or WebP image.',
      });
      return;
    }

    const mime = match[1];
    const base64Data = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(base64Data, 'base64');

    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      res.status(400).json({ error: 'Image file must be under 5 MB.' });
      return;
    }

    const ext = MIME_TO_EXT[mime] || 'jpg';
    const filename = `${parsed.data.category}-${req.user!.userId.slice(0, 8)}-${crypto
      .randomBytes(6)
      .toString('hex')}.${ext}`;
    const uploadsDir = getUploadsDir();
    const targetPath = path.join(uploadsDir, filename);

    fs.writeFileSync(targetPath, buffer);

    res.status(201).json({
      filename,
      category: parsed.data.category,
      bytes: buffer.length,
      url: `/uploads/${filename}`,
    });
  });

  return router;
}
