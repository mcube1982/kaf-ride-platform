import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

export interface MapMarkerPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  type: 'pickup' | 'dropoff' | 'rider' | 'nearby';
}

interface AccraMapProps {
  centerLat?: number;
  centerLng?: number;
  pickup?: { lat: number; lng: number; label: string } | null;
  dropoff?: { lat: number; lng: number; label: string } | null;
  riderLocation?: { lat: number; lng: number; label?: string } | null;
  nearbyRiders?: Array<{ user_id: string; full_name: string; current_lat: number; current_lng: number; plate_number?: string | null }>;
  height?: number;
}

/**
 * Interactive Leaflet / OpenStreetMap Accra map for Expo Web preview.
 */
export const AccraMap: React.FC<AccraMapProps> = ({
  centerLat = 5.585,
  centerLng = -0.195,
  pickup,
  dropoff,
  riderLocation,
  nearbyRiders = [],
  height = 240,
}) => {
  const html = useMemo(() => {
    const payload = JSON.stringify({
      centerLat,
      centerLng,
      pickup,
      dropoff,
      riderLocation,
      nearbyRiders,
    });

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #0F172A; font-family: system-ui, sans-serif; }
    .kaf-pin { display:flex; align-items:center; justify-content:center; border-radius:999px; font-weight:700; font-size:12px; color:#fff; box-shadow:0 2px 8px rgba(0,0,0,0.45); border:2px solid #fff; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const data = ${payload};
    const map = L.map('map', { zoomControl: true, attributionControl: false }).setView([data.centerLat, data.centerLng], 12);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', { maxZoom: 19 }).addTo(map);
    const bounds = [];

    const makeIcon = (bg, txt, size) => L.divIcon({
      className: '',
      html: '<div class="kaf-pin" style="background:' + bg + ';width:' + size + 'px;height:' + size + 'px;">' + txt + '</div>',
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2]
    });

    if (data.pickup) {
      L.marker([data.pickup.lat, data.pickup.lng], { icon: makeIcon('#10B981', 'P', 28) })
        .addTo(map).bindPopup('<b>Pickup:</b> ' + data.pickup.label);
      bounds.push([data.pickup.lat, data.pickup.lng]);
    }
    if (data.dropoff) {
      L.marker([data.dropoff.lat, data.dropoff.lng], { icon: makeIcon('#F59E0B', 'D', 28) })
        .addTo(map).bindPopup('<b>Drop-off:</b> ' + data.dropoff.label);
      bounds.push([data.dropoff.lat, data.dropoff.lng]);
    }
    if (data.pickup && data.dropoff) {
      L.polyline([[data.pickup.lat, data.pickup.lng], [data.dropoff.lat, data.dropoff.lng]], {
        color: '#0F172A', weight: 4, dashArray: '8, 6', opacity: 0.85
      }).addTo(map);
    }
    if (data.riderLocation) {
      L.marker([data.riderLocation.lat, data.riderLocation.lng], { icon: makeIcon('#0F172A', '🏍️', 34) })
        .addTo(map).bindPopup('<b>Your KAF Rider</b><br/>' + (data.riderLocation.label || 'Live GPS'));
      bounds.push([data.riderLocation.lat, data.riderLocation.lng]);
    }
    (data.nearbyRiders || []).forEach((r) => {
      if (r.current_lat && r.current_lng) {
        L.marker([r.current_lat, r.current_lng], { icon: makeIcon('#1E293B', '🏍️', 26) })
          .addTo(map).bindPopup('<b>' + r.full_name + '</b><br/>' + (r.plate_number || 'Verified KAF Bike'));
      }
    });
    if (bounds.length >= 2) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 14);
    }
  </script>
</body>
</html>`;
  }, [centerLat, centerLng, pickup, dropoff, riderLocation, nearbyRiders]);

  return (
    <View style={[styles.container, { height }]}>
      <iframe
        title="KAF Accra Live Map"
        srcDoc={html}
        style={{ width: '100%', height: '100%', border: 'none', borderRadius: 16 }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
});
