import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { ACCRA_LANDMARKS } from '@kaf/shared';
import { KafDatabase } from '../db/database';
import { AuthenticatedRequest, createAuthMiddleware, requireRole } from '../middleware/auth';
import { logAudit } from '../services/audit';

const createRegionSchema = z.object({
  id: z.string().min(3).max(50),
  name: z.string().min(2).max(120),
  country_code: z.string().length(2),
  country_name: z.string().min(2).max(80),
  currency_code: z.string().length(3).default('GHS'),
  currency_symbol: z.string().min(1).max(8).default('GH₵'),
  phone_prefix: z.string().min(2).max(8).default('+233'),
  center_lat: z.number(),
  center_lng: z.number(),
  base_fare: z.number().positive(),
  per_km_rate: z.number().positive(),
  per_min_rate: z.number().nonnegative(),
  min_fare: z.number().positive(),
  parcel_surcharge: z.number().nonnegative(),
  surge_multiplier: z.number().min(1).max(5).default(1),
  commission_rate: z.number().min(0).max(0.5).default(0.15),
  emergency_police: z.string().default('191'),
  emergency_ambulance: z.string().default('193'),
});

const updateRegionSchema = createRegionSchema.partial().omit({ id: true }).extend({
  is_active: z.boolean().optional(),
});

