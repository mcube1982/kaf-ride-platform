import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ACCRA_CENTER,
  formatGHS,
  KAF_COLORS,
  PAYMENT_METHOD_META,
  RiderProfile,
  Trip,
  UserSummary,
} from '@kaf/shared';
import { Socket } from 'socket.io-client';
import { RiderMap } from '../components/RiderMap';
import { apiRequest } from '../services/api';
import { startDeviceGpsStream } from '../services/gpsWatcher';

interface CockpitScreenProps {
  user: UserSummary;
  profile: RiderProfile | null;
  socket: Socket | null;
  onProfileChange: (p: RiderProfile) => void;
  onGoToVerifyTab: () => void;
}

export const CockpitScreen: React.FC<CockpitScreenProps> = ({
  user,
  profile,
  socket,
  onProfileChange,
  onGoToVerifyTab,
}) => {
  const [coords, setCoords] = useState({
    lat: profile?.current_lat ?? ACCRA_CENTER.lat,
    lng: profile?.current_lng ?? ACCRA_CENTER.lng,
  });
  const [openOffers, setOpenOffers] = useState<any[]>([]);
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [deliveryPinInput, setDeliveryPinInput] = useState('');
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [liveGpsActive, setLiveGpsActive] = useState(false);
  const [banner, setBanner] = useState<{ type: 'info' | 'error' | 'sos'; text: string } | null>(null);

  const isApproved = profile?.verification_status === 'APPROVED';
  const isOnline = Boolean(profile?.is_online);

  const refreshCockpit = async () => {
    try {
      const [meRes, tripsRes, offersRes] = await Promise.all([
        apiRequest<{ profile: RiderProfile }>('/api/v1/riders/me'),
        apiRequest<{ trips: Trip[] }>('/api/v1/trips'),
        apiRequest<{ trips: any[] }>('/api/v1/trips/available'),
      ]);
      if (meRes.profile) {
        onProfileChange(meRes.profile);
        if (meRes.profile.current_lat && meRes.profile.current_lng) {
          setCoords({ lat: meRes.profile.current_lat, lng: meRes.profile.current_lng });
        }
      }
      const ongoing = (tripsRes.trips || []).find((t) =>
        ['ACCEPTED', 'ARRIVED', 'IN_PROGRESS'].includes(t.status)
      );
      setActiveTrip(ongoing || null);
      if (ongoing) {
        const detail = await apiRequest<{ messages: any[] }>(`/api/v1/trips/${ongoing.id}`);
        setChatMessages(detail.messages || []);
      }
      setOpenOffers(offersRes.trips || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    refreshCockpit();
  }, []);

  // Continuous live device GPS streaming when enabled & rider is online
  useEffect(() => {
    if (!liveGpsActive || !isOnline) return;
    let stopFn: (() => void) | null = null;
    let cancelled = false;

    startDeviceGpsStream(
      (sample) => {
        if (cancelled) return;
        setCoords({ lat: sample.lat, lng: sample.lng });
        socket?.emit('rider:location_update', {
          lat: sample.lat,
          lng: sample.lng,
          heading: sample.heading,
          speedKmh: sample.speedKmh,
          tripId: activeTrip?.id,
        });
      },
      (errMsg) => {
        if (cancelled) return;
        setLiveGpsActive(false);
        setBanner({ type: 'error', text: `Live GPS stopped: ${errMsg}` });
      }
    ).then((stop) => {
      if (cancelled) stop();
      else stopFn = stop;
    });

    return () => {
      cancelled = true;
      stopFn?.();
    };
  }, [liveGpsActive, isOnline, activeTrip?.id, socket]);

  useEffect(() => {
    if (!socket) return;

    const onNewOffer = (payload: { trip: any; pickupDistanceKm: number }) => {
      setOpenOffers((prev) => {
        if (prev.some((t) => t.id === payload.trip.id)) return prev;
        return [{ ...payload.trip, pickupDistanceKm: payload.pickupDistanceKm }, ...prev];
      });
      setBanner({
        type: 'info',
        text: `New ${payload.trip.service_type} offer (${formatGHS(payload.trip.total_fare_ghs)}) near ${payload.trip.pickup_address}!`,
      });
    };

    const onOfferTaken = ({ tripId }: { tripId: string }) => {
      setOpenOffers((prev) => prev.filter((t) => t.id !== tripId));
    };

    const onTripUpdated = (trip: Trip) => {
      if (trip.status === 'CANCELLED' || trip.status === 'COMPLETED') {
        setActiveTrip(null);
        refreshCockpit();
      } else {
        setActiveTrip(trip);
      }
    };

    const onMessage = (msg: any) => {
      setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };

    const onVerification = (updatedProfile: RiderProfile) => {
      onProfileChange(updatedProfile);
      setBanner({
        type: 'info',
        text: `Your rider verification status is now: ${updatedProfile.verification_status}`,
      });
    };

    socket.on('dispatch:new_offer', onNewOffer);
    socket.on('dispatch:offer_taken', onOfferTaken);
    socket.on('trip:updated', onTripUpdated);
    socket.on('trip:message', onMessage);
    socket.on('rider:verification_updated', onVerification);

    return () => {
      socket.off('dispatch:new_offer', onNewOffer);
      socket.off('dispatch:offer_taken', onOfferTaken);
      socket.off('trip:updated', onTripUpdated);
      socket.off('trip:message', onMessage);
      socket.off('rider:verification_updated', onVerification);
    };
  }, [socket]);

  const toggleOnline = async () => {
    setBanner(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ profile: RiderProfile }>('/api/v1/riders/availability', {
        method: 'PATCH',
        body: { isOnline: !isOnline, lat: coords.lat, lng: coords.lng },
      });
      onProfileChange(res.profile);
      if (res.profile.is_online) {
        const offersRes = await apiRequest<{ trips: any[] }>('/api/v1/trips/available');
        setOpenOffers(offersRes.trips || []);
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const broadcastGpsStep = async () => {
    // Move slightly toward pickup or dropoff (or simulate riding along Accra roads)
    const targetLat = activeTrip
      ? activeTrip.status === 'IN_PROGRESS'
        ? activeTrip.dropoff_lat
        : activeTrip.pickup_lat
      : coords.lat + 0.002;
    const targetLng = activeTrip
      ? activeTrip.status === 'IN_PROGRESS'
        ? activeTrip.dropoff_lng
        : activeTrip.pickup_lng
      : coords.lng + 0.002;

    const nextLat = Number((coords.lat + (targetLat - coords.lat) * 0.35).toFixed(5));
    const nextLng = Number((coords.lng + (targetLng - coords.lng) * 0.35).toFixed(5));
    setCoords({ lat: nextLat, lng: nextLng });

    socket?.emit('rider:location_update', {
      lat: nextLat,
      lng: nextLng,
      heading: 60,
      speedKmh: 32,
      tripId: activeTrip?.id,
    });
    await apiRequest('/api/v1/riders/location', {
      method: 'POST',
      body: { lat: nextLat, lng: nextLng, heading: 60, speedKmh: 32, tripId: activeTrip?.id },
    }).catch(() => {});
    setBanner({ type: 'info', text: `Live GPS streamed (${nextLat}, ${nextLng}) to Passenger & Admin Map.` });
  };

  const handleAcceptOffer = async (tripId: string) => {
    setBanner(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ trip: Trip }>(`/api/v1/trips/${tripId}/accept`, { method: 'POST' });
      setActiveTrip(res.trip);
      setOpenOffers((prev) => prev.filter((o) => o.id !== tripId));
      setChatMessages([]);
      socket?.emit('trip:join', res.trip.id);
      setBanner({ type: 'info', text: `Accepted ${res.trip.booking_code}! Head to pickup.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleProgressTrip = async (nextStatus: 'ARRIVED' | 'IN_PROGRESS' | 'COMPLETED') => {
    if (!activeTrip) return;
    setBanner(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ trip: Trip }>(`/api/v1/trips/${activeTrip.id}/status`, {
        method: 'POST',
        body: {
          status: nextStatus,
          deliveryPin: nextStatus === 'COMPLETED' && activeTrip.service_type === 'PARCEL' ? deliveryPinInput : undefined,
          confirmCashCollected: true,
        },
      });
      if (nextStatus === 'COMPLETED') {
        setActiveTrip(null);
        setDeliveryPinInput('');
        setBanner({
          type: 'info',
          text: `Job ${res.trip.booking_code} completed! Net earnings: ${formatGHS(res.trip.rider_earnings_ghs)}.`,
        });
        refreshCockpit();
      } else {
        setActiveTrip(res.trip);
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleSendChat = async () => {
    if (!activeTrip || !chatInput.trim()) return;
    const text = chatInput.trim();
    setChatInput('');
    try {
      const res = await apiRequest<{ message: any }>(`/api/v1/trips/${activeTrip.id}/messages`, {
        method: 'POST',
        body: { body: text },
      });
      setChatMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
    } catch {
      // ignore
    }
  };

  const handleSos = async () => {
    try {
      await apiRequest('/api/v1/safety/sos', {
        method: 'POST',
        body: {
          tripId: activeTrip?.id,
          lat: coords.lat,
          lng: coords.lng,
          locationLabel: `Rider GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
          description: 'KAF Rider triggered SOS Emergency Alert!',
        },
      });
      setBanner({ type: 'sos', text: '🚨 SOS ALERT SENT! KAF Accra Safety Desk has your live GPS. Police: 191.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {banner && (
        <View
          style={[
            styles.banner,
            banner.type === 'error'
              ? { backgroundColor: '#7F1D1D' }
              : banner.type === 'sos'
              ? { backgroundColor: '#DC2626' }
              : { backgroundColor: '#064E3B' },
          ]}
        >
          <Text style={styles.bannerText}>{banner.text}</Text>
        </View>
      )}

      {/* Verification Gate Warning */}
      {!isApproved && (
        <View style={styles.verifyAlert}>
          <Text style={styles.verifyAlertTitle}>
            Verification Status: {profile?.verification_status || 'UNSUBMITTED'}
          </Text>
          <Text style={styles.verifyAlertSub}>
            {profile?.verification_notes ||
              'Register your personally owned motorbike, Ghana Card, and DVLA License to start earning on KAF.'}
          </Text>
          <TouchableOpacity style={styles.verifyBtn} onPress={onGoToVerifyTab}>
            <Text style={styles.verifyBtnText}>Open My Bike & KYC Verification</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Online/Offline Cockpit Bar */}
      <View style={styles.statusBar}>
        <View>
          <Text style={styles.statusTitle}>{isOnline ? '🟢 YOU ARE ONLINE' : '⚫ YOU ARE OFFLINE'}</Text>
          <Text style={styles.statusSub}>
            Wallet: {formatGHS(profile?.wallet_balance_ghs)} • Trips: {profile?.total_trips ?? 0}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity style={styles.sosPill} onPress={handleSos}>
            <Text style={styles.sosPillText}>SOS</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.onlineBtn, isOnline ? styles.onlineBtnOn : styles.onlineBtnOff]}
            onPress={toggleOnline}
            disabled={loading}
          >
            <Text style={styles.onlineBtnText}>{isOnline ? 'Go Offline' : 'Go Online'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Live Accra Map */}
      <RiderMap
        riderLat={coords.lat}
        riderLng={coords.lng}
        pickup={
          activeTrip
            ? { lat: activeTrip.pickup_lat, lng: activeTrip.pickup_lng, label: activeTrip.pickup_address }
            : null
        }
        dropoff={
          activeTrip
            ? { lat: activeTrip.dropoff_lat, lng: activeTrip.dropoff_lng, label: activeTrip.dropoff_address }
            : null
        }
      />

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <TouchableOpacity
          style={[
            styles.gpsBtn,
            { flex: 1 },
            liveGpsActive && { backgroundColor: '#064E3B', borderColor: '#10B981' },
          ]}
          onPress={() => setLiveGpsActive((v) => !v)}
        >
          <Text style={styles.gpsBtnText}>
            {liveGpsActive ? '🟢 Live Phone GPS: ON' : '📍 Start Live Phone GPS'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.gpsBtn, { flex: 1 }]} onPress={broadcastGpsStep}>
          <Text style={styles.gpsBtnText}>📡 Demo GPS Step</Text>
        </TouchableOpacity>
      </View>

      {/* ACTIVE JOB PANEL */}
      {activeTrip ? (
        <View style={styles.jobCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.jobBadge}>
              {activeTrip.service_type === 'PARCEL' ? '📦 ACTIVE PARCEL' : '🏍️ ACTIVE RIDE'} •{' '}
              {activeTrip.booking_code}
            </Text>
            <Text style={styles.jobFare}>{formatGHS(activeTrip.rider_earnings_ghs)} net</Text>
          </View>

          <Text style={styles.jobHeadline}>Status: {activeTrip.status}</Text>
          <Text style={styles.jobLine}>👤 Passenger: {activeTrip.passenger_name} ({activeTrip.passenger_phone})</Text>
          <Text style={styles.jobLine}>🟢 Pickup: {activeTrip.pickup_address}</Text>
          <Text style={styles.jobLine}>🟠 Drop-off: {activeTrip.dropoff_address}</Text>
          <Text style={styles.jobLine}>
            💳 Payment: {PAYMENT_METHOD_META[activeTrip.payment_method]?.label} ({formatGHS(activeTrip.total_fare_ghs)}) —{' '}
            {activeTrip.payment_status}
          </Text>

          {activeTrip.service_type === 'PARCEL' && (
            <View style={styles.parcelBox}>
              <Text style={styles.parcelTitle}>
                📦 Parcel ({activeTrip.parcel_size}) {activeTrip.parcel_is_fragile ? '• FRAGILE ⚠️' : ''}
              </Text>
              <Text style={styles.parcelText}>Item: {activeTrip.parcel_description}</Text>
              <Text style={styles.parcelText}>
                Recipient: {activeTrip.parcel_recipient_name} ({activeTrip.parcel_recipient_phone})
              </Text>
            </View>
          )}

          {/* Action Stepper */}
          {activeTrip.status === 'ACCEPTED' && (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => handleProgressTrip('ARRIVED')}
              disabled={loading}
            >
              <Text style={styles.actionBtnText}>1. Mark Arrived at Pickup</Text>
            </TouchableOpacity>
          )}

          {(activeTrip.status === 'ACCEPTED' || activeTrip.status === 'ARRIVED') && (
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: '#10B981' }]}
              onPress={() => handleProgressTrip('IN_PROGRESS')}
              disabled={loading}
            >
              <Text style={[styles.actionBtnText, { color: '#FFF' }]}>
                {activeTrip.service_type === 'PARCEL' ? '2. Confirm Parcel Picked Up' : '2. Start Passenger Ride'}
              </Text>
            </TouchableOpacity>
          )}

          {activeTrip.status === 'IN_PROGRESS' && (
            <View style={{ gap: 8 }}>
              {activeTrip.service_type === 'PARCEL' && (
                <TextInput
                  style={styles.pinInput}
                  value={deliveryPinInput}
                  onChangeText={setDeliveryPinInput}
                  placeholder="Enter Recipient's 4-Digit Delivery PIN"
                  placeholderTextColor="#94A3B8"
                  keyboardType="number-pad"
                  maxLength={4}
                />
              )}
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: '#10B981' }]}
                onPress={() => handleProgressTrip('COMPLETED')}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={[styles.actionBtnText, { color: '#FFF' }]}>
                    {activeTrip.payment_method === 'CASH'
                      ? `3. Complete & Confirm ${formatGHS(activeTrip.total_fare_ghs)} Cash Collected`
                      : '3. Complete Trip'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {/* In-Trip Chat */}
          <View style={styles.chatBox}>
            <Text style={styles.chatTitle}>Chat with Passenger</Text>
            {chatMessages.map((m) => (
              <View
                key={m.id}
                style={[styles.bubble, m.sender_id === user.id ? styles.bubbleMe : styles.bubbleOther]}
              >
                <Text style={{ fontSize: 10, color: '#94A3B8' }}>{m.sender_name}</Text>
                <Text style={{ fontSize: 13, color: '#FFFFFF' }}>{m.body}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.chatInput, { flex: 1 }]}
                value={chatInput}
                onChangeText={setChatInput}
                placeholder="Message passenger..."
                placeholderTextColor="#64748B"
              />
              <TouchableOpacity style={styles.sendBtn} onPress={handleSendChat}>
                <Text style={{ color: KAF_COLORS.obsidian, fontWeight: '800' }}>Send</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : (
        /* OPEN DISPATCH OFFERS */
        <View style={styles.offersSection}>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Incoming Ride & Parcel Requests ({openOffers.length})</Text>
            <TouchableOpacity onPress={refreshCockpit}>
              <Text style={{ color: KAF_COLORS.gold, fontWeight: '700', fontSize: 12 }}>Refresh</Text>
            </TouchableOpacity>
          </View>

          {openOffers.length === 0 ? (
            <View style={styles.emptyOffers}>
              <Text style={styles.emptyTitle}>
                {isOnline ? 'Waiting for nearby Accra requests...' : 'Go Online to receive Accra ride & parcel offers'}
              </Text>
            </View>
          ) : (
            openOffers.map((offer) => (
              <View key={offer.id} style={styles.offerCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.jobBadge}>
                    {offer.service_type === 'PARCEL' ? '📦 PARCEL' : '🏍️ RIDE'} • {offer.booking_code}
                  </Text>
                  <Text style={styles.jobFare}>{formatGHS(offer.rider_earnings_ghs)} net</Text>
                </View>
                <Text style={styles.jobLine}>🟢 {offer.pickup_address}</Text>
                <Text style={styles.jobLine}>🟠 {offer.dropoff_address}</Text>
                <Text style={styles.offerMeta}>
                  {offer.distance_km} km trip • ~{offer.duration_min} min • Total Fare: {formatGHS(offer.total_fare_ghs)}{' '}
                  ({PAYMENT_METHOD_META[offer.payment_method as keyof typeof PAYMENT_METHOD_META]?.shortLabel})
                </Text>
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => handleAcceptOffer(offer.id)}
                  disabled={loading}
                >
                  <Text style={styles.actionBtnText}>Accept Job</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 14, gap: 12, paddingBottom: 40 },
  banner: { padding: 12, borderRadius: 12 },
  bannerText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  verifyAlert: {
    backgroundColor: '#451A03',
    borderWidth: 1,
    borderColor: KAF_COLORS.gold,
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  verifyAlertTitle: { color: KAF_COLORS.gold, fontWeight: '900', fontSize: 14 },
  verifyAlertSub: { color: '#FDE68A', fontSize: 12 },
  verifyBtn: { backgroundColor: KAF_COLORS.gold, borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 4 },
  verifyBtnText: { color: KAF_COLORS.obsidian, fontWeight: '800', fontSize: 13 },
  statusBar: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  statusTitle: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  statusSub: { color: '#94A3B8', fontSize: 12, marginTop: 2 },
  sosPill: { backgroundColor: KAF_COLORS.danger, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 },
  sosPillText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12 },
  onlineBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  onlineBtnOn: { backgroundColor: '#334155' },
  onlineBtnOff: { backgroundColor: KAF_COLORS.emerald },
  onlineBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  gpsBtn: {
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  gpsBtnText: { color: '#38BDF8', fontWeight: '700', fontSize: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  jobCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: KAF_COLORS.gold,
  },
  jobBadge: { color: KAF_COLORS.gold, fontWeight: '900', fontSize: 12 },
  jobFare: { color: '#10B981', fontWeight: '900', fontSize: 16 },
  jobHeadline: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  jobLine: { color: '#E2E8F0', fontSize: 13 },
  parcelBox: { backgroundColor: '#0F172A', padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#D97706', gap: 4 },
  parcelTitle: { color: KAF_COLORS.gold, fontWeight: '800', fontSize: 12 },
  parcelText: { color: '#E2E8F0', fontSize: 12 },
  pinInput: {
    backgroundColor: '#0F172A',
    borderWidth: 1.5,
    borderColor: KAF_COLORS.gold,
    borderRadius: 10,
    padding: 12,
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 4,
  },
  actionBtn: {
    backgroundColor: KAF_COLORS.gold,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  actionBtnText: { color: KAF_COLORS.obsidian, fontWeight: '900', fontSize: 14 },
  chatBox: { backgroundColor: '#0F172A', borderRadius: 12, padding: 12, gap: 8, marginTop: 6 },
  chatTitle: { color: '#CBD5E1', fontWeight: '700', fontSize: 12 },
  bubble: { padding: 8, borderRadius: 10, maxWidth: '85%' },
  bubbleMe: { backgroundColor: '#334155', alignSelf: 'flex-end' },
  bubbleOther: { backgroundColor: '#1E293B', alignSelf: 'flex-start' },
  chatInput: {
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#FFFFFF',
    fontSize: 13,
  },
  sendBtn: { backgroundColor: KAF_COLORS.gold, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' },
  offersSection: { gap: 10 },
  sectionTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  emptyOffers: { backgroundColor: '#1E293B', borderRadius: 14, padding: 24, alignItems: 'center' },
  emptyTitle: { color: '#94A3B8', fontSize: 13, textAlign: 'center' },
  offerCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  offerMeta: { color: '#94A3B8', fontSize: 12 },
});
