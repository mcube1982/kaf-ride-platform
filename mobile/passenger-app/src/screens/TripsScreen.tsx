import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formatGHS, KAF_COLORS, PAYMENT_METHOD_META, Trip } from '@kaf/shared';
import { apiRequest } from '../services/api';

export const TripsScreen: React.FC = () => {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [filter, setFilter] = useState<'ALL' | 'RIDE' | 'PARCEL'>('ALL');
  const [refreshing, setRefreshing] = useState(false);

  const loadTrips = async () => {
    setRefreshing(true);
    try {
      const qs = filter === 'ALL' ? '' : `?serviceType=${filter}`;
      const res = await apiRequest<{ trips: Trip[] }>(`/api/v1/trips${qs}`);
      setTrips(res.trips || []);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadTrips();
  }, [filter]);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={loadTrips} />}
    >
      <View style={styles.filterRow}>
        {(['ALL', 'RIDE', 'PARCEL'] as const).map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterPill, filter === f && styles.filterPillActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.filterText, filter === f && { color: KAF_COLORS.gold }]}>
              {f === 'ALL' ? 'All Trips' : f === 'RIDE' ? '🏍️ Rides' : '📦 Parcels'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {trips.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>No trips yet</Text>
          <Text style={styles.emptySub}>Book a KAF motorbike ride or send a parcel across Accra.</Text>
        </View>
      ) : (
        trips.map((t) => (
          <View key={t.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.code}>
                {t.service_type === 'PARCEL' ? '📦' : '🏍️'} {t.booking_code}
              </Text>
              <View
                style={[
                  styles.statusBadge,
                  t.status === 'COMPLETED'
                    ? { backgroundColor: '#DCFCE7' }
                    : t.status === 'CANCELLED'
                    ? { backgroundColor: '#FEE2E2' }
                    : { backgroundColor: '#FEF3C7' },
                ]}
              >
                <Text style={styles.statusText}>{t.status}</Text>
              </View>
            </View>

            <Text style={styles.route}>🟢 {t.pickup_address}</Text>
            <Text style={styles.route}>🟠 {t.dropoff_address}</Text>

            {t.service_type === 'PARCEL' && (
              <Text style={styles.parcelNote}>
                Recipient: {t.parcel_recipient_name} ({t.parcel_recipient_phone}) • PIN: {t.parcel_delivery_pin}
              </Text>
            )}

            <View style={[styles.rowBetween, styles.footer]}>
              <View>
                <Text style={styles.meta}>
                  {t.rider_name ? `Rider: ${t.rider_name} (${t.bike_plate || 'Bike'})` : 'Unassigned'}
                </Text>
                <Text style={styles.meta}>
                  {PAYMENT_METHOD_META[t.payment_method]?.shortLabel} • {t.payment_status} • {t.distance_km} km
                </Text>
              </View>
              <Text style={styles.fare}>{formatGHS(t.total_fare_ghs)}</Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 14, gap: 12, paddingBottom: 40 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  filterPillActive: { backgroundColor: KAF_COLORS.obsidian, borderColor: KAF_COLORS.obsidian },
  filterText: { fontWeight: '700', fontSize: 13, color: KAF_COLORS.muted },
  emptyBox: { padding: 36, alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: KAF_COLORS.obsidian },
  emptySub: { fontSize: 13, color: KAF_COLORS.muted, marginTop: 4 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { fontWeight: '800', fontSize: 14, color: KAF_COLORS.obsidian },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusText: { fontSize: 11, fontWeight: '800', color: KAF_COLORS.obsidian },
  route: { fontSize: 13, color: '#334155', fontWeight: '600' },
  parcelNote: { fontSize: 12, color: '#92400E', backgroundColor: '#FFFBEB', padding: 8, borderRadius: 8 },
  footer: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 8, marginTop: 4 },
  meta: { fontSize: 11, color: KAF_COLORS.muted },
  fare: { fontSize: 17, fontWeight: '900', color: KAF_COLORS.obsidian },
});
