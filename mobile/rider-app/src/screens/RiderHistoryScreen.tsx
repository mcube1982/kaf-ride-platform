import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formatGHS, KAF_COLORS, Trip, UserSummary } from '@kaf/shared';
import { apiRequest, getApiUrl } from '../services/api';

interface RiderHistoryScreenProps {
  user: UserSummary;
  onLogout: () => void;
}

export const RiderHistoryScreen: React.FC<RiderHistoryScreenProps> = ({ user, onLogout }) => {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<{ trips: Trip[] }>('/api/v1/trips'),
      apiRequest<{ notifications: any[] }>('/api/v1/notifications'),
    ])
      .then(([tRes, nRes]) => {
        setTrips(tRes.trips || []);
        setNotifications(nRes.notifications || []);
      })
      .catch(() => {});
  }, []);

  const handleDeleteAccount = async () => {
    setErrorMsg(null);
    try {
      await apiRequest('/api/v1/auth/me', { method: 'DELETE' });
      onLogout();
    } catch (err: any) {
      setErrorMsg(err.message);
      setConfirmDelete(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.profileCard}>
        <Text style={styles.name}>{user.full_name}</Text>
        <Text style={styles.sub}>
          {user.phone} • ★ {Number(user.rating_avg || 5).toFixed(2)} ({user.rating_count} ratings)
        </Text>
      </View>

      {errorMsg && (
        <View style={{ backgroundColor: '#7F1D1D', padding: 12, borderRadius: 12 }}>
          <Text style={{ color: '#FECACA', fontWeight: '700', fontSize: 12 }}>{errorMsg}</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.title}>Completed & Recent Trips ({trips.length})</Text>
        {trips.map((t) => (
          <View key={t.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
                {t.service_type === 'PARCEL' ? '📦' : '🏍️'} {t.booking_code} • {t.status}
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: 11 }}>
                {t.pickup_address} → {t.dropoff_address}
              </Text>
            </View>
            <Text style={{ color: KAF_COLORS.emerald, fontWeight: '900' }}>
              {formatGHS(t.rider_earnings_ghs)}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Notifications ({notifications.length})</Text>
        {notifications.slice(0, 10).map((n) => (
          <View key={n.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: KAF_COLORS.gold, fontWeight: '700', fontSize: 12 }}>{n.title}</Text>
              <Text style={{ color: '#CBD5E1', fontSize: 11 }}>{n.body}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Partner Legal & Privacy</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            style={styles.legalBtn}
            onPress={() => Linking.openURL(`${getApiUrl()}/legal/privacy`)}
          >
            <Text style={styles.legalText}>Privacy Policy</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.legalBtn}
            onPress={() => Linking.openURL(`${getApiUrl()}/legal/terms`)}
          >
            <Text style={styles.legalText}>Partner Terms</Text>
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
        <Text style={styles.logoutText}>Sign Out of KAF Rider</Text>
      </TouchableOpacity>

      <View style={styles.dangerCard}>
        <Text style={{ color: '#FCA5A5', fontWeight: '800', fontSize: 13 }}>Delete Rider Account</Text>
        <Text style={{ color: '#FECACA', fontSize: 11 }}>
          Permanently deactivate and anonymize your Ghana Card, DVLA info, and rider profile.
        </Text>
        {!confirmDelete ? (
          <TouchableOpacity style={styles.deleteBtn} onPress={() => setConfirmDelete(true)}>
            <Text style={{ color: '#FCA5A5', fontWeight: '800', fontSize: 12 }}>Request Account Deletion</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={[styles.deleteBtn, { flex: 1, backgroundColor: '#DC2626', borderColor: '#DC2626' }]}
              onPress={handleDeleteAccount}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }}>Confirm Permanent Delete</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.deleteBtn} onPress={() => setConfirmDelete(false)}>
              <Text style={{ color: '#CBD5E1', fontWeight: '700', fontSize: 12 }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 14, gap: 12, paddingBottom: 40 },
  profileCard: { backgroundColor: '#1E293B', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#334155' },
  name: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  sub: { color: KAF_COLORS.gold, fontSize: 12, marginTop: 4 },
  card: { backgroundColor: '#1E293B', borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: '#334155' },
  title: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingTop: 10,
  },
  legalBtn: { flex: 1, backgroundColor: '#0F172A', borderRadius: 10, paddingVertical: 10, alignItems: 'center', borderWidth: 1, borderColor: '#334155' },
  legalText: { color: '#E2E8F0', fontWeight: '700', fontSize: 12 },
  logoutBtn: { backgroundColor: '#334155', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  logoutText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  dangerCard: { backgroundColor: '#450A0A', borderRadius: 16, padding: 14, gap: 8, borderWidth: 1, borderColor: '#991B1B' },
  deleteBtn: { borderWidth: 1, borderColor: '#F87171', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' },
});
