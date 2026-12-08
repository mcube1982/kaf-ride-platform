import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ACCRA_LANDMARKS,
  FareEstimate,
  formatGHS,
  isMoMoPayment,
  KAF_COLORS,
  Landmark,
  PARCEL_SIZE_META,
  ParcelSize,
  PAYMENT_METHOD_META,
  PaymentMethod,
  RATING_TAGS_FOR_RIDER,
  ServiceType,
  Trip,
  UserSummary,
} from '@kaf/shared';
import { Socket } from 'socket.io-client';
import { AccraMap } from '../components/AccraMap';
import { apiRequest, getApiUrl } from '../services/api';
import { getCurrentDeviceLocation } from '../services/location';

interface BookRideScreenProps {
  user: UserSummary;
  socket: Socket | null;
}

export const BookRideScreen: React.FC<BookRideScreenProps> = ({ user, socket }) => {
  const [serviceType, setServiceType] = useState<ServiceType>('RIDE');
  const [pickup, setPickup] = useState<Landmark>(ACCRA_LANDMARKS[0]); // Circle
  const [dropoff, setDropoff] = useState<Landmark>(ACCRA_LANDMARKS[1]); // Osu Oxford St
  const [pickerTarget, setPickerTarget] = useState<'pickup' | 'dropoff' | null>(null);
  const [landmarkSearch, setLandmarkSearch] = useState('');
  const [searchResults, setSearchResults] = useState<Array<Landmark & { source?: string }>>(ACCRA_LANDMARKS);
  const [locatingGps, setLocatingGps] = useState(false);

  // Parcel fields
  const [parcelSize, setParcelSize] = useState<ParcelSize>('SMALL');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [parcelDesc, setParcelDesc] = useState('');
  const [parcelFragile, setParcelFragile] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('MOMO_MTN');
  const [notes, setNotes] = useState('');
  const [estimate, setEstimate] = useState<FareEstimate | null>(null);
  const [nearbyRiders, setNearbyRiders] = useState<any[]>([]);

  // Active Trip State
  const [activeTrip, setActiveTrip] = useState<Trip | null>(null);
  const [riderLivePos, setRiderLivePos] = useState<{ lat: number; lng: number } | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');

  // Payment MoMo Modal
  const [momoModal, setMomoModal] = useState<{
    payment: any;
    promptMessage: string;
  } | null>(null);
  const [momoPhoneInput, setMomoPhoneInput] = useState(user.phone);

  // Rating Modal
  const [ratingTrip, setRatingTrip] = useState<Trip | null>(null);
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingTags, setRatingTags] = useState<string[]>(['Safe Riding', 'Helmet Provided']);
  const [ratingComment, setRatingComment] = useState('');

  // Status feedback
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'info' | 'error' | 'sos'; text: string } | null>(null);

  const loadInitialData = async () => {
    try {
      const [nearbyRes, tripsRes] = await Promise.all([
        apiRequest<{ riders: any[] }>(`/api/v1/riders/nearby?lat=${pickup.lat}&lng=${pickup.lng}`),
        apiRequest<{ trips: Trip[] }>('/api/v1/trips'),
      ]);
      setNearbyRiders(nearbyRes.riders || []);
      const ongoing = (tripsRes.trips || []).find((t) =>
        ['REQUESTED', 'ACCEPTED', 'ARRIVED', 'IN_PROGRESS'].includes(t.status)
      );
      if (ongoing) {
        setActiveTrip(ongoing);
        if (ongoing.rider_lat && ongoing.rider_lng) {
          setRiderLivePos({ lat: ongoing.rider_lat, lng: ongoing.rider_lng });
        }
        const detail = await apiRequest<{ messages: any[] }>(`/api/v1/trips/${ongoing.id}`);
        setChatMessages(detail.messages || []);
      }
    } catch {
      // ignore initial offline error
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  // Search Accra landmarks, GhanaPostGPS codes (e.g. GA-183-8164), and custom street addresses
  useEffect(() => {
    if (pickerTarget === null) return;
    let active = true;
    const timer = setTimeout(() => {
      apiRequest<{ places: Array<Landmark & { source?: string }> }>(
        `/api/v1/regions/search-places?q=${encodeURIComponent(landmarkSearch.trim())}`
      )
        .then((res) => {
          if (active) setSearchResults(res.places || ACCRA_LANDMARKS);
        })
        .catch(() => {
          if (active) {
            setSearchResults(
              ACCRA_LANDMARKS.filter(
                (l) =>
                  l.name.toLowerCase().includes(landmarkSearch.toLowerCase()) ||
                  l.area.toLowerCase().includes(landmarkSearch.toLowerCase())
              )
            );
          }
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [landmarkSearch, pickerTarget]);

  const handleUseCurrentGps = async () => {
    setLocatingGps(true);
    setBanner(null);
    try {
      const gps = await getCurrentDeviceLocation();
      setPickup({
        id: 'my-gps',
        name: `My Live GPS (${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)})`,
        area: 'Detected Live Location',
        lat: gps.lat,
        lng: gps.lng,
      });
      setBanner({ type: 'info', text: `Live GPS pickup set (${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)}).` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLocatingGps(false);
    }
  };

  // Recalculate upfront GHS fare estimate whenever route or parcel option changes
  useEffect(() => {
    let active = true;
    apiRequest<{ estimate: FareEstimate }>('/api/v1/trips/estimate', {
      method: 'POST',
      body: {
        regionId: 'accra-gh',
        serviceType,
        parcelSize: serviceType === 'PARCEL' ? parcelSize : undefined,
        pickupLat: pickup.lat,
        pickupLng: pickup.lng,
        dropoffLat: dropoff.lat,
        dropoffLng: dropoff.lng,
      },
    })
      .then((res) => {
        if (active) setEstimate(res.estimate);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pickup, dropoff, serviceType, parcelSize]);

  // Listen to real-time Socket.IO events (GPS, Trip status, Chat, Payment)
  useEffect(() => {
    if (!socket) return;

    const onTripUpdated = (trip: Trip) => {
      setActiveTrip((prev) => {
        if (trip.status === 'COMPLETED') {
          setRatingTrip(trip);
          setBanner({ type: 'info', text: `Trip ${trip.booking_code} completed!` });
          return trip;
        }
        if (trip.status === 'CANCELLED') {
          setBanner({ type: 'error', text: `Trip ${trip.booking_code} was cancelled.` });
          return null;
        }
        if (!prev || prev.id === trip.id) {
          if (trip.rider_lat && trip.rider_lng) {
            setRiderLivePos({ lat: trip.rider_lat, lng: trip.rider_lng });
          }
          return trip;
        }
        return prev;
      });
    };

    const onRiderLocation = (loc: { lat: number; lng: number }) => {
      setRiderLivePos({ lat: loc.lat, lng: loc.lng });
    };

    const onTripMessage = (msg: any) => {
      setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };

    const onPaymentUpdated = (pay: any) => {
      if (pay.status === 'PAID') {
        setActiveTrip((prev) => (prev ? { ...prev, payment_status: 'PAID' } : prev));
        setBanner({ type: 'info', text: `MoMo payment of ${formatGHS(pay.amount_ghs)} confirmed!` });
      }
    };

    socket.on('trip:updated', onTripUpdated);
    socket.on('rider:location', onRiderLocation);
    socket.on('trip:message', onTripMessage);
    socket.on('payment:updated', onPaymentUpdated);

    return () => {
      socket.off('trip:updated', onTripUpdated);
      socket.off('rider:location', onRiderLocation);
      socket.off('trip:message', onTripMessage);
      socket.off('payment:updated', onPaymentUpdated);
    };
  }, [socket]);

  const handleBookTrip = async () => {
    setBanner(null);
    if (pickup.id === dropoff.id) {
      setBanner({ type: 'error', text: 'Pickup and drop-off locations cannot be identical.' });
      return;
    }
    if (serviceType === 'PARCEL' && (!recipientName.trim() || !recipientPhone.trim() || !parcelDesc.trim())) {
      setBanner({ type: 'error', text: 'Please fill recipient name, recipient phone, and parcel description.' });
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ trip: Trip; dispatchedToCount: number }>('/api/v1/trips', {
        method: 'POST',
        body: {
          regionId: 'accra-gh',
          serviceType,
          parcelSize: serviceType === 'PARCEL' ? parcelSize : undefined,
          pickupAddress: `${pickup.name} (${pickup.area})`,
          pickupLat: pickup.lat,
          pickupLng: pickup.lng,
          dropoffAddress: `${dropoff.name} (${dropoff.area})`,
          dropoffLat: dropoff.lat,
          dropoffLng: dropoff.lng,
          paymentMethod,
          notes: notes || undefined,
          parcelRecipientName: serviceType === 'PARCEL' ? recipientName : undefined,
          parcelRecipientPhone: serviceType === 'PARCEL' ? recipientPhone : undefined,
          parcelDescription: serviceType === 'PARCEL' ? parcelDesc : undefined,
          parcelIsFragile: serviceType === 'PARCEL' ? parcelFragile : false,
        },
      });
      setActiveTrip(res.trip);
      setChatMessages([]);
      socket?.emit('trip:join', res.trip.id);
      setBanner({
        type: 'info',
        text: `Booking ${res.trip.booking_code} dispatched to ${res.dispatchedToCount} nearby verified Accra rider(s)!`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleCancelTrip = async () => {
    if (!activeTrip) return;
    setLoading(true);
    try {
      await apiRequest(`/api/v1/trips/${activeTrip.id}/cancel`, {
        method: 'POST',
        body: { reason: 'Cancelled by passenger' },
      });
      setActiveTrip(null);
      setRiderLivePos(null);
      setBanner({ type: 'info', text: 'Booking cancelled.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleInitiateMoMo = async () => {
    if (!activeTrip) return;
    setLoading(true);
    try {
      const method = activeTrip.payment_method === 'CASH' ? 'MOMO_MTN' : activeTrip.payment_method;
      const res = await apiRequest<{ payment: any; promptMessage: string }>('/api/v1/payments/momo/initiate', {
        method: 'POST',
        body: {
          tripId: activeTrip.id,
          method,
          momoPhone: momoPhoneInput || user.phone,
        },
      });
      setMomoModal(res);
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmMoMo = async (outcome: 'APPROVE' | 'FAIL') => {
    if (!momoModal) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ payment: any }>(`/api/v1/payments/${momoModal.payment.id}/confirm`, {
        method: 'POST',
        body: { outcome },
      });
      setMomoModal(null);
      if (res.payment.status === 'PAID') {
        setActiveTrip((prev) => (prev ? { ...prev, payment_status: 'PAID' } : prev));
        setBanner({ type: 'info', text: 'Mobile Money payment successful! Thank you for riding with KAF.' });
      } else {
        setBanner({ type: 'error', text: 'MoMo prompt failed/declined. You can retry or pay Cash.' });
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleTriggerSos = async () => {
    setLoading(true);
    try {
      const lat = riderLivePos?.lat ?? activeTrip?.pickup_lat ?? pickup.lat;
      const lng = riderLivePos?.lng ?? activeTrip?.pickup_lng ?? pickup.lng;
      await apiRequest('/api/v1/safety/sos', {
        method: 'POST',
        body: {
          tripId: activeTrip?.id,
          lat,
          lng,
          locationLabel: activeTrip ? `${activeTrip.pickup_address} -> ${activeTrip.dropoff_address}` : pickup.name,
          description: 'Passenger activated SOS Emergency Panic Button during trip!',
        },
      });
      setBanner({
        type: 'sos',
        text: 'SOS ALERT SENT! KAF 24/7 Accra Safety Desk & your emergency contact have your live GPS. Call Police: 191 | Ambulance: 193.',
      });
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
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const handleSubmitRating = async () => {
    if (!ratingTrip) return;
    setLoading(true);
    try {
      await apiRequest(`/api/v1/trips/${ratingTrip.id}/rate`, {
        method: 'POST',
        body: { score: ratingScore, tags: ratingTags, comment: ratingComment },
      });
      setRatingTrip(null);
      setActiveTrip(null);
      setRatingComment('');
      setBanner({ type: 'info', text: 'Thank you for rating your KAF rider!' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {banner && (
        <View
          style={[
            styles.banner,
            banner.type === 'error'
              ? styles.bannerError
              : banner.type === 'sos'
              ? styles.bannerSos
              : styles.bannerInfo,
          ]}
        >
          <Text style={styles.bannerText}>{banner.text}</Text>
        </View>
      )}

      {/* Live Accra Map */}
      <AccraMap
        pickup={
          activeTrip
            ? { lat: activeTrip.pickup_lat, lng: activeTrip.pickup_lng, label: activeTrip.pickup_address }
            : { lat: pickup.lat, lng: pickup.lng, label: pickup.name }
        }
        dropoff={
          activeTrip
            ? { lat: activeTrip.dropoff_lat, lng: activeTrip.dropoff_lng, label: activeTrip.dropoff_address }
            : { lat: dropoff.lat, lng: dropoff.lng, label: dropoff.name }
        }
        riderLocation={
          riderLivePos
            ? { ...riderLivePos, label: activeTrip?.rider_name || 'KAF Rider' }
            : null
        }
        nearbyRiders={activeTrip ? [] : nearbyRiders}
        height={230}
      />

      {/* ACTIVE TRIP VIEW */}
      {activeTrip ? (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.badgeGold}>
                {activeTrip.service_type === 'PARCEL' ? '📦 PARCEL DELIVERY' : '🏍️ MOTORBIKE RIDE'} •{' '}
                {activeTrip.booking_code}
              </Text>
              <Text style={styles.tripStatusHeadline}>
                {activeTrip.status === 'REQUESTED' && 'Searching for nearest verified KAF rider...'}
                {activeTrip.status === 'ACCEPTED' && 'Rider Accepted — Heading to Pickup!'}
                {activeTrip.status === 'ARRIVED' && 'Your KAF Rider Has Arrived!'}
                {activeTrip.status === 'IN_PROGRESS' && 'On the Way to Destination'}
                {activeTrip.status === 'COMPLETED' && 'Trip Completed'}
              </Text>
            </View>
            <TouchableOpacity style={styles.sosBtn} onPress={handleTriggerSos}>
              <Text style={styles.sosBtnText}>SOS</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.routeBox}>
            <Text style={styles.routeLine}>🟢 Pickup: {activeTrip.pickup_address}</Text>
            <Text style={styles.routeLine}>🟠 Drop-off: {activeTrip.dropoff_address}</Text>
            <Text style={styles.routeMeta}>
              {activeTrip.distance_km} km • ~{activeTrip.duration_min} min • Fare:{' '}
              <Text style={{ fontWeight: '800', color: KAF_COLORS.obsidian }}>
                {formatGHS(activeTrip.total_fare_ghs)}
              </Text>{' '}
              ({PAYMENT_METHOD_META[activeTrip.payment_method]?.shortLabel} — {activeTrip.payment_status})
            </Text>
          </View>

          {/* Parcel 4-digit PIN */}
          {activeTrip.service_type === 'PARCEL' && activeTrip.parcel_delivery_pin && (
            <View style={styles.pinBox}>
              <Text style={styles.pinLabel}>RECIPIENT DELIVERY CONFIRMATION PIN</Text>
              <Text style={styles.pinCode}>{activeTrip.parcel_delivery_pin}</Text>
              <Text style={styles.pinHint}>
                Share this 4-digit PIN with {activeTrip.parcel_recipient_name} ({activeTrip.parcel_recipient_phone}).
                The rider must enter it to complete delivery.
              </Text>
            </View>
          )}

          {/* Assigned Rider & Motorbike Details */}
          {activeTrip.rider_name && (
            <View style={styles.riderCard}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.riderName}>
                    {activeTrip.rider_name} ★ {Number(activeTrip.rider_rating || 5).toFixed(2)}
                  </Text>
                  <Text style={styles.riderSub}>
                    {activeTrip.bike_color} {activeTrip.bike_make} {activeTrip.bike_model}
                  </Text>
                  <Text style={styles.riderPhone}>Phone: {activeTrip.rider_phone}</Text>
                </View>
                <View style={styles.plateBadge}>
                  <Text style={styles.plateText}>{activeTrip.bike_plate || 'VERIFIED'}</Text>
                  <Text style={styles.helmetText}>🪖 Helmet Ready</Text>
                </View>
              </View>
            </View>
          )}

          {/* Share Live Tracking Token */}
          <Text style={styles.shareText}>
            🔗 Live Shareable Tracker (WhatsApp/SMS): {getApiUrl()}/track/{activeTrip.share_token}
          </Text>

          {/* Mobile Money Payment Button */}
          {activeTrip.payment_status !== 'PAID' && isMoMoPayment(activeTrip.payment_method) && (
            <View style={styles.momoBox}>
              <Text style={styles.label}>Mobile Money Number ({PAYMENT_METHOD_META[activeTrip.payment_method].shortLabel})</Text>
              <TextInput
                style={styles.input}
                value={momoPhoneInput}
                onChangeText={setMomoPhoneInput}
                placeholder="024 111 1111"
              />
              <TouchableOpacity style={styles.momoBtn} onPress={handleInitiateMoMo} disabled={loading}>
                <Text style={styles.momoBtnText}>
                  Pay {formatGHS(activeTrip.total_fare_ghs)} via {PAYMENT_METHOD_META[activeTrip.payment_method].shortLabel}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* In-Trip Chat */}
          {activeTrip.rider_id && activeTrip.status !== 'COMPLETED' && (
            <View style={styles.chatBox}>
              <Text style={styles.chatTitle}>In-Trip Chat with Rider</Text>
              {chatMessages.map((m) => (
                <View
                  key={m.id}
                  style={[styles.chatBubble, m.sender_id === user.id ? styles.chatMine : styles.chatOther]}
                >
                  <Text style={styles.chatSender}>{m.sender_name}</Text>
                  <Text style={styles.chatBody}>{m.body}</Text>
                </View>
              ))}
              <View style={styles.chatInputRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginRight: 8 }]}
                  value={chatInput}
                  onChangeText={setChatInput}
                  placeholder="Message rider (e.g. I'm at the main gate)"
                />
                <TouchableOpacity style={styles.sendBtn} onPress={handleSendChat}>
                  <Text style={styles.sendBtnText}>Send</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Actions */}
          <View style={styles.actionRow}>
            {activeTrip.status !== 'COMPLETED' && (
              <TouchableOpacity style={styles.cancelBtn} onPress={handleCancelTrip} disabled={loading}>
                <Text style={styles.cancelBtnText}>Cancel Trip</Text>
              </TouchableOpacity>
            )}
            {activeTrip.status === 'COMPLETED' && (
              <TouchableOpacity
                style={[styles.primaryBtn, { flex: 1 }]}
                onPress={() => {
                  setRatingTrip(activeTrip);
                }}
              >
                <Text style={styles.primaryBtnText}>Rate Rider & Book Another</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : (
        /* NEW BOOKING VIEW */
        <View style={styles.card}>
          {/* Service Switcher: Passenger Ride vs Parcel Delivery */}
          <View style={styles.modeRow}>
            <TouchableOpacity
              style={[styles.modePill, serviceType === 'RIDE' && styles.modePillActive]}
              onPress={() => setServiceType('RIDE')}
            >
              <Text style={[styles.modePillText, serviceType === 'RIDE' && styles.modePillTextActive]}>
                🏍️ Book a Ride
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modePill, serviceType === 'PARCEL' && styles.modePillActive]}
              onPress={() => setServiceType('PARCEL')}
            >
              <Text style={[styles.modePillText, serviceType === 'PARCEL' && styles.modePillTextActive]}>
                📦 Send a Parcel
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.nearbyText}>
            🟢 {nearbyRiders.length} verified KAF motorbike rider(s) online nearby in Accra
          </Text>

          {/* Pickup & Dropoff Pickers */}
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Pickup Location (Accra / GhanaPostGPS)</Text>
            <TouchableOpacity onPress={handleUseCurrentGps} disabled={locatingGps}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#2563EB' }}>
                {locatingGps ? 'Locating...' : '📍 Use My GPS'}
              </Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={styles.locationBtn} onPress={() => setPickerTarget('pickup')}>
            <Text style={styles.locationBtnTitle}>🟢 {pickup.name}</Text>
            <Text style={styles.locationBtnSub}>{pickup.area} • Tap for landmarks or GA-XXX-XXXX</Text>
          </TouchableOpacity>

          <Text style={styles.label}>Drop-off Destination</Text>
          <TouchableOpacity style={styles.locationBtn} onPress={() => setPickerTarget('dropoff')}>
            <Text style={styles.locationBtnTitle}>🟠 {dropoff.name}</Text>
            <Text style={styles.locationBtnSub}>{dropoff.area} • Tap for landmarks or GA-XXX-XXXX</Text>
          </TouchableOpacity>

          {/* Parcel Extra Details */}
          {serviceType === 'PARCEL' && (
            <View style={styles.parcelForm}>
              <Text style={styles.sectionSub}>Parcel Delivery Details</Text>
              <View style={styles.parcelSizesRow}>
                {(['SMALL', 'MEDIUM', 'LARGE'] as ParcelSize[]).map((sz) => (
                  <TouchableOpacity
                    key={sz}
                    style={[styles.sizeChip, parcelSize === sz && styles.sizeChipActive]}
                    onPress={() => setParcelSize(sz)}
                  >
                    <Text style={[styles.sizeChipText, parcelSize === sz && { color: '#FFF' }]}>
                      {PARCEL_SIZE_META[sz].label} (≤{PARCEL_SIZE_META[sz].maxWeightKg}kg)
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.sizeHint}>{PARCEL_SIZE_META[parcelSize].examples}</Text>

              <Text style={styles.label}>Recipient Full Name</Text>
              <TextInput
                style={styles.input}
                value={recipientName}
                onChangeText={setRecipientName}
                placeholder="e.g. Kojo Mensah"
              />
              <Text style={styles.label}>Recipient Phone (+233)</Text>
              <TextInput
                style={styles.input}
                value={recipientPhone}
                onChangeText={setRecipientPhone}
                placeholder="024 999 8877"
                keyboardType="phone-pad"
              />
              <Text style={styles.label}>What are you sending?</Text>
              <TextInput
                style={styles.input}
                value={parcelDesc}
                onChangeText={setParcelDesc}
                placeholder="e.g. Sealed office documents / Lunch box"
              />
              <View style={[styles.rowBetween, { marginTop: 10 }]}>
                <Text style={styles.label}>Fragile item (extra care)</Text>
                <Switch value={parcelFragile} onValueChange={setParcelFragile} />
              </View>
            </View>
          )}

          {/* Payment Method Selector */}
          <Text style={styles.label}>Payment Method (Ghana Cedis — GH₵)</Text>
          <View style={styles.paymentGrid}>
            {(['MOMO_MTN', 'MOMO_TELECEL', 'MOMO_AT', 'CASH'] as PaymentMethod[]).map((pm) => {
              const meta = PAYMENT_METHOD_META[pm];
              const selected = paymentMethod === pm;
              return (
                <TouchableOpacity
                  key={pm}
                  style={[styles.payChip, selected && { borderColor: meta.color, backgroundColor: '#FFFBEB' }]}
                  onPress={() => setPaymentMethod(pm)}
                >
                  <View style={[styles.payDot, { backgroundColor: meta.color }]} />
                  <Text style={styles.payChipText}>{meta.shortLabel}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Pickup Note (Optional Landmark Hint)</Text>
          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. Beside the pharmacy near the traffic light"
          />

          {/* Upfront GHS Fare Breakdown */}
          {estimate && (
            <View style={styles.fareCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.fareLabel}>Estimated Distance & Time</Text>
                <Text style={styles.fareValue}>
                  {estimate.distanceKm} km • ~{estimate.durationMin} mins
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.fareSmall}>
                  Base ({formatGHS(estimate.baseFare)}) + Dist ({formatGHS(estimate.distanceFare)}) + Time (
                  {formatGHS(estimate.timeFare)})
                  {estimate.parcelSurcharge > 0 ? ` + Parcel (${formatGHS(estimate.parcelSurcharge)})` : ''}
                </Text>
              </View>
              <View style={[styles.rowBetween, styles.fareTotalRow]}>
                <Text style={styles.fareTotalLabel}>Total Upfront Fare</Text>
                <Text style={styles.fareTotalValue}>{formatGHS(estimate.totalFare)}</Text>
              </View>
            </View>
          )}

          <TouchableOpacity style={styles.primaryBtn} onPress={handleBookTrip} disabled={loading}>
            {loading ? (
              <ActivityIndicator color={KAF_COLORS.obsidian} />
            ) : (
              <Text style={styles.primaryBtnText}>
                {serviceType === 'PARCEL' ? 'Request KAF Parcel Rider' : 'Request KAF Motorbike'} •{' '}
                {estimate ? formatGHS(estimate.totalFare) : ''}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* LANDMARK PICKER MODAL */}
      <Modal visible={pickerTarget !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              Select {pickerTarget === 'pickup' ? 'Pickup' : 'Drop-off'} (Accra / GhanaPostGPS)
            </Text>
            <TextInput
              style={styles.input}
              value={landmarkSearch}
              onChangeText={setLandmarkSearch}
              placeholder="Search Circle, Osu, or type GA-183-8164..."
            />
            <ScrollView style={{ maxHeight: 340, marginTop: 10 }}>
              {searchResults.map((l) => (
                <TouchableOpacity
                  key={l.id}
                  style={styles.landmarkItem}
                  onPress={() => {
                    if (pickerTarget === 'pickup') setPickup(l);
                    else setDropoff(l);
                    setPickerTarget(null);
                    setLandmarkSearch('');
                  }}
                >
                  <Text style={styles.landmarkName}>
                    {l.source === 'GHANAPOST_GPS' ? '🇬🇭 ' : l.source === 'CUSTOM' ? '📍 ' : ''}
                    {l.name}
                  </Text>
                  <Text style={styles.landmarkArea}>{l.area}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setPickerTarget(null)}>
              <Text style={styles.cancelBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* MOMO INTERACTIVE PROMPT MODAL */}
      <Modal visible={momoModal !== null} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>📱 Mobile Money Authorization</Text>
            <Text style={styles.helperText}>{momoModal?.promptMessage}</Text>
            <Text style={styles.refText}>Ref: {momoModal?.payment?.reference}</Text>
            <View style={{ gap: 10, marginTop: 14 }}>
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: KAF_COLORS.emerald }]}
                onPress={() => handleConfirmMoMo('APPROVE')}
              >
                <Text style={[styles.primaryBtnText, { color: '#FFF' }]}>
                  ✅ Approve MoMo Prompt (Enter PIN)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => handleConfirmMoMo('FAIL')}>
                <Text style={styles.cancelBtnText}>Simulate Declined / Timeout</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* RATE RIDER MODAL */}
      <Modal visible={ratingTrip !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Rate Your KAF Rider</Text>
            <Text style={styles.helperText}>
              How was your trip with {ratingTrip?.rider_name || 'your rider'} ({ratingTrip?.booking_code})?
            </Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity key={s} onPress={() => setRatingScore(s)}>
                  <Text style={[styles.star, s <= ratingScore && styles.starActive]}>★</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.tagsWrap}>
              {RATING_TAGS_FOR_RIDER.map((tag) => {
                const selected = ratingTags.includes(tag);
                return (
                  <TouchableOpacity
                    key={tag}
                    style={[styles.tagChip, selected && styles.tagChipActive]}
                    onPress={() =>
                      setRatingTags((prev) =>
                        prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                      )
                    }
                  >
                    <Text style={[styles.tagChipText, selected && { color: '#FFF' }]}>{tag}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={styles.input}
              value={ratingComment}
              onChangeText={setRatingComment}
              placeholder="Optional comment about ride safety or delivery..."
            />
            <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmitRating}>
              <Text style={styles.primaryBtnText}>Submit Rating</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ marginTop: 10, alignItems: 'center' }}
              onPress={() => {
                setRatingTrip(null);
                setActiveTrip(null);
              }}
            >
              <Text style={{ color: KAF_COLORS.muted, fontSize: 13 }}>Skip for now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 14, paddingBottom: 40, gap: 12 },
  banner: { padding: 12, borderRadius: 12 },
  bannerInfo: { backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#86EFAC' },
  bannerError: { backgroundColor: '#FEE2E2', borderWidth: 1, borderColor: '#FCA5A5' },
  bannerSos: { backgroundColor: '#EF4444' },
  bannerText: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modeRow: { flexDirection: 'row', gap: 8 },
  modePill: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  modePillActive: { backgroundColor: KAF_COLORS.obsidian },
  modePillText: { fontWeight: '700', color: KAF_COLORS.muted, fontSize: 14 },
  modePillTextActive: { color: KAF_COLORS.gold },
  nearbyText: { fontSize: 12, color: '#047857', fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '700', color: KAF_COLORS.obsidian, marginTop: 4 },
  locationBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 12,
  },
  locationBtnTitle: { fontSize: 14, fontWeight: '700', color: KAF_COLORS.obsidian },
  locationBtnSub: { fontSize: 12, color: KAF_COLORS.muted, marginTop: 2 },
  parcelForm: {
    backgroundColor: '#FFFBEB',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 6,
  },
  sectionSub: { fontSize: 14, fontWeight: '800', color: '#92400E' },
  parcelSizesRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  sizeChip: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FCD34D',
    alignItems: 'center',
  },
  sizeChipActive: { backgroundColor: '#D97706', borderColor: '#D97706' },
  sizeChipText: { fontSize: 11, fontWeight: '700', color: '#92400E' },
  sizeHint: { fontSize: 11, color: '#78350F' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
    color: KAF_COLORS.obsidian,
  },
  paymentGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  payChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  payDot: { width: 10, height: 10, borderRadius: 5 },
  payChipText: { fontSize: 12, fontWeight: '700', color: KAF_COLORS.obsidian },
  fareCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    gap: 6,
    marginTop: 4,
  },
  fareLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  fareValue: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  fareSmall: { color: '#CBD5E1', fontSize: 11 },
  fareTotalRow: { borderTopWidth: 1, borderTopColor: '#334155', paddingTop: 8, marginTop: 4 },
  fareTotalLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  fareTotalValue: { color: KAF_COLORS.gold, fontSize: 20, fontWeight: '900' },
  primaryBtn: {
    backgroundColor: KAF_COLORS.gold,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: KAF_COLORS.obsidian, fontWeight: '800', fontSize: 15 },
  badgeGold: { fontSize: 11, fontWeight: '800', color: '#B45309', letterSpacing: 0.5 },
  tripStatusHeadline: { fontSize: 17, fontWeight: '800', color: KAF_COLORS.obsidian, marginTop: 2 },
  sosBtn: {
    backgroundColor: KAF_COLORS.danger,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  sosBtnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  routeBox: { backgroundColor: '#F8FAFC', padding: 12, borderRadius: 12, gap: 4 },
  routeLine: { fontSize: 13, fontWeight: '600', color: KAF_COLORS.obsidian },
  routeMeta: { fontSize: 12, color: KAF_COLORS.muted, marginTop: 4 },
  pinBox: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1.5,
    borderColor: KAF_COLORS.gold,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  pinLabel: { fontSize: 11, fontWeight: '800', color: '#92400E' },
  pinCode: { fontSize: 30, fontWeight: '900', color: KAF_COLORS.obsidian, letterSpacing: 6, marginVertical: 4 },
  pinHint: { fontSize: 11, color: '#78350F', textAlign: 'center' },
  riderCard: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
  },
  riderName: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  riderSub: { color: '#CBD5E1', fontSize: 12, marginTop: 2 },
  riderPhone: { color: KAF_COLORS.gold, fontSize: 12, fontWeight: '600', marginTop: 4 },
  plateBadge: {
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: KAF_COLORS.gold,
  },
  plateText: { color: KAF_COLORS.gold, fontWeight: '900', fontSize: 13 },
  helmetText: { color: '#10B981', fontSize: 10, fontWeight: '700', marginTop: 2 },
  shareText: { fontSize: 11, color: '#2563EB' },
  momoBox: { backgroundColor: '#FEFCE8', padding: 12, borderRadius: 12, gap: 8, borderWidth: 1, borderColor: '#FDE047' },
  momoBtn: { backgroundColor: '#EAB308', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  momoBtnText: { color: '#0F172A', fontWeight: '800', fontSize: 14 },
  chatBox: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, gap: 8 },
  chatTitle: { fontSize: 13, fontWeight: '800', color: KAF_COLORS.obsidian },
  chatBubble: { padding: 9, borderRadius: 10, maxWidth: '85%' },
  chatMine: { backgroundColor: '#FEF3C7', alignSelf: 'flex-end' },
  chatOther: { backgroundColor: '#E2E8F0', alignSelf: 'flex-start' },
  chatSender: { fontSize: 10, fontWeight: '700', color: KAF_COLORS.muted },
  chatBody: { fontSize: 13, color: KAF_COLORS.obsidian },
  chatInputRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  sendBtn: { backgroundColor: KAF_COLORS.obsidian, paddingHorizontal: 16, paddingVertical: 11, borderRadius: 10 },
  sendBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#FEE2E2',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelBtnText: { color: '#B91C1C', fontWeight: '800', fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'center',
    padding: 20,
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
    gap: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: KAF_COLORS.obsidian },
  helperText: { fontSize: 13, color: KAF_COLORS.muted },
  refText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  landmarkItem: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  landmarkName: { fontSize: 14, fontWeight: '700', color: KAF_COLORS.obsidian },
  landmarkArea: { fontSize: 12, color: KAF_COLORS.muted },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 6 },
  star: { fontSize: 34, color: '#CBD5E1' },
  starActive: { color: KAF_COLORS.gold },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tagChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  tagChipActive: { backgroundColor: KAF_COLORS.obsidian, borderColor: KAF_COLORS.obsidian },
  tagChipText: { fontSize: 12, fontWeight: '600', color: KAF_COLORS.obsidian },
});
