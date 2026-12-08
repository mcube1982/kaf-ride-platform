import React from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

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
 * Native Google Maps / Apple Maps component for Android and iOS builds.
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
  return (
    <View style={[styles.container, { height }]}>
      <MapView
        style={StyleSheet.absoluteFillObject}
        initialRegion={{
          latitude: pickup?.lat ?? centerLat,
          longitude: pickup?.lng ?? centerLng,
          latitudeDelta: 0.08,
          longitudeDelta: 0.08,
        }}
      >
        {pickup && (
          <Marker
            coordinate={{ latitude: pickup.lat, longitude: pickup.lng }}
            title="Pickup"
            description={pickup.label}
            pinColor="#10B981"
          />
        )}
        {dropoff && (
          <Marker
            coordinate={{ latitude: dropoff.lat, longitude: dropoff.lng }}
            title="Drop-off"
            description={dropoff.label}
            pinColor="#F59E0B"
          />
        )}
        {pickup && dropoff && (
          <Polyline
            coordinates={[
              { latitude: pickup.lat, longitude: pickup.lng },
              { latitude: dropoff.lat, longitude: dropoff.lng },
            ]}
            strokeColor="#0F172A"
            strokeWidth={3}
          />
        )}
        {riderLocation && (
          <Marker
            coordinate={{ latitude: riderLocation.lat, longitude: riderLocation.lng }}
            title="Your KAF Rider"
            description={riderLocation.label || 'Live GPS'}
            pinColor="#0F172A"
          />
        )}
        {nearbyRiders.map((r) => (
          <Marker
            key={r.user_id}
            coordinate={{ latitude: r.current_lat, longitude: r.current_lng }}
            title={r.full_name}
            description={r.plate_number || 'Verified KAF Motorbike'}
            pinColor="#1E293B"
          />
        ))}
      </MapView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
});
