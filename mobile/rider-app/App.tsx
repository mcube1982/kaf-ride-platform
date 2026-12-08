import React, { useEffect, useState } from 'react';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Socket } from 'socket.io-client';
import { KAF_COLORS, RiderProfile, UserSummary } from '@kaf/shared';
import { apiRequest, connectSocket, getToken, setToken } from './src/services/api';
import { RiderAuthScreen } from './src/screens/RiderAuthScreen';
import { CockpitScreen } from './src/screens/CockpitScreen';
import { EarningsWalletScreen } from './src/screens/EarningsWalletScreen';
import { VerificationBikeScreen } from './src/screens/VerificationBikeScreen';
import { RiderHistoryScreen } from './src/screens/RiderHistoryScreen';

type RiderTab = 'cockpit' | 'wallet' | 'verify' | 'history';

export default function App() {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [profile, setProfile] = useState<RiderProfile | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [tab, setTab] = useState<RiderTab>('cockpit');
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const existing = getToken();
    if (!existing) {
      setBooting(false);
      return;
    }
    apiRequest<{ user: UserSummary; riderProfile: RiderProfile | null }>('/api/v1/auth/me')
      .then((res) => {
        if (res.user.role === 'rider') {
          setUser(res.user);
          setProfile(res.riderProfile);
          setSocket(connectSocket(existing));
        } else {
          setToken(null);
        }
      })
      .catch(() => setToken(null))
      .finally(() => setBooting(false));
  }, []);

  const handleAuth = (token: string, loggedUser: UserSummary, riderProf: RiderProfile | null) => {
    setUser(loggedUser);
    setProfile(riderProf);
    setSocket(connectSocket(token));
  };

  const handleLogout = () => {
    socket?.disconnect();
    setSocket(null);
    setToken(null);
    setUser(null);
    setProfile(null);
    setTab('cockpit');
  };

  if (booting) {
    return (
      <SafeAreaView style={[styles.root, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: KAF_COLORS.gold, fontSize: 24, fontWeight: '900' }}>KAF RIDER</Text>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar style="light" />
        <RiderAuthScreen onAuthenticated={handleAuth} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.outer}>
      <StatusBar style="light" />
      <View style={styles.shell}>
        <View style={styles.topBar}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>KAF</Text>
            </View>
            <View>
              <Text style={styles.topTitle}>KAF Rider Cockpit</Text>
              <Text style={styles.topSub}>Accra Independent Partner</Text>
            </View>
          </View>
          <Text style={styles.topName}>{user.full_name.split(' ')[0]}</Text>
        </View>

        <View style={{ flex: 1 }}>
          {tab === 'cockpit' && (
            <CockpitScreen
              user={user}
              profile={profile}
              socket={socket}
              onProfileChange={setProfile}
              onGoToVerifyTab={() => setTab('verify')}
            />
          )}
          {tab === 'wallet' && <EarningsWalletScreen />}
          {tab === 'verify' && (
            <VerificationBikeScreen profile={profile} onProfileUpdated={setProfile} />
          )}
          {tab === 'history' && <RiderHistoryScreen user={user} onLogout={handleLogout} />}
        </View>

        <View style={styles.tabBar}>
          {(
            [
              { key: 'cockpit', icon: '🏍️', label: 'Cockpit' },
              { key: 'wallet', icon: '💰', label: 'Wallet' },
              { key: 'verify', icon: '🪪', label: 'Bike & KYC' },
              { key: 'history', icon: '📋', label: 'History' },
            ] as const
          ).map((item) => {
            const active = tab === item.key;
            return (
              <TouchableOpacity key={item.key} style={styles.tabBtn} onPress={() => setTab(item.key)}>
                <Text style={{ fontSize: 18 }}>{item.icon}</Text>
                <Text style={[styles.tabLabel, active && { color: KAF_COLORS.gold }]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: KAF_COLORS.obsidian },
  outer: { flex: 1, backgroundColor: '#020617', alignItems: 'center' },
  shell: { flex: 1, width: '100%', maxWidth: 520, backgroundColor: KAF_COLORS.obsidian },
  topBar: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  badge: { backgroundColor: KAF_COLORS.gold, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  badgeText: { color: KAF_COLORS.obsidian, fontWeight: '900', fontSize: 13 },
  topTitle: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  topSub: { color: '#94A3B8', fontSize: 11 },
  topName: { color: KAF_COLORS.gold, fontWeight: '800', fontSize: 13 },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#1E293B',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingVertical: 8,
  },
  tabBtn: { flex: 1, alignItems: 'center', gap: 2 },
  tabLabel: { fontSize: 11, fontWeight: '700', color: '#94A3B8' },
});
