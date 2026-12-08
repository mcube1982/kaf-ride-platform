import { Router, Request, Response } from 'express';
import { KafDatabase } from '../db/database';

function renderPage(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — KAF Ghana</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #F8FAFC; color: #0F172A; margin: 0; padding: 0; line-height: 1.65; }
    header { background: #0F172A; color: #FFFFFF; padding: 24px 20px; border-bottom: 4px solid #F59E0B; }
    .wrap { max-width: 820px; margin: 0 auto; padding: 24px 20px 60px; }
    .brand { display: inline-flex; align-items: center; gap: 10px; font-weight: 900; font-size: 20px; color: #F59E0B; }
    .card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 28px; box-shadow: 0 2px 8px rgba(15,23,42,0.05); }
    h1 { margin: 0 0 8px; font-size: 26px; }
    h2 { margin-top: 24px; font-size: 18px; color: #0F172A; }
    p, li { font-size: 15px; color: #334155; }
    .badge { display: inline-block; background: #FEF3C7; color: #92400E; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .footer { text-align: center; font-size: 12px; color: #64748B; margin-top: 28px; }
  </style>
</head>
<body>
  <header>
    <div style="max-width:820px;margin:0 auto;display:flex;justify-content:space-between;align-items:center;">
      <div class="brand">KAF • Accra, Ghana</div>
      <span style="font-size:12px;color:#94A3B8;">Motorbike Mobility & Parcel Delivery</span>
    </div>
  </header>
  <main class="wrap">
    <div class="card">
      ${bodyHtml}
    </div>
    <div class="footer">&copy; ${new Date().getFullYear()} KAF Mobility Ghana. Accra, Ghana • Currency: GHS</div>
  </main>
</body>
</html>`;
}

export function createPublicRouter(db: KafDatabase): Router {
  const router = Router();

  // Hosted Privacy Policy (Required for Google Play Store & Apple App Store)
  router.get('/legal/privacy', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(
      renderPage(
        'Privacy Policy',
        `
        <span class="badge">Ghana Data Protection Act, 2012 (Act 843) Compliant</span>
        <h1>KAF Privacy Policy</h1>
        <p><strong>Effective Date:</strong> December 2026 &nbsp;|&nbsp; <strong>Applies to:</strong> KAF Passenger App, KAF Rider App, and KAF Web Operations</p>

        <h2>1. Information We Collect</h2>
        <ul>
          <li><strong>Account Information:</strong> Full name, Ghana phone number (+233), optional email, and trusted emergency contact details.</li>
          <li><strong>Location & GPS Data:</strong> Foreground location for Passengers to set pickup points and track rides; foreground/background GPS for online Riders to enable dispatch, live trip tracking, and SOS emergency safety response.</li>
          <li><strong>Rider Verification (KYC):</strong> Ghana Card number & photo, DVLA rider license, motorbike registration plate, insurance policy, roadworthy certificate, and Mobile Money payout number.</li>
          <li><strong>Payments & Trip Records:</strong> Fares in Ghana Cedis (GHS), payment method (Cash, MTN MoMo, Telecel Cash, AT Money, Card), receipts, ratings, and in-trip safety chat logs.</li>
        </ul>

        <h2>2. How We Use Your Data</h2>
        <p>We process your data strictly to match passengers/senders with nearby verified independent riders, calculate transparent GHS fares, verify parcel delivery PINs, process Mobile Money and Cash settlements, detect fraud, and respond rapidly to SOS emergencies.</p>

        <h2>3. Data Sharing & Security</h2>
        <p>We never sell personal data. Limited trip details (first name, pickup/drop-off, bike plate, and live GPS) are shared between matched passengers and riders during an active trip. Payment processing is handled via PCI-DSS compliant gateways (Paystack Ghana / Hubtel). All passwords are salted and hashed, and API communications use TLS encryption in production.</p>

        <h2>4. Your Rights & Account Deletion</h2>
        <p>You may permanently delete your KAF account and anonymize personal data at any time directly inside the KAF Passenger or KAF Rider app under <strong>Account / History &rarr; Delete Account</strong>, or by emailing <strong>privacy@kaf.gh</strong>.</p>

        <h2>5. Contact KAF Data Protection Officer</h2>
        <p>KAF Mobility Ghana, Greater Accra Region, Ghana &bull; Support: <strong>support@kaf.gh</strong> &bull; 24/7 Safety Desk: <strong>+233 302 000 911</strong></p>
        `
      )
    );
  });

  // Hosted Terms of Service (Required for Google Play Store & Apple App Store)
  router.get('/legal/terms', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(
      renderPage(
        'Terms of Service',
        `
        <span class="badge">Accra, Ghana Launch Terms</span>
        <h1>KAF Terms of Service</h1>
        <p><strong>Effective Date:</strong> December 2026</p>

        <h2>1. Platform Overview</h2>
        <p>KAF connects passengers and parcel senders in Ghana with verified independent motorbike owners/riders. Independent riders own, insure, and maintain their own motorbikes in full compliance with Ghana DVLA roadworthy and licensing laws.</p>

        <h2>2. Safety & Helmet Policy</h2>
        <ul>
          <li>All riders must hold a valid Ghana Card, DVLA motorbike license, current insurance, and roadworthy certificate.</li>
          <li>Both rider and passenger must wear approved protective helmets on every ride.</li>
          <li>Misuse of the SOS emergency button or harassment of any user results in immediate account suspension.</li>
        </ul>

        <h2>3. Parcel Delivery & Prohibited Items</h2>
        <p>Senders must accurately declare parcel contents and share the 4-digit Recipient Delivery PIN only with the authorized recipient. Illegal substances, weapons, hazardous/flammable materials, live animals, and cash exceeding GH&#8373; 2,000 are strictly prohibited.</p>

        <h2>4. Fares, Mobile Money & Cash</h2>
        <p>Upfront fares are displayed in Ghana Cedis (GHS) prior to booking. Passengers may pay via Cash or supported Mobile Money networks (MTN MoMo, Telecel Cash, AT Money). KAF deducts a transparent platform service commission (currently 15% in Greater Accra) to operate dispatch, safety, and customer support.</p>
        `
      )
    );
  });

  // Public Live Trip Tracking Webpage (Shareable via WhatsApp / SMS to Family & Friends)
  router.get('/track/:shareToken', async (req: Request, res: Response) => {
    const trip = await db.queryOne<Record<string, any>>(
      `SELECT t.booking_code, t.service_type, t.status, t.pickup_address, t.pickup_lat, t.pickup_lng,
              t.dropoff_address, t.dropoff_lat, t.dropoff_lng, t.distance_km, t.duration_min,
              r.full_name AS rider_name, r.rating_avg AS rider_rating,
              rp.current_lat AS rider_lat, rp.current_lng AS rider_lng,
              m.plate_number AS bike_plate, m.make AS bike_make, m.model AS bike_model, m.color AS bike_color
       FROM trips t
       LEFT JOIN users r ON r.id = t.rider_id
       LEFT JOIN rider_profiles rp ON rp.user_id = t.rider_id
       LEFT JOIN motorbikes m ON m.id = t.motorbike_id
       WHERE t.share_token = ?`,
      [req.params.shareToken]
    );

    if (!trip) {
      res.status(404).send(renderPage('Trip Not Found', '<h1>Tracking Link Expired or Not Found</h1><p>Please ask the sender for an active KAF tracking link.</p>'));
      return;
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Live KAF Trip ${trip.booking_code}</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #0F172A; color: #FFF; }
    .top { padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; background: #0F172A; border-bottom: 2px solid #F59E0B; }
    #map { width: 100%; height: 52vh; }
    .sheet { padding: 18px; max-width: 680px; margin: 0 auto; }
    .pill { display: inline-block; background: #F59E0B; color: #0F172A; font-weight: 800; padding: 4px 10px; border-radius: 999px; font-size: 12px; }
    .card { background: #1E293B; border-radius: 14px; padding: 16px; margin-top: 12px; border: 1px solid #334155; }
  </style>
</head>
<body>
  <div class="top">
    <div><strong style="color:#F59E0B;">KAF LIVE TRACKER</strong> • ${trip.booking_code}</div>
    <span class="pill" id="statusBadge">${trip.status}</span>
  </div>
  <div id="map"></div>
  <div class="sheet">
    <div class="card">
      <div><strong>${trip.service_type === 'PARCEL' ? '📦 Parcel Delivery' : '🏍️ Passenger Ride'}</strong> (${trip.distance_km} km • ~${trip.duration_min} min)</div>
      <div style="margin-top:8px;font-size:14px;">🟢 Pickup: ${trip.pickup_address}</div>
      <div style="margin-top:4px;font-size:14px;">🟠 Drop-off: ${trip.dropoff_address}</div>
    </div>
    <div class="card">
      <div style="font-size:13px;color:#94A3B8;">Verified KAF Rider & Motorbike</div>
      <div style="font-size:16px;font-weight:800;margin-top:4px;">${trip.rider_name || 'Assigning verified rider...'} ${trip.rider_rating ? '★ ' + Number(trip.rider_rating).toFixed(2) : ''}</div>
      <div style="font-size:14px;color:#F59E0B;margin-top:2px;">${trip.bike_plate ? `${trip.bike_color} ${trip.bike_make} ${trip.bike_model} — Plate ${trip.bike_plate}` : 'Motorbike details pending match'}</div>
    </div>
    <p style="font-size:12px;color:#94A3B8;text-align:center;margin-top:14px;">Auto-refreshes every 5 seconds • Ghana Emergency Police: 191 • Ambulance: 193</p>
  </div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const token = ${JSON.stringify(req.params.shareToken)};
    const map = L.map('map').setView([${trip.pickup_lat}, ${trip.pickup_lng}], 13);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 19 }).addTo(map);
    L.marker([${trip.pickup_lat}, ${trip.pickup_lng}]).addTo(map).bindPopup('Pickup');
    L.marker([${trip.dropoff_lat}, ${trip.dropoff_lng}]).addTo(map).bindPopup('Drop-off');
    L.polyline([[${trip.pickup_lat}, ${trip.pickup_lng}], [${trip.dropoff_lat}, ${trip.dropoff_lng}]], { color: '#0F172A', weight: 4, dashArray: '6,6' }).addTo(map);
    let riderMarker = null;
    async function poll() {
      try {
        const res = await fetch('/api/v1/trips/track/' + token);
        const json = await res.json();
        if (json.trip) {
          document.getElementById('statusBadge').textContent = json.trip.status;
          if (json.trip.rider_lat && json.trip.rider_lng) {
            if (!riderMarker) riderMarker = L.marker([json.trip.rider_lat, json.trip.rider_lng]).addTo(map).bindPopup('KAF Rider Live GPS');
            else riderMarker.setLatLng([json.trip.rider_lat, json.trip.rider_lng]);
          }
        }
      } catch {}
    }
    poll();
    setInterval(poll, 5000);
  </script>
</body>
</html>`);
  });

  return router;
}
