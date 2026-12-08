import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

interface RiderMapProps {
  riderLat: number;
  riderLng: number;
  pickup?: { lat: number; lng: number; label: string } | null;
  dropoff?: { lat: number; lng: number; label: string } | null;
  height?: number;
}

export const RiderMap: React.FC<RiderMapProps> = ({
  riderLat,
  riderLng,
  pickup,
  dropoff,
  height = 210,
}) => {
  const html = useMemo(() => {
    const data = JSON.stringify({ riderLat, riderLng, pickup, dropoff });
    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #0F172A; }
    .pin { display:flex; align-items:center; justify-content:center; border-radius:999px; font-weight:800; color:#fff; border:2px solid #fff; box-shadow:0 2px 8px rgba(0,0,0,0.5); }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const d = ${data};
    const map = L.map('map', { zoomControl: true, attributionControl: false }).setView([d.riderLat, d.riderLng], 13);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { maxZoom: 19 }).addTo(map);
    const bounds = [[d.riderLat, d.riderLng]];
    const icon = (bg, txt, sz) => L.divIcon({
      className: '',
      html: '<div class="pin" style="background:'+bg+';width:'+sz+'px;height:'+sz+'px;">'+txt+'</div>',
      iconSize: [sz, sz],
      iconAnchor: [sz/2, sz/2]
    });
    L.marker([d.riderLat, d.riderLng], { icon: icon('#F59E0B', '🏍️', 34) }).addTo(map).bindPopup('Your Motorbike (Live GPS)');
    if (d.pickup) {
      L.marker([d.pickup.lat, d.pickup.lng], { icon: icon('#10B981', 'P', 28) }).addTo(map).bindPopup('Pickup: ' + d.pickup.label);
      bounds.push([d.pickup.lat, d.pickup.lng]);
    }
    if (d.dropoff) {
      L.marker([d.dropoff.lat, d.dropoff.lng], { icon: icon('#EF4444', 'D', 28) }).addTo(map).bindPopup('Dropoff: ' + d.dropoff.label);
      bounds.push([d.dropoff.lat, d.dropoff.lng]);
    }
    if (d.pickup && d.dropoff) {
      L.polyline([[d.riderLat, d.riderLng], [d.pickup.lat, d.pickup.lng], [d.dropoff.lat, d.dropoff.lng]], {
        color: '#F59E0B', weight: 3.5, dashArray: '6, 6'
      }).addTo(map);
    }
    if (bounds.length >= 2) map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
  </script>
</body>
</html>`;
  }, [riderLat, riderLng, pickup, dropoff]);

  return (
    <View style={[styles.container, { height }]}>
      <iframe
        title="KAF Rider Accra GPS Map"
        srcDoc={html}
        style={{ width: '100%', height: '100%', border: 'none', borderRadius: 16 }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { width: '100%', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#334155' },
});