export function createRegionsRouter(db: KafDatabase): Router {
  const router = Router();
  const requireAuth = createAuthMiddleware(db);

  // GET /api/v1/regions
  router.get('/', async (_req: Request, res: Response) => {
    const regions = await db.query('SELECT * FROM regions ORDER BY name ASC');
    res.json({ regions });
  });

  // GET /api/v1/regions/landmarks
  router.get('/landmarks', (_req: Request, res: Response) => {
    res.json({ regionId: 'accra-gh', landmarks: ACCRA_LANDMARKS });
  });

  // GET /api/v1/regions/search-places?q=GA-183-8164 or "Osu"
  router.get('/search-places', (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim();
    const results: Array<{ id: string; name: string; area: string; lat: number; lng: number; source: string }> = [];

    // 1. Detect GhanaPostGPS Digital Address format (e.g. GA-183-8164, GE-241-0912, GM-012-3456)
    const ghanaPostMatch = /^([A-Z]{2})-(\d{3,4})-(\d{4})$/i.exec(q);
    if (ghanaPostMatch) {
      const prefix = ghanaPostMatch[1].toUpperCase();
      const sector = Number(ghanaPostMatch[2]);
      const plot = Number(ghanaPostMatch[3]);
      const districtCenters: Record<string, { area: string; lat: number; lng: number }> = {
        GA: { area: 'Accra Metropolitan (Central / Osu / Circle)', lat: 5.5600, lng: -0.2057 },
        GL: { area: 'La Dade-Kotopon (Labadi / Cantonments)', lat: 5.5680, lng: -0.1550 },
        GE: { area: 'Ga East (East Legon / Dome / Haatso)', lat: 5.6480, lng: -0.1850 },
        GM: { area: 'La Nkwantanang-Madina', lat: 5.6797, lng: -0.1674 },
        GD: { area: 'Adenta Municipal', lat: 5.7061, lng: -0.1620 },
        GZ: { area: 'Kpone / Spintex / Tema West', lat: 5.6310, lng: -0.1150 },
        GT: { area: 'Tema Metropolitan', lat: 5.6698, lng: -0.0166 },
        GW: { area: 'Ga West (Amasaman / Pokuase)', lat: 5.6890, lng: -0.2850 },
        GS: { area: 'Ga South (Weija / Kasoa East)', lat: 5.5690, lng: -0.3280 },
        GC: { area: 'Ledzokuku (Teshie)', lat: 5.5880, lng: -0.1060 },
        GK: { area: 'Krowor (Nungua)', lat: 5.6010, lng: -0.0770 },
        GN: { area: 'Ayawaso North / Airport / Dzorwulu', lat: 5.6052, lng: -0.1810 },
        AK: { area: 'Kumasi Metropolitan (Ashanti)', lat: 6.6885, lng: -1.6244 },
        WS: { area: 'Sekondi-Takoradi (Western)', lat: 4.8986, lng: -1.7603 },
      };
      const base = districtCenters[prefix] || { area: `GhanaPostGPS (${prefix})`, lat: 5.6037, lng: -0.187 };
      // Deterministic fine-grained offset within the postal sector (~±2.2 km)
      const latOffset = ((sector % 100) / 100 - 0.5) * 0.036;
      const lngOffset = ((plot % 100) / 100 - 0.5) * 0.036;
      const code = q.toUpperCase();
      results.push({
        id: `gps-${code}`,
        name: `GhanaPostGPS ${code}`,
        area: base.area,
        lat: Number((base.lat + latOffset).toFixed(5)),
        lng: Number((base.lng + lngOffset).toFixed(5)),
        source: 'GHANAPOST_GPS',
      });
    }

    // 2. Filter Accra Landmarks
    const lower = q.toLowerCase();
    for (const lm of ACCRA_LANDMARKS) {
      if (!lower || lm.name.toLowerCase().includes(lower) || lm.area.toLowerCase().includes(lower)) {
        results.push({ ...lm, source: 'LANDMARK' });
      }
    }

    // 3. Allow custom free-text street / junction entry if query is non-empty and not an exact GPS match
    if (q.length >= 3 && !ghanaPostMatch && results.length === 0) {
      results.push({
        id: `custom-${Date.now()}`,
        name: q,
        area: 'Greater Accra (Custom Street / Junction)',
        lat: 5.5913,
        lng: -0.1945,
        source: 'CUSTOM',
      });
    }

    res.json({ query: q, places: results });
  });

  // POST /api/v1/regions (Admin — add new Ghana city or international country)
  router.post('/', requireAuth, requireRole('admin'), async (req: AuthenticatedRequest, res: Response) => {
    const parsed = createRegionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid region configuration', details: parsed.error.flatten() });
      return;
    }

    const r = parsed.data;
    await db.execute(
      `INSERT INTO regions (
        id, name, country_code, country_name, currency_code, currency_symbol,
        phone_prefix, center_lat, center_lng, base_fare, per_km_rate, per_min_rate,
        min_fare, parcel_surcharge, surge_multiplier, commission_rate, emergency_police, emergency_ambulance
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.id.toLowerCase(),
        r.name,
        r.country_code.toUpperCase(),
        r.country_name,
        r.currency_code.toUpperCase(),
        r.currency_symbol,
        r.phone_prefix,
        r.center_lat,
        r.center_lng,
        r.base_fare,
        r.per_km_rate,
        r.per_min_rate,
        r.min_fare,
        r.parcel_surcharge,
        r.surge_multiplier,
        r.commission_rate,
        r.emergency_police,
        r.emergency_ambulance,
      ]
    );

    await logAudit(db, {
      actorUserId: req.user!.userId,
      action: 'REGION_CREATED',
      targetType: 'region',
      targetId: r.id,
      details: r,
      ipAddress: req.ip,
    });

    const created = await db.queryOne('SELECT * FROM regions WHERE id = ?', [r.id.toLowerCase()]);
    res.status(201).json({ region: created });
  });

  // PATCH /api/v1/regions/:id (Admin — adjust GHS fares, surge, or commission)
  router.patch('/:id', requireAuth, requireRole('admin'), async (req: AuthenticatedRequest, res: Response) => {
    const parsed = updateRegionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid region update', details: parsed.error.flatten() });
      return;
    }

    const existing = await db.queryOne('SELECT * FROM regions WHERE id = ?', [req.params.id]);
    if (!existing) {
      res.status(404).json({ error: 'Region not found.' });
      return;
    }

    const d = parsed.data;
    await db.execute(
      `UPDATE regions SET
        name = COALESCE(?, name),
        base_fare = COALESCE(?, base_fare),
        per_km_rate = COALESCE(?, per_km_rate),
        per_min_rate = COALESCE(?, per_min_rate),
        min_fare = COALESCE(?, min_fare),
        parcel_surcharge = COALESCE(?, parcel_surcharge),
        surge_multiplier = COALESCE(?, surge_multiplier),
        commission_rate = COALESCE(?, commission_rate),
        is_active = COALESCE(?, is_active),
        updated_at = ?
       WHERE id = ?`,
      [
        d.name ?? null,
        d.base_fare ?? null,
        d.per_km_rate ?? null,
        d.per_min_rate ?? null,
        d.min_fare ?? null,
        d.parcel_surcharge ?? null,
        d.surge_multiplier ?? null,
        d.commission_rate ?? null,
        d.is_active === undefined ? null : d.is_active ? 1 : 0,
        new Date().toISOString(),
        req.params.id,
      ]
    );

    await logAudit(db, {
      actorUserId: req.user!.userId,
      action: 'REGION_PRICING_UPDATED',
      targetType: 'region',
      targetId: String(req.params.id),
      details: d as Record<string, unknown>,
      ipAddress: req.ip,
    });

    const updated = await db.queryOne('SELECT * FROM regions WHERE id = ?', [req.params.id]);
    res.json({ region: updated });
  });

  return router;
}
