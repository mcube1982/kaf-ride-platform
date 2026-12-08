import React, { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Socket } from 'socket.io-client';
import { KAF_COLORS, UserSummary } from '@kaf/shared';
import { apiRequest, connectSocket, getToken, setToken } from './src/services/api';
import { AuthScreen } from './src/screens/AuthScreen';
import { BookRideScreen } from './src/screens/BookRideScreen';
import { TripsScreen } from './src/screens/TripsScreen';
import { SupportSafetyScreen } from './src/screens/SupportSafetyScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';

type TabKey = 'book' | 'trips' | 'safety' | 'profile';

export default function App() {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [tab, setTab] = useState<TabKey>('book');
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const existingToken = getToken();
    if (!existingToken) {
      setBooting(false);
      return;
    }
    apiRequest<{ user: UserSummary }>('/api/v1/auth/me')
      .then((res) => {
        setUser(res.user);
        setSocket(connectSocket(existingToken));
      })
      .catch(() => {
        setToken(null);
      })
      .finally(() => setBooting(false));
  }, []);

  const handleAuthenticated = (token: string, loggedInUser: UserSummary) => {
    setUser(loggedInUser);
    const s = connectSocket(token);
    setSocket(s);
  };

  const handleLogout = () => {
    socket?.disconnect();
    setSocket(null);
    setToken(null);
    setUser(null);
    setTab('book');
  };

  if (booting) {
    return (
      <SafeAreaView style={[styles.safe, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: KAF_COLORS.gold, fontWeight: '900', fontSize: 24 }}>KAF</Text>
        <Text style={{ color: '#94A3B8', marginTop: 6 }}>Connecting to KAF Accra...</Text>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="light" />
        <AuthScreen onAuthenticated={handleAuthenticated} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.appRoot}>
      <StatusBar style="light" />
      <View style={styles.shell}>
        {/* Top Bar */}
        <View style={styles.topBar}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.topLogo}>
              <Text style={styles.topLogoText}>KAF</Text>
            </View>
            <View>
              <Text style={styles.topTitle}>KAF Passenger</Text>
              <Text style={styles.topSub}>Accra, Ghana • GH₵</Text>
            </View>
          </View>
          <Text style={styles.topUser}>{user.full_name.split(' ')[0]}</Text>
        </View>

        {/* Active Screen */}
        <View style={styles.body}>
          {tab === 'book' && <BookRideScreen user={user} socket={socket} />}
          {tab === 'trips' && <TripsScreen />}
          {tab === 'safety' && <SupportSafetyScreen user={user} onUserUpdated={setUser} />}
          {tab === 'profile' && <ProfileScreen user={user} onLogout={handleLogout} />}
        </View>

        {/* Bottom Navigation Tabs */}
        <View style={styles.tabBar}>
          {(
            [
              { key: 'book', icon: '🏍️', label: 'Book' },
              { key: 'trips', icon: '🧾', label: 'Trips' },
              { key: 'safety', icon: '🛡️', label: 'Safety' },
              { key: 'profile', icon: '👤', label: 'Account' },
            ] as const
          ).map((item) => {
            const active = tab === item.key;
            return (
              <TouchableOpacity key={item.key} style={styles.tabBtn} onPress={() => setTab(item.key)}>
                <Text style={styles.tabIcon}>{item.icon}</Text>
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: KAF_COLORS.obsidian },
  appRoot: { flex: 1, backgroundColor: '#E2E8F0', alignItems: 'center' },
  shell: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    backgroundColor: KAF_COLORS.canvas,
  },
  topBar: {
    backgroundColor: KAF_COLORS.obsidian,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topLogo: {
    backgroundColor: KAF_COLORS.gold,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  topLogoText: { fontWeight: '900', fontSize: 14, color: KAF_COLORS.obsidian },
  topTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  topSub: { color: '#94A3B8', fontSize: 11 },
  topUser: { color: KAF_COLORS.gold, fontWeight: '700', fontSize: 13 },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingVertical: 8,
  },
  tabBtn: { flex: 1, alignItems: 'center', gap: 2 },
  tabIcon: { fontSize: 18 },
  tabLabel: { fontSize: 11, fontWeight: '700', color: KAF_COLORS.muted },
  tabLabelActive: { color: KAF_COLORS.obsidian },
});
