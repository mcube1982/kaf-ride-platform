import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@kaf/shared';
import { config } from '../config';
import { KafDatabase } from '../db/database';

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  phone: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

export function signToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): AuthTokenPayload {
  return jwt.verify(token, config.jwtSecret) as AuthTokenPayload;
}

export function createAuthMiddleware(db: KafDatabase) {
  return async function requireAuth(
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
      return;
    }

    const token = authHeader.slice(7).trim();
    try {
      const payload = verifyToken(token);
      const user = await db.queryOne<{ id: string; role: UserRole; status: string; phone: string }>(
        'SELECT id, role, status, phone FROM users WHERE id = ?',
        [payload.userId]
      );
      if (!user) {
        res.status(401).json({ error: 'Account no longer exists.' });
        return;
      }
      if (user.status !== 'ACTIVE') {
        res.status(403).json({ error: 'Your account has been suspended. Please contact KAF Support.' });
        return;
      }
      req.user = { userId: user.id, role: user.role, phone: user.phone };
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  };
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${roles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
