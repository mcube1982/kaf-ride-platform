import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { AddressInfo } from 'net';
import { io as socketClient } from 'socket.io-client';
import { createDatabase, KafDatabase } from '../src/db/database';
import { seedDatabase } from '../src/db/seed';
import { RealtimeService } from '../src/services/realtime';
import { createApp } from '../src/app';

process.env.NODE_ENV = 'test';

let db: KafDatabase;
let server: http.Server;
let baseUrl: string;

async function api(path: string, options: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json()) as Record<string, any>;
  return { status: res.status, data };
}

describe('KAF Motorbike & Parcel Platform — Full Backend E2E Test Suite', () => {
  before(async () => {
    db = createDatabase({ client: 'sqlite', sqlitePath: ':memory:' });
    await db.initSchema();
    await seedDatabase(db);

    const realtime = new RealtimeService();
    const app = createApp(db, realtime);
    server = http.createServer(app);
    realtime.attach(server, db);

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db.close();
  });

  it('1. Health endpoint & Ghana Accra regions + landmarks work', async () => {
    const health = await api('/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');
    assert.equal(health.data.activeRegions, 3);

    const regions = await api('/api/v1/regions');
    assert.equal(regions.status, 200);
    const accra = regions.data.regions.find((r: any) => r.id === 'accra-gh');
    assert.ok(accra);
    assert.equal(accra.currency_code, 'GHS');

    const landmarks = await api('/api/v1/regions/landmarks');
    assert.equal(landmarks.status, 200);
    assert.ok(landmarks.data.landmarks.length >= 10);
  });

  it('2. Registration normalizes Ghana phone (+233), issues OTP, and verifies account', async () => {
    const reg = await api('/api/v1/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Esi Mensah',
        phone: '024 777 8899',
        email: 'esi@kaf.gh',
        password: 'MyPassword123!',
        role: 'passenger',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.phone, '+233247778899');
    assert.ok(reg.data.devOtpCode);

    const verify = await api('/api/v1/auth/verify-otp', {
      method: 'POST',
      body: { phone: '0247778899', code: reg.data.devOtpCode },
    });
    assert.equal(verify.status, 200);
    assert.equal(verify.data.verified, true);
  });

  it('3. Independent rider onboarding: unverified rider blocked online until Admin approves bike & KYC', async () => {
    // Register brand-new independent motorbike rider
    const reg = await api('/api/v1/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Samuel Ofori',
        phone: '0558881122',
        password: 'RiderPassword1!',
        role: 'rider',
      },
    });
    assert.equal(reg.status, 201);
    const riderToken = reg.data.token as string;
    const riderId = reg.data.user.id as string;

    // Attempt to go online before verification -> MUST be blocked (403)
    const blockedOnline = await api('/api/v1/riders/availability', {
      method: 'PATCH',
      token: riderToken,
      body: { isOnline: true, lat: 5.5701, lng: -0.2143 },
    });
    assert.equal(blockedOnline.status, 403);

    // Submit Ghana Card, DVLA License, MoMo payout & personally owned motorbike
    const submitKyc = await api('/api/v1/riders/verification', {
      method: 'POST',
      token: riderToken,
      body: {
        ghanaCardNumber: 'GHA-992104812-7',
        dvlaLicenseNumber: 'DVLA-GR-2026-3310',
        momoNetwork: 'MTN',
        momoNumber: '0558881122',
        helmetVerified: true,
        motorbike: {
          make: 'Haojue',
          model: 'Express 125',
          year: 2025,
          color: 'Blue / Black',
          plateNumber: 'M-26-GR-7721',
          insurancePolicyNumber: 'SIC-2026-9910',
          insuranceExpiry: '2027-12-31',
          roadworthyCertNumber: 'RW-2026-7721',
          roadworthyExpiry: '2027-06-30',
        },
      },
    });
    assert.equal(submitKyc.status, 201);
    assert.equal(submitKyc.data.profile.verification_status, 'PENDING');
    assert.equal(submitKyc.data.motorbikes[0].plate_number, 'M-26-GR-7721');

    // Support Officer CANNOT approve rider verification (Admin-only RBAC)
    const supportLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '+233240000002', password: 'KafPass123!' },
    });
    const supportForbidden = await api(`/api/v1/admin/verifications/${riderId}/decision`, {
      method: 'POST',
      token: supportLogin.data.token,
      body: { decision: 'APPROVED', notes: 'Attempt by support' },
    });
    assert.equal(supportForbidden.status, 403);

    // Admin approves rider verification
    const adminLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '+233240000001', password: 'KafPass123!' },
    });
    const approve = await api(`/api/v1/admin/verifications/${riderId}/decision`, {
      method: 'POST',
      token: adminLogin.data.token,
      body: { decision: 'APPROVED', notes: 'Ghana Card, DVLA & M-26-GR-7721 verified.' },
    });
    assert.equal(approve.status, 200);
    assert.equal(approve.data.profile.verification_status, 'APPROVED');

    // Now rider can go online cleanly!
    const goOnline = await api('/api/v1/riders/availability', {
      method: 'PATCH',
      token: riderToken,
      body: { isOnline: true, lat: 5.5701, lng: -0.2143 },
    });
    assert.equal(goOnline.status, 200);
    assert.equal(goOnline.data.profile.is_online, 1);
  });

  it('4. Full Passenger Ride Lifecycle + Real-Time GPS Socket + MTN MoMo Payment + Rating', async () => {
    const pLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '0241111111', password: 'KafPass123!' },
    });
    const rLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '0242222222', password: 'KafPass123!' },
    });
    const pToken = pLogin.data.token as string;
    const rToken = rLogin.data.token as string;

    // Connect live WebSocket for Passenger and Rider to verify GPS tracking
    const pSocket = socketClient(baseUrl, { auth: { token: pToken }, transports: ['websocket'] });
    const rSocket = socketClient(baseUrl, { auth: { token: rToken }, transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((resolve) => pSocket.on('connect', () => resolve())),
      new Promise<void>((resolve) => rSocket.on('connect', () => resolve())),
    ]);

    // 1. Estimate GHS fare (Circle -> Airport City)
    const est = await api('/api/v1/trips/estimate', {
      method: 'POST',
      body: {
        regionId: 'accra-gh',
        serviceType: 'RIDE',
        pickupLat: 5.5701,
        pickupLng: -0.2143,
        dropoffLat: 5.6052,
        dropoffLng: -0.1668,
      },
    });
    assert.equal(est.status, 200);
    assert.equal(est.data.estimate.currencyCode, 'GHS');
    assert.ok(est.data.estimate.totalFare >= 12);

    // 2. Book Ride with MTN MoMo
    const created = await api('/api/v1/trips', {
      method: 'POST',
      token: pToken,
      body: {
        regionId: 'accra-gh',
        serviceType: 'RIDE',
        pickupAddress: 'Kwame Nkrumah Circle Interchange',
        pickupLat: 5.5701,
        pickupLng: -0.2143,
        dropoffAddress: 'Kotoka International Airport',
        dropoffLat: 5.6052,
        dropoffLng: -0.1668,
        paymentMethod: 'MOMO_MTN',
      },
    });
    assert.equal(created.status, 201);
    const tripId = created.data.trip.id as string;
    assert.equal(created.data.trip.status, 'REQUESTED');
    assert.ok(created.data.dispatchedToCount >= 1);

    // 3. Rider accepts ride
    const accepted = await api(`/api/v1/trips/${tripId}/accept`, { method: 'POST', token: rToken });
    assert.equal(accepted.status, 200);
    assert.equal(accepted.data.trip.status, 'ACCEPTED');
    assert.equal(accepted.data.trip.bike_plate, 'M-24-GR-4821');

    // 4. Test Live GPS WebSocket broadcast from Rider -> Passenger
    const gpsReceived = new Promise<any>((resolve) => {
      pSocket.once('rider:location', (loc) => resolve(loc));
    });
    rSocket.emit('rider:location_update', {
      tripId,
      lat: 5.581,
      lng: -0.195,
      heading: 72,
      speedKmh: 34,
    });
    const locEvent = await gpsReceived;
    assert.equal(locEvent.tripId, tripId);
    assert.equal(locEvent.lat, 5.581);

    // 5. In-trip chat message
    const chatRes = await api(`/api/v1/trips/${tripId}/messages`, {
      method: 'POST',
      token: pToken,
      body: { body: 'I am standing by the VIP bus terminal wearing a yellow jacket.' },
    });
    assert.equal(chatRes.status, 201);

    // 6. Progress trip: ARRIVED -> IN_PROGRESS -> COMPLETED
    const arrived = await api(`/api/v1/trips/${tripId}/status`, {
      method: 'POST',
      token: rToken,
      body: { status: 'ARRIVED' },
    });
    assert.equal(arrived.status, 200);

    const started = await api(`/api/v1/trips/${tripId}/status`, {
      method: 'POST',
      token: rToken,
      body: { status: 'IN_PROGRESS' },
    });
    assert.equal(started.status, 200);

    const completed = await api(`/api/v1/trips/${tripId}/status`, {
      method: 'POST',
      token: rToken,
      body: { status: 'COMPLETED' },
    });
    assert.equal(completed.status, 200);
    assert.equal(completed.data.trip.status, 'COMPLETED');

    // 7. Passenger pays via MTN MoMo Sandbox and rider wallet increases by 85%
    const riderBefore = await api('/api/v1/riders/me', { token: rToken });
    const walletBefore = Number(riderBefore.data.profile.wallet_balance_ghs);

    const initPay = await api('/api/v1/payments/momo/initiate', {
      method: 'POST',
      token: pToken,
      body: { tripId, method: 'MOMO_MTN', momoPhone: '0241111111', momoNetwork: 'MTN' },
    });
    assert.equal(initPay.status, 201);
    const paymentId = initPay.data.payment.id as string;

    const confirmPay = await api(`/api/v1/payments/${paymentId}/confirm`, {
      method: 'POST',
      token: pToken,
      body: { outcome: 'APPROVE' },
    });
    assert.equal(confirmPay.status, 200);
    assert.equal(confirmPay.data.payment.status, 'PAID');

    const riderAfter = await api('/api/v1/riders/me', { token: rToken });
    const walletAfter = Number(riderAfter.data.profile.wallet_balance_ghs);
    assert.ok(walletAfter > walletBefore);

    // 8. Passenger rates Rider 5 stars
    const rateRes = await api(`/api/v1/trips/${tripId}/rate`, {
      method: 'POST',
      token: pToken,
      body: { score: 5, tags: ['Safe Riding', 'Helmet Provided'], comment: 'Great Accra rider!' },
    });
    assert.equal(rateRes.status, 201);

    pSocket.disconnect();
    rSocket.disconnect();
  });

  it('5. Parcel Delivery enforces 4-digit Recipient Delivery PIN and settles Cash commission', async () => {
    const pLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '0241111111', password: 'KafPass123!' },
    });
    const rLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '0543333333', password: 'KafPass123!' },
    });

    const parcel = await api('/api/v1/trips', {
      method: 'POST',
      token: pLogin.data.token,
      body: {
        regionId: 'accra-gh',
        serviceType: 'PARCEL',
        parcelSize: 'MEDIUM',
        parcelRecipientName: 'Akosua Agyeman',
        parcelRecipientPhone: '0209998811',
        parcelDescription: 'Fresh bakery cake box',
        parcelIsFragile: true,
        pickupAddress: 'Osu Oxford Street',
        pickupLat: 5.556,
        pickupLng: -0.1818,
        dropoffAddress: 'A&C Mall, East Legon',
        dropoffLat: 5.6355,
        dropoffLng: -0.1563,
        paymentMethod: 'CASH',
      },
    });
    assert.equal(parcel.status, 201);
    const tripId = parcel.data.trip.id as string;
    const pin = parcel.data.trip.parcel_delivery_pin as string;
    assert.equal(pin.length, 4);

    await api(`/api/v1/trips/${tripId}/accept`, { method: 'POST', token: rLogin.data.token });
    await api(`/api/v1/trips/${tripId}/status`, {
      method: 'POST',
      token: rLogin.data.token,
      body: { status: 'IN_PROGRESS' },
    });

    // Wrong Delivery PIN -> MUST fail with 400
    const badPin = await api(`/api/v1/trips/${tripId}/status`, {
      method: 'POST',
      token: rLogin.data.token,
      body: { status: 'COMPLETED', deliveryPin: '0000' },
    });
    assert.equal(badPin.status, 400);

    // Correct Delivery PIN -> Succeeds & settles Cash payment
    const goodPin = await api(`/api/v1/trips/${tripId}/status`, {
      method: 'POST',
      token: rLogin.data.token,
      body: { status: 'COMPLETED', deliveryPin: pin, confirmCashCollected: true },
    });
    assert.equal(goodPin.status, 200);
    assert.equal(goodPin.data.trip.status, 'COMPLETED');
    assert.equal(goodPin.data.trip.payment_status, 'PAID');
    assert.equal(goodPin.data.trip.parcel_pin_verified, 1);
  });

  it('6. SOS Emergency Alert & Support Ticket workflows + Admin KPIs work end-to-end', async () => {
    const pLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '0241111111', password: 'KafPass123!' },
    });
    const supportLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '0240000002', password: 'KafPass123!' },
    });

    // Trigger SOS Emergency
    const sos = await api('/api/v1/safety/sos', {
      method: 'POST',
      token: pLogin.data.token,
      body: {
        lat: 5.5701,
        lng: -0.2143,
        locationLabel: 'Near Circle Overhead',
        description: 'Need urgent safety check-in',
      },
    });
    assert.equal(sos.status, 201);
    assert.equal(sos.data.alert.status, 'ACTIVE');

    // Support officer resolves SOS
    const resolveSos = await api(`/api/v1/safety/sos/${sos.data.alert.id}`, {
      method: 'PATCH',
      token: supportLogin.data.token,
      body: { status: 'RESOLVED', resolutionNotes: 'Called passenger; confirmed safe.' },
    });
    assert.equal(resolveSos.status, 200);
    assert.equal(resolveSos.data.alert.status, 'RESOLVED');

    // Passenger opens Support Ticket -> Support replies & resolves
    const ticket = await api('/api/v1/support/tickets', {
      method: 'POST',
      token: pLogin.data.token,
      body: {
        category: 'LOST_ITEM',
        subject: 'Left umbrella in bike carrier',
        description: 'I dropped my black umbrella during my East Legon trip.',
        priority: 'HIGH',
      },
    });
    assert.equal(ticket.status, 201);

    const reply = await api(`/api/v1/support/tickets/${ticket.data.ticket.id}/replies`, {
      method: 'POST',
      token: supportLogin.data.token,
      body: { message: 'We contacted your rider and he has your umbrella safe!' },
    });
    assert.equal(reply.status, 201);

    // Admin/Support overview KPIs
    const overview = await api('/api/v1/admin/overview', { token: supportLogin.data.token });
    assert.equal(overview.status, 200);
    assert.ok(overview.data.kpis.grossRevenueGhs > 0);
    assert.ok(overview.data.kpis.completedTrips >= 3);

    // Passenger blocked from Admin overview (RBAC check)
    const passengerDenied = await api('/api/v1/admin/overview', { token: pLogin.data.token });
    assert.equal(passengerDenied.status, 403);
  });

  it('7. Production v1.0: KYC photo upload, GhanaPostGPS resolver, legal pages, live tracker & account deletion', async () => {
    // 1. Hosted Privacy Policy & Terms of Service (HTML)
    const privacyRes = await fetch(`${baseUrl}/legal/privacy`);
    assert.equal(privacyRes.status, 200);
    const privacyHtml = await privacyRes.text();
    assert.ok(privacyHtml.includes('Ghana Data Protection Act'));

    const termsRes = await fetch(`${baseUrl}/legal/terms`);
    assert.equal(termsRes.status, 200);

    // 2. Public live trip tracking page
    const trackRes = await fetch(`${baseUrl}/track/share-seed-ride-01`);
    assert.equal(trackRes.status, 200);
    const trackHtml = await trackRes.text();
    assert.ok(trackHtml.includes('KAF-260101'));

    // 3. GhanaPostGPS Digital Address resolution
    const gpsSearch = await api('/api/v1/regions/search-places?q=GA-183-8164');
    assert.equal(gpsSearch.status, 200);
    assert.equal(gpsSearch.data.places[0].source, 'GHANAPOST_GPS');
    assert.equal(gpsSearch.data.places[0].name, 'GhanaPostGPS GA-183-8164');

    // 4. Register disposable user, upload real PNG KYC photo, then permanently delete account (App Store compliance)
    const tempReg = await api('/api/v1/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Temporary Tester',
        phone: '0249990011',
        password: 'DeleteMe123!',
        role: 'rider',
      },
    });
    assert.equal(tempReg.status, 201);
    const tempToken = tempReg.data.token as string;

    // 1x1 transparent PNG in base64
    const tinyPngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const uploadRes = await api('/api/v1/uploads/kyc', {
      method: 'POST',
      token: tempToken,
      body: { category: 'ghana_card', dataUrl: tinyPngDataUrl },
    });
    assert.equal(uploadRes.status, 201);
    assert.ok(String(uploadRes.data.url).startsWith('/uploads/ghana_card-'));

    // Verify uploaded file is served cleanly
    const servedImg = await fetch(`${baseUrl}${uploadRes.data.url}`);
    assert.equal(servedImg.status, 200);

    // Permanently delete account & verify login is blocked afterward
    const delRes = await api('/api/v1/auth/me', { method: 'DELETE', token: tempToken });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.deleted, true);

    const relogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { phone: '0249990011', password: 'DeleteMe123!' },
    });
    assert.equal(relogin.status, 401);
  });
});
