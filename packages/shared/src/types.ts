export type UserRole = 'passenger' | 'rider' | 'support' | 'admin';
export type UserStatus = 'ACTIVE' | 'SUSPENDED';

export type VerificationStatus =
  | 'UNSUBMITTED'
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'SUSPENDED';

export type ServiceType = 'RIDE' | 'PARCEL';

export type TripStatus =
  | 'REQUESTED'
  | 'ACCEPTED'
  | 'ARRIVED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export type PaymentMethod =
  | 'CASH'
  | 'MOMO_MTN'
  | 'MOMO_TELECEL'
  | 'MOMO_AT'
  | 'CARD';

export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';

export type MoMoNetwork = 'MTN' | 'TELECEL' | 'AIRTELTIGO';

export type ParcelSize = 'SMALL' | 'MEDIUM' | 'LARGE';

export type SosStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';

export type TicketCategory =
  | 'PAYMENT'
  | 'LOST_ITEM'
  | 'SAFETY'
  | 'RIDER_ISSUE'
  | 'APP_BUG'
  | 'VERIFICATION'
  | 'OTHER';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export interface RegionConfig {
  id: string;
  name: string;
  country_code: string;
  country_name: string;
  currency_code: string;
  currency_symbol: string;
  phone_prefix: string;
  center_lat: number;
  center_lng: number;
  base_fare: number;
  per_km_rate: number;
  per_min_rate: number;
  min_fare: number;
  parcel_surcharge: number;
  surge_multiplier: number;
  commission_rate: number;
  emergency_police: string;
  emergency_ambulance: string;
  is_active: boolean | number;
}

export interface Landmark {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
}

export interface FareEstimateInput {
  pickupLat: number;
  pickupLng: number;
  dropoffLat: number;
  dropoffLng: number;
  serviceType: ServiceType;
  parcelSize?: ParcelSize;
  region: Pick<
    RegionConfig,
    | 'currency_code'
    | 'currency_symbol'
    | 'base_fare'
    | 'per_km_rate'
    | 'per_min_rate'
    | 'min_fare'
    | 'parcel_surcharge'
    | 'surge_multiplier'
    | 'commission_rate'
  >;
}

export interface FareEstimate {
  distanceKm: number;
  durationMin: number;
  baseFare: number;
  distanceFare: number;
  timeFare: number;
  parcelSurcharge: number;
  surgeMultiplier: number;
  totalFare: number;
  commissionGhs: number;
  riderEarningsGhs: number;
  currencyCode: string;
  currencySymbol: string;
}

export interface UserSummary {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
  phone_verified: boolean | number;
  avatar_url: string | null;
  rating_avg: number;
  rating_count: number;
  region_id: string;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  created_at: string;
}

export interface Motorbike {
  id: string;
  rider_user_id: string;
  make: string;
  model: string;
  year: number;
  color: string;
  plate_number: string;
  chassis_number: string | null;
  insurance_policy_number: string | null;
  insurance_expiry: string | null;
  roadworthy_cert_number: string | null;
  roadworthy_expiry: string | null;
  bike_photo_url: string | null;
  is_active: boolean | number;
  created_at: string;
}

export interface RiderProfile {
  user_id: string;
  ghana_card_number: string | null;
  ghana_card_doc_url: string | null;
  dvla_license_number: string | null;
  dvla_license_doc_url: string | null;
  verification_status: VerificationStatus;
  verification_notes: string | null;
  verified_by: string | null;
  verified_at: string | null;
  is_online: boolean | number;
  is_available: boolean | number;
  current_lat: number | null;
  current_lng: number | null;
  current_heading: number;
  last_location_at: string | null;
  momo_network: MoMoNetwork | null;
  momo_number: string | null;
  wallet_balance_ghs: number;
  commission_owed_ghs: number;
  total_trips: number;
  total_earnings_ghs: number;
  helmet_verified: boolean | number;
}

export interface Trip {
  id: string;
  booking_code: string;
  region_id: string;
  service_type: ServiceType;
  passenger_id: string;
  rider_id: string | null;
  motorbike_id: string | null;
  status: TripStatus;
  pickup_address: string;
  pickup_lat: number;
  pickup_lng: number;
  dropoff_address: string;
  dropoff_lat: number;
  dropoff_lng: number;
  distance_km: number;
  duration_min: number;
  base_fare_ghs: number;
  distance_fare_ghs: number;
  time_fare_ghs: number;
  parcel_surcharge_ghs: number;
  surge_multiplier: number;
  total_fare_ghs: number;
  currency_code: string;
  commission_ghs: number;
  rider_earnings_ghs: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  parcel_recipient_name: string | null;
  parcel_recipient_phone: string | null;
  parcel_size: ParcelSize | null;
  parcel_description: string | null;
  parcel_is_fragile: boolean | number;
  parcel_delivery_pin: string | null;
  parcel_pin_verified: boolean | number;
  share_token: string;
  cancelled_by: string | null;
  cancellation_reason: string | null;
  notes: string | null;
  requested_at: string;
  accepted_at: string | null;
  arrived_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  // Optional joined fields returned by API
  passenger_name?: string;
  passenger_phone?: string;
  passenger_rating?: number;
  rider_name?: string | null;
  rider_phone?: string | null;
  rider_rating?: number | null;
  rider_lat?: number | null;
  rider_lng?: number | null;
  bike_plate?: string | null;
  bike_make?: string | null;
  bike_model?: string | null;
  bike_color?: string | null;
}
