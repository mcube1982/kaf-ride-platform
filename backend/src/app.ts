import express, { Express, NextFunction, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { KafDatabase } from './db/database';
import { RealtimeService } from './services/realtime';
import { createAuthRouter } from './routes/auth.routes';
import { createRegionsRouter } from './routes/regions.routes';
import { createRidersRouter } from './routes/riders.routes';
import { createTripsRouter } from './routes/trips.routes';
import { createPaymentsRouter } from './routes/payments.routes';
import { createSafetyRouter } from './routes/safety.routes';
import { createSupportRouter } from './routes/support.routes';
import { createNotificationsRouter } from './routes/notifications.routes';
import { createAdminRouter } from './routes/admin.routes';
import { createUploadsRouter, getUploadsDir } from './routes/uploads.routes';
import { createPublicRouter } from './routes/public.routes';

export function createApp(db: KafDatabase, realtime: RealtimeService): Express {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const origins =
    config.corsOrigins === '*'
      ? true
      : config.corsOrigins.split(',').map((s) => s.trim());

  app.use(cors({ origin: origins, credentials: true }));
  app.use(express.json({ limit: '10mb' }));
  app.use('/uploads', express.static(getUploadsDir()));

  // Rate limiting for public auth routes (relaxed during automated test runs)
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: config.nodeEnv === 'test' ? 1000 : 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again shortly.' },
  });

  // Health & Info Endpoint
  app.get('/health', async (_req: Request, res: Response) => {
    const regionCount = await db.queryOne<{ count: number }>('SELECT COUNT(*) AS count FROM regions');
    res.json({
      status: 'ok',
      service: 'KAF Backend API',
      launchMarket: 'Accra, Ghana (GHS)',
      database: db.client,
      activeRegions: Number(regionCount?.count ?? 0),
      timestamp: new Date().toISOString(),
    });
  });

  // Mount API v1 Routers
  app.use('/api/v1/auth', authLimiter, createAuthRouter(db));
  app.use('/api/v1/regions', createRegionsRouter(db));
  app.use('/api/v1/riders', createRidersRouter(db, realtime));
  app.use('/api/v1/trips', createTripsRouter(db, realtime));
  app.use('/api/v1/payments', createPaymentsRouter(db, realtime));
  app.use('/api/v1/safety', createSafetyRouter(db, realtime));
  app.use('/api/v1/support', createSupportRouter(db, realtime));
  app.use('/api/v1/notifications', createNotificationsRouter(db));
  app.use('/api/v1/admin', createAdminRouter(db, realtime));
  app.use('/api/v1/uploads', createUploadsRouter(db));
  app.use('/', createPublicRouter(db));

  // 404 Handler
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global Error Handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[KAF API Error]', err);
    res.status(500).json({
      error: 'An unexpected server error occurred.',
      ...(config.nodeEnv !== 'production' ? { details: err.message } : {}),
    });
  });

  return app;
}
