import { Platform } from 'react-native';
import * as Location from 'expo-location';

export interface LiveGpsSample {
  lat: number;
  lng: number;
  heading: number;
  speedKmh: number;
}

/**
 * Starts continuous real-device GPS tracking on iPhone/Android (expo-location) or Safari/Chrome Web.
 * Returns a stop() cleanup function.
 */
export async function startDeviceGpsStream(
  onUpdate: (sample: LiveGpsSample) => void,
  onError: (message: string) => void
): Promise<() => void> {
  if (Platform.OS === 'web') {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onError('Geolocation is not supported in this browser.');
      return () => {};
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        onUpdate({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          heading: Math.round(pos.coords.heading ?? 0),
          speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0,
        });
      },
      (err) => onError(err.message || 'Location permission denied.'),
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }

  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') {
    onError('GPS permission denied. Enable Location for KAF Rider in Settings.');
    return () => {};
  }

  const sub = await Location.watchPositionAsync(
    {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 4000,
      distanceInterval: 10,
    },
    (pos) => {
      onUpdate({
        lat: Number(pos.coords.latitude.toFixed(5)),
        lng: Number(pos.coords.longitude.toFixed(5)),
        heading: Math.round(pos.coords.heading ?? 0),
        speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0,
      });
    }
  );
  return () => sub.remove();
}
