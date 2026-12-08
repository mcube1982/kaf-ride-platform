import { Platform } from 'react-native';
import * as Location from 'expo-location';

export interface DeviceCoords {
  lat: number;
  lng: number;
  heading?: number;
  speedKmh?: number;
}

/**
 * Reads current live GPS coordinates on iPhone, Android (expo-location), or Web/Safari (navigator.geolocation).
 */
export async function getCurrentDeviceLocation(): Promise<DeviceCoords> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      throw new Error('Browser geolocation is unavailable on this device.');
    }
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
            heading: pos.coords.heading ?? 0,
            speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0,
          }),
        (err) => reject(new Error(err.message || 'Location permission denied.')),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Location permission was denied. Enable GPS for KAF in Settings.');
  }
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return {
    lat: Number(pos.coords.latitude.toFixed(5)),
    lng: Number(pos.coords.longitude.toFixed(5)),
    heading: pos.coords.heading ?? 0,
    speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0,
  };
}
