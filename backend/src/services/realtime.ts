import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import crypto from 'crypto';
import { verifyToken } from '../middleware/auth';
import { KafDatabase } from '../db/database';
import { config } from '../config';

export class RealtimeService {
  public io: SocketIOServer | null = null;

  public attach(httpServer: HttpServer, db: KafDatabase): SocketIOServer {
    const origins =
      config.corsOrigins === '*'
        ? '*'
        : config.corsOrigins.split(',').map((s) => s.trim());

    this.io = new SocketIOServer(httpServer, {
      cors: { origin: origins, methods: ['GET', 'POST', 'PATCH'] },
    });

    this.io.use((socket, next) => {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.query?.token as string | undefined);
      if (!token) {
        return next(new Error('Unauthorized socket connection'));
      }
      try {
        const user = verifyToken(token);
        socket.data.user = user;
        return next();
      } catch {
        return next(new Error('Invalid socket token'));
      }
    });

    this.io.on('connection', (socket: Socket) => {
      const user = socket.data.user as { userId: string; role: string; phone: string };
      socket.join(`user:${user.userId}`);
      socket.join(`role:${user.role}`);

      socket.on('trip:join', (tripId: string) => {
        if (typeof tripId === 'string' && tripId.length > 0) {
          socket.join(`trip:${tripId}`);
        }
      });

      socket.on('trip:leave', (tripId: string) => {
        if (typeof tripId === 'string' && tripId.length > 0) {
          socket.leave(`trip:${tripId}`);
        }
      });

      // Real-time Rider GPS Streaming
      socket.on(
        'rider:location_update',
        async (payload: { lat: number; lng: number; heading?: number; speedKmh?: number; tripId?: string }) => {
          if (user.role !== 'rider') return;
          if (typeof payload?.lat !== 'number' || typeof payload?.lng !== 'number') return;

          const nowIso = new Date().toISOString();
          try {
            await db.execute(
              `UPDATE rider_profiles
               SET current_lat = ?, current_lng = ?, current_heading = ?, last_location_at = ?, updated_at = ?
               WHERE user_id = ?`,
              [payload.lat, payload.lng, payload.heading ?? 0, nowIso, nowIso, user.userId]
            );

            // Check if rider is on an active trip to log breadcrumb & forward to passenger
            const activeTrip = payload.tripId
              ? await db.queryOne<{ id: string; passenger_id: string }>(
                  `SELECT id, passenger_id FROM trips
                   WHERE id = ? AND rider_id = ? AND status IN ('ACCEPTED','ARRIVED','IN_PROGRESS')`,
                  [payload.tripId, user.userId]
                )
              : await db.queryOne<{ id: string; passenger_id: string }>(
                  `SELECT id, passenger_id FROM trips
                   WHERE rider_id = ? AND status IN ('ACCEPTED','ARRIVED','IN_PROGRESS')
                   ORDER BY requested_at DESC LIMIT 1`,
                  [user.userId]
                );

            const locationEvent = {
              riderId: user.userId,
              tripId: activeTrip?.id ?? null,
              lat: payload.lat,
              lng: payload.lng,
              heading: payload.heading ?? 0,
              speedKmh: payload.speedKmh ?? 0,
              recordedAt: nowIso,
            };

            if (activeTrip) {
              await db.execute(
                `INSERT INTO trip_location_logs (id, trip_id, rider_id, lat, lng, heading, speed_kmh, recorded_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                  crypto.randomUUID(),
                  activeTrip.id,
                  user.userId,
                  payload.lat,
                  payload.lng,
                  payload.heading ?? 0,
                  payload.speedKmh ?? 0,
                  nowIso,
                ]
              );
              this.emitToUser(activeTrip.passenger_id, 'rider:location', locationEvent);
              this.emitToTrip(activeTrip.id, 'rider:location', locationEvent);
            }

            this.emitToOps('admin:rider_location', locationEvent);
          } catch (err) {
            console.error('GPS update error:', err);
          }
        }
      );
    });

    return this.io;
  }

  public emitToUser(userId: string, event: string, data: unknown): void {
    this.io?.to(`user:${userId}`).emit(event, data);
  }

  public emitToTrip(tripId: string, event: string, data: unknown): void {
    this.io?.to(`trip:${tripId}`).emit(event, data);
  }

  public emitToOps(event: string, data: unknown): void {
    this.io?.to('role:admin').to('role:support').emit(event, data);
  }

  public emitToAllRiders(event: string, data: unknown): void {
    this.io?.to('role:rider').emit(event, data);
  }
}
