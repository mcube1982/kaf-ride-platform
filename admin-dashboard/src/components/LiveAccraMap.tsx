import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

interface LiveAccraMapProps {
  riders: any[];
  activeTrips: any[];
  activeSos: any[];
}

export const LiveAccraMap: React.FC<LiveAccraMapProps> = ({ riders, activeTrips, activeSos }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView([5.5913, -0.1945], 12);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const makeIcon = (bg: string, label: string, size = 30) =>
      L.divIcon({
        className: '',
        html: `<div style="background:${bg};width:${size}px;height:${size}px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:13px;">${label}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

    riders.forEach((r) => {
      if (r.current_lat == null || r.current_lng == null) return;
      const color = r.is_online ? (r.is_available ? '#10B981' : '#F59E0B') : '#64748B';
      L.marker([r.current_lat, r.current_lng], { icon: makeIcon(color, '🏍️', 32) })
        .addTo(group)
        .bindPopup(
          `<strong>${r.full_name}</strong><br/>Plate: ${r.plate_number || 'N/A'}<br/>Bike: ${r.make || ''} ${r.model || ''}<br/>Status: ${
            r.is_online ? (r.is_available ? 'Online & Available' : 'On Active Trip') : 'Offline'
          }<br/>KYC: ${r.verification_status}`
        );
    });

    activeTrips.forEach((t) => {
      L.marker([t.pickup_lat, t.pickup_lng], { icon: makeIcon('#0F172A', t.service_type === 'PARCEL' ? '📦' : 'P', 26) })
        .addTo(group)
        .bindPopup(`<strong>${t.booking_code} (${t.service_type})</strong><br/>Pickup: ${t.pickup_address}<br/>Status: ${t.status}`);

      L.marker([t.dropoff_lat, t.dropoff_lng], { icon: makeIcon('#D97706', 'D', 24) })
        .addTo(group)
        .bindPopup(`<strong>Drop-off (${t.booking_code})</strong><br/>${t.dropoff_address}`);

      L.polyline(
        [
          [t.pickup_lat, t.pickup_lng],
          [t.dropoff_lat, t.dropoff_lng],
        ],
        { color: '#0F172A', weight: 3, dashArray: '7, 6', opacity: 0.75 }
      ).addTo(group);
    });

    activeSos.forEach((s) => {
      L.marker([s.lat, s.lng], { icon: makeIcon('#DC2626', 'SOS', 38) })
        .addTo(group)
        .bindPopup(
          `<strong style="color:#DC2626;">🚨 ACTIVE SOS ALERT</strong><br/>User: ${s.user_name} (${s.user_phone})<br/>${s.description}<br/>Trip: ${s.booking_code || 'N/A'}`
        );
    });
  }, [riders, activeTrips, activeSos]);

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: 500, borderRadius: 16, overflow: 'hidden', border: '1px solid #e2e8f0' }}
    />
  );
};
