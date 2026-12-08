import { Landmark, MoMoNetwork, ParcelSize, PaymentMethod } from './types';

export const KAF_COLORS = {
  gold: '#F59E0B',
  goldDark: '#D97706',
  obsidian: '#0F172A',
  slate: '#1E293B',
  muted: '#64748B',
  canvas: '#F8FAFC',
  white: '#FFFFFF',
  emerald: '#10B981',
  danger: '#EF4444',
  warning: '#F97316',
  info: '#3B82F6',
  border: '#E2E8F0',
} as const;

export const ACCRA_CENTER = {
  lat: 5.6037,
  lng: -0.187,
};

export const ACCRA_LANDMARKS: Landmark[] = [
  { id: 'circle', name: 'Kwame Nkrumah Circle Interchange', area: 'Central Accra', lat: 5.5701, lng: -0.2143 },
  { id: 'osu', name: 'Osu Oxford Street', area: 'Osu', lat: 5.556, lng: -0.1818 },
  { id: 'airport', name: 'Kotoka International Airport (Airport City)', area: 'Airport Residential', lat: 5.6052, lng: -0.1668 },
  { id: 'east-legon', name: 'A&C Mall, East Legon', area: 'East Legon', lat: 5.6355, lng: -0.1563 },
  { id: 'legon', name: 'University of Ghana Main Gate', area: 'Legon', lat: 5.6506, lng: -0.187 },
  { id: 'madina', name: 'Madina Zongo Junction', area: 'Madina', lat: 5.6797, lng: -0.1674 },
  { id: 'makola', name: 'Makola Market', area: 'Accra Central', lat: 5.548, lng: -0.2073 },
  { id: 'kaneshie', name: 'Kaneshie Market Complex', area: 'Kaneshie', lat: 5.5658, lng: -0.2336 },
  { id: 'spintex', name: 'Accra Mall / Spintex Junction', area: 'Tetteh Quarshie', lat: 5.6224, lng: -0.1731 },
  { id: 'labadi', name: 'Labadi Beach Hotel', area: 'La', lat: 5.5612, lng: -0.1394 },
  { id: 'cantonments', name: 'Cantonments (US Embassy Area)', area: 'Cantonments', lat: 5.5784, lng: -0.1711 },
  { id: 'achimota', name: 'Achimota Retail Centre', area: 'Achimota', lat: 5.6161, lng: -0.2286 },
  { id: 'dansoman', name: 'Dansoman Roundabout', area: 'Dansoman', lat: 5.553, lng: -0.2611 },
  { id: 'lapaz', name: 'Lapaz N1 Junction', area: 'Lapaz', lat: 5.6075, lng: -0.2495 },
  { id: 'tema-station', name: 'Tema Station / Independence Square', area: 'Ministries', lat: 5.5484, lng: -0.1947 },
];

export const GHANA_EMERGENCY_NUMBERS = [
  { label: 'Ghana Police Service', number: '191', alt: '18555' },
  { label: 'National Ambulance Service', number: '193', alt: '112' },
  { label: 'Ghana National Fire Service', number: '192', alt: '112' },
  { label: 'KAF 24/7 Accra Safety Desk', number: '+233302000911', alt: '0302000911' },
] as const;

export const PARCEL_SIZE_META: Record<
  ParcelSize,
  { label: string; maxWeightKg: number; extraGhs: number; examples: string }
> = {
  SMALL: {
    label: 'Small',
    maxWeightKg: 3,
    extraGhs: 0,
    examples: 'Documents, keys, phone, small medicine pack',
  },
  MEDIUM: {
    label: 'Medium',
    maxWeightKg: 8,
    extraGhs: 4,
    examples: 'Food pack, shoebox, clothing bag, laptop',
  },
  LARGE: {
    label: 'Large',
    maxWeightKg: 15,
    extraGhs: 9,
    examples: 'Delivery box, groceries, backpack (fits carrier box)',
  },
};

export const PAYMENT_METHOD_META: Record<
  PaymentMethod,
  { label: string; shortLabel: string; momoNetwork?: MoMoNetwork; color: string; isDigital: boolean }
> = {
  CASH: {
    label: 'Cash (Ghana Cedis)',
    shortLabel: 'Cash',
    color: '#10B981',
    isDigital: false,
  },
  MOMO_MTN: {
    label: 'MTN Mobile Money',
    shortLabel: 'MTN MoMo',
    momoNetwork: 'MTN',
    color: '#EAB308',
    isDigital: true,
  },
  MOMO_TELECEL: {
    label: 'Telecel Cash',
    shortLabel: 'Telecel Cash',
    momoNetwork: 'TELECEL',
    color: '#DC2626',
    isDigital: true,
  },
  MOMO_AT: {
    label: 'AT Money (AirtelTigo)',
    shortLabel: 'AT Money',
    momoNetwork: 'AIRTELTIGO',
    color: '#2563EB',
    isDigital: true,
  },
  CARD: {
    label: 'Visa / Mastercard',
    shortLabel: 'Card',
    color: '#6366F1',
    isDigital: true,
  },
};

export const RATING_TAGS_FOR_RIDER = [
  'Safe Riding',
  'Helmet Provided',
  'Polite & Respectful',
  'Fast Navigation',
  'Clean Motorbike',
  'Careful Parcel Handling',
] as const;

export const RATING_TAGS_FOR_PASSENGER = [
  'Polite Passenger',
  'Ready at Pickup',
  'Clear Directions',
  'Smooth Payment',
] as const;
