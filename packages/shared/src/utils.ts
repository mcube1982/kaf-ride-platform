import { PARCEL_SIZE_META } from './constants';
import { FareEstimate, FareEstimateInput, MoMoNetwork, PaymentMethod } from './types';

/**
 * Normalizes Ghanaian (and international E.164) phone numbers.
 * Examples:
 *  "024 123 4567"   -> "+233241234567"
 *  "233541234567"   -> "+233541234567"
 *  "+233201234567"  -> "+233201234567"
 */
export function normalizeGhanaPhone(raw: string, defaultPrefix = '+233'): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';

  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  if (cleaned.startsWith('00')) {
    return `+${cleaned.slice(2)}`;
  }
  const numericPrefix = defaultPrefix.replace('+', '');
  if (cleaned.startsWith(numericPrefix) && cleaned.length >= numericPrefix.length + 9) {
    return `+${cleaned}`;
  }
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return `${defaultPrefix}${cleaned.slice(1)}`;
  }
  if (/^\d{9}$/.test(cleaned)) {
    return `${defaultPrefix}${cleaned}`;
  }
  return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
}

export function isValidPhone(phone: string): boolean {
  const normalized = normalizeGhanaPhone(phone);
  return /^\+\d{10,15}$/.test(normalized);
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * Computes transparent upfront GHS fare breakdown for Accra rides and parcel deliveries.
 * Road adjustment factor (1.28) converts straight-line GPS distance to realistic Accra road distance.
 */
export function calculateFareEstimate(input: FareEstimateInput): FareEstimate {
  const straightKm = haversineKm(
    input.pickupLat,
    input.pickupLng,
    input.dropoffLat,
    input.dropoffLng
  );
  const roadDistanceKm = Math.max(0.8, roundMoney(straightKm * 1.28));
  // Average urban motorbike speed in Accra traffic: ~26 km/h + 3 min pickup/handoff buffer
  const durationMin = Math.max(5, Math.round((roadDistanceKm / 26) * 60 + 3));

  const baseFare = roundMoney(Number(input.region.base_fare));
  const distanceFare = roundMoney(roadDistanceKm * Number(input.region.per_km_rate));
  const timeFare = roundMoney(durationMin * Number(input.region.per_min_rate));

  let parcelSurcharge = 0;
  if (input.serviceType === 'PARCEL') {
    const sizeKey = input.parcelSize || 'SMALL';
    const sizeExtra = PARCEL_SIZE_META[sizeKey]?.extraGhs ?? 0;
    parcelSurcharge = roundMoney(Number(input.region.parcel_surcharge) + sizeExtra);
  }

  const surgeMultiplier = Number(input.region.surge_multiplier) || 1;
  const rawSubtotal = (baseFare + distanceFare + timeFare + parcelSurcharge) * surgeMultiplier;
  // Round fare neatly to nearest 0.50 GHS for easy cash & MoMo transactions
  const floored = Math.max(Number(input.region.min_fare), rawSubtotal);
  const totalFare = roundMoney(Math.ceil(floored * 2) / 2);

  const commissionRate = Number(input.region.commission_rate) || 0.15;
  const commissionGhs = roundMoney(totalFare * commissionRate);
  const riderEarningsGhs = roundMoney(totalFare - commissionGhs);

  return {
    distanceKm: roadDistanceKm,
    durationMin,
    baseFare,
    distanceFare,
    timeFare,
    parcelSurcharge,
    surgeMultiplier,
    totalFare,
    commissionGhs,
    riderEarningsGhs,
    currencyCode: input.region.currency_code,
    currencySymbol: input.region.currency_symbol,
  };
}

export function formatGHS(amount: number | string | null | undefined, symbol = 'GH₵'): string {
  const num = Number(amount ?? 0);
  return `${symbol} ${num.toFixed(2)}`;
}

export function paymentMethodToMoMoNetwork(method: PaymentMethod): MoMoNetwork | null {
  switch (method) {
    case 'MOMO_MTN':
      return 'MTN';
    case 'MOMO_TELECEL':
      return 'TELECEL';
    case 'MOMO_AT':
      return 'AIRTELTIGO';
    default:
      return null;
  }
}

export function isMoMoPayment(method: PaymentMethod): boolean {
  return method === 'MOMO_MTN' || method === 'MOMO_TELECEL' || method === 'MOMO_AT';
}
