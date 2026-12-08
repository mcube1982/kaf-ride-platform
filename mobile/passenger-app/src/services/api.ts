import { Platform } from 'react-native';
import { io, Socket } from 'socket.io-client';

const STORAGE_KEY_URL = 'kaf_passenger_api_url';
const STORAGE_KEY_TOKEN = 'kaf_passenger_token';

function defaultApiUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const saved = window.localStorage.getItem(STORAGE_KEY_URL);
    if (saved) return saved;
  }
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.location.hostname && window.location.hostname !== 'localhost') {
      return `http://${window.location.hostname}:4000`;
    }
  }
  return 'http://localhost:4000';
}

let apiUrl = defaultApiUrl();
let authToken: string | null =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.localStorage.getItem(STORAGE_KEY_TOKEN)
    : null;

export function getApiUrl(): string {
  return apiUrl;
}

export function setApiUrl(nextUrl: string): void {
  apiUrl = nextUrl.trim().replace(/\/+$/, '') || 'http://localhost:4000';
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY_URL, apiUrl);
  }
}

export function getToken(): string | null {
  return authToken;
}

export function setToken(token: string | null): void {
  authToken = token;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (token) window.localStorage.setItem(STORAGE_KEY_TOKEN, token);
    else window.localStorage.removeItem(STORAGE_KEY_TOKEN);
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  const res = await fetch(`${apiUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }
  return json as T;
}

export function connectSocket(token: string): Socket {
  return io(apiUrl, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });
}
