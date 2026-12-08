import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { KAF_COLORS, UserSummary } from '@kaf/shared';
import { apiRequest, getApiUrl } from '../services/api';

interface ProfileScreenProps {
  user: UserSummary;
  onLogout: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ user, onLogout }) => {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadNotifications = async () => {
    try {
      const res = await apiRequest<{ notifications: any[] }>('/api/v1/notifications');
      setNotifications(res.notifications || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const markAllRead = async () => {
    await apiRequest('/api/v1/notifications/read-all', { method: 'POST' });
    loadNotifications();
  };

  const handleDeleteAccount = async () => {
    setStatusMsg(null);
    try {
      await apiRequest('/api/v1/auth/me', { method: 'DELETE' });
      onLogout();
    } catch (err: any) {
      setStatusMsg(err.message);
      setConfirmDelete(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.hero}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user.full_name.slice(0, 2).toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{user.full_name}</Text>
        <Text style={styles.sub}>
          {user.phone} • {user.email || 'Accra Passenger'}
        </Text>
        <View style={styles.badgesRow}>
          <Text style={styles.badge}>★ {Number(user.rating_avg || 5).toFixed(2)} Rating</Text>
          <Text style={styles.badge}>{user.phone_verified ? '✅ Phone Verified' : 'OTP Pending'}</Text>
        </View>
      </View>

      {statusMsg && (
        <View style={styles.errorBox}>
          <Text style={{ color: '#991B1B', fontWeight: '700', fontSize: 13 }}>{statusMsg}</Text>
        </View>
      )}

      <View style={styles.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.cardTitle}>Notifications ({notifications.length})</Text>
          <TouchableOpacity onPress={markAllRead}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#D97706' }}>Mark all read</Text>
          </TouchableOpacity>
        </View>
        {notifications.map((n) => (
          <View key={n.id} style={[styles.notifItem, !n.is_read && styles.notifUnread]}>
            <Text style={styles.notifTitle}>{n.title}</Text>
            <Text style={styles.notifBody}>{n.body}</Text>
          </View>
        ))}
      </View>

      {/* Legal & Store Compliance Links */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Legal & Data Privacy (Ghana Act 843)</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity
            style={styles.legalBtn}
            onPress={() => Linking.openURL(`${getApiUrl()}/legal/privacy`)}
          >
            <Text style={styles.legalBtnText}>Privacy Policy</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.legalBtn}
            onPress={() => Linking.openURL(`${getApiUrl()}/legal/terms`)}
          >
            <Text style={styles.legalBtnText}>Terms of Service</Text>
          </TouchableOpacity>
        </View>
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
        <Text style={styles.logoutText}>Sign Out of KAF Passenger</Text>
      </TouchableOpacity>

      {/* Mandatory Apple App Store & Google Play Account Deletion */}
      <View style={styles.dangerCard}>
        <Text style={styles.dangerTitle}>Delete KAF Account</Text>
        <Text style={styles.dangerSub}>
          Permanently anonymize your phone number, profile, and emergency contacts from KAF.
        </Text>
        {!confirmDelete ? (
          <TouchableOpacity style={styles.deleteBtn} onPress={() => setConfirmDelete(true)}>
            <Text style={styles.deleteBtnText}>Request Permanent Account Deletion</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={[styles.deleteBtn, { flex: 1, backgroundColor: '#DC2626' }]}
              onPress={handleDeleteAccount}
            >
              <Text style={[styles.deleteBtnText, { color: '#FFFFFF' }]}>Confirm Delete Permanently</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.deleteBtn, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' }]}
              onPress={() => setConfirmDelete(false)}
            >
              <Text style={[styles.deleteBtnText, { color: '#334155' }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 14, gap: 12, paddingBottom: 40 },
  hero: {
    backgroundColor: KAF_COLORS.obsidian,
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: KAF_COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 22, fontWeight: '900', color: KAF_COLORS.obsidian },
  name: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
  sub: { fontSize: 12, color: '#94A3B8' },
  badgesRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  badge: {
    backgroundColor: '#1E293B',
    color: KAF_COLORS.gold,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    fontSize: 12,
    fontWeight: '700',
  },
  errorBox: { backgroundColor: '#FEE2E2', padding: 12, borderRadius: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: KAF_COLORS.obsidian },
  notifItem: { padding: 10, borderRadius: 10, backgroundColor: '#F8FAFC' },
  notifUnread: { backgroundColor: '#FEF3C7', borderLeftWidth: 3, borderLeftColor: KAF_COLORS.gold },
  notifTitle: { fontSize: 13, fontWeight: '800', color: KAF_COLORS.obsidian },
  notifBody: { fontSize: 12, color: '#475569', marginTop: 2 },
  legalBtn: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  legalBtnText: { color: KAF_COLORS.obsidian, fontWeight: '700', fontSize: 12 },
  logoutBtn: { backgroundColor: '#0F172A', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  logoutText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  dangerCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: 16,
    padding: 14,
    gap: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  dangerTitle: { color: '#991B1B', fontWeight: '800', fontSize: 13 },
  dangerSub: { color: '#7F1D1D', fontSize: 11 },
  deleteBtn: {
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  deleteBtnText: { color: '#B91C1C', fontWeight: '800', fontSize: 12 },
});
