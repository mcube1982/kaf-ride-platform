import React from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';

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
  return (
    <View style={[styles.container, { height }]}>
      <MapView
        style={StyleSheet.absoluteFillObject}
        initialRegion={{
          latitude: riderLat,
          longitude: riderLng,
          latitudeDelta: 0.06,
          longitudeDelta: 0.06,
        }}
      >
        <Marker coordinate={{ latitude: riderLat, longitude: riderLng }} title="My Motorbike" pinColor="#F59E0B" />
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
            pinColor="#EF4444"
          />
        )}
        {pickup && dropoff && (
          <Polyline
            coordinates={[
              { latitude: riderLat, longitude: riderLng },
              { latitude: pickup.lat, longitude: pickup.lng },
              { latitude: dropoff.lat, longitude: dropoff.lng },
            ]}
            strokeColor="#F59E0B"
            strokeWidth={3}
          />
        )}
      </MapView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { width: '100%', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#334155' },
});
