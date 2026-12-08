import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KAF_COLORS, RiderProfile, UserSummary } from '@kaf/shared';
import { apiRequest, getApiUrl, setApiUrl, setToken } from '../services/api';

interface RiderAuthScreenProps {
  onAuthenticated: (token: string, user: UserSummary, profile: RiderProfile | null) => void;
}

export const RiderAuthScreen: React.FC<RiderAuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('0242222222');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('KafPass123!');
  const [serverUrl, setServerUrl] = useState(getApiUrl());
  const [showServer, setShowServer] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);
    try {
      setApiUrl(serverUrl);
      if (mode === 'login') {
        const res = await apiRequest<{
          token: string;
          user: UserSummary;
          riderProfile: RiderProfile | null;
        }>('/api/v1/auth/login', {
          method: 'POST',
          body: { phone, password },
        });
        if (res.user.role !== 'rider') {
          throw new Error(`This account is a "${res.user.role}" account. Please sign in with a Rider account.`);
        }
        setToken(res.token);
        onAuthenticated(res.token, res.user, res.riderProfile);
      } else {
        const res = await apiRequest<{ token: string; user: UserSummary }>('/api/v1/auth/register', {
          method: 'POST',
          body: {
            fullName,
            phone,
            email: email || undefined,
            password,
            role: 'rider',
          },
        });
        setToken(res.token);
        const me = await apiRequest<{ riderProfile: RiderProfile }>('/api/v1/auth/me');
        onAuthenticated(res.token, res.user, me.riderProfile);
      }
    } catch (err: any) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>KAF</Text>
        </View>
        <Text style={styles.title}>KAF Rider Partner</Text>
        <Text style={styles.sub}>
          Own Your Motorbike • Earn Daily in Ghana Cedis (GH₵) via Rides & Parcel Delivery
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, mode === 'login' && styles.tabActive]}
            onPress={() => setMode('login')}
          >
            <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>Rider Sign In</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, mode === 'register' && styles.tabActive]}
            onPress={() => {
              setMode('register');
              setPhone('');
              setPassword('');
            }}
          >
            <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>Register Bike</Text>
          </TouchableOpacity>
        </View>

        {mode === 'register' && (
          <>
            <Text style={styles.label}>Full Legal Name (Matches Ghana Card)</Text>
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="e.g. Samuel Ofori"
              placeholderTextColor="#64748B"
            />
          </>
        )}

        <Text style={styles.label}>Ghana Phone Number (+233)</Text>
        <TextInput
          style={styles.input}
          value={phone}
          onChangeText={setPhone}
          placeholder="024 222 2222"
          placeholderTextColor="#64748B"
          keyboardType="phone-pad"
        />

        {mode === 'register' && (
          <>
            <Text style={styles.label}>Email (Optional)</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="rider@kaf.gh"
              placeholderTextColor="#64748B"
              autoCapitalize="none"
            />
          </>
        )}

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor="#64748B"
          secureTextEntry
        />

        {error && <Text style={styles.error}>{error}</Text>}

        <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmit} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={KAF_COLORS.obsidian} />
          ) : (
            <Text style={styles.primaryBtnText}>
              {mode === 'login' ? 'Enter Rider Cockpit' : 'Create Rider Account'}
            </Text>
          )}
        </TouchableOpacity>

        {mode === 'login' && (
          <View style={{ gap: 8, marginTop: 12 }}>
            <TouchableOpacity
              style={styles.demoBtn}
              onPress={() => {
                setPhone('0242222222');
                setPassword('KafPass123!');
              }}
            >
              <Text style={styles.demoText}>Demo Verified Rider (Yaw Asante • M-24-GR-4821)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.demoBtn}
              onPress={() => {
                setPhone('0554444444');
                setPassword('KafPass123!');
              }}
            >
              <Text style={styles.demoText}>Demo Pending KYC Rider (Nii Lamptey • 0554444444)</Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity style={{ marginTop: 12, alignItems: 'center' }} onPress={() => setShowServer((v) => !v)}>
          <Text style={{ color: '#94A3B8', fontSize: 11, textDecorationLine: 'underline' }}>
            {showServer ? 'Hide API Server' : `API Server: ${serverUrl}`}
          </Text>
        </TouchableOpacity>
        {showServer && (
          <TextInput
            style={[styles.input, { marginTop: 8 }]}
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
          />
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: KAF_COLORS.obsidian, padding: 20, justifyContent: 'center' },
  header: { alignItems: 'center', marginBottom: 22 },
  logo: {
    width: 70,
    height: 70,
    borderRadius: 18,
    backgroundColor: KAF_COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  logoText: { fontSize: 24, fontWeight: '900', color: KAF_COLORS.obsidian },
  title: { fontSize: 24, fontWeight: '800', color: '#FFFFFF' },
  sub: { fontSize: 12, color: '#94A3B8', textAlign: 'center', marginTop: 6, maxWidth: 320 },
  card: {
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 20,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  tabs: { flexDirection: 'row', backgroundColor: '#0F172A', borderRadius: 12, padding: 4, marginBottom: 14 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  tabActive: { backgroundColor: KAF_COLORS.gold },
  tabText: { color: '#94A3B8', fontWeight: '700', fontSize: 13 },
  tabTextActive: { color: KAF_COLORS.obsidian },
  label: { color: '#CBD5E1', fontSize: 12, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  input: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 14,
  },
  error: { color: '#F87171', fontSize: 12, fontWeight: '700', marginTop: 10 },
  primaryBtn: {
    backgroundColor: KAF_COLORS.gold,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  primaryBtnText: { color: KAF_COLORS.obsidian, fontWeight: '900', fontSize: 15 },
  demoBtn: {
    backgroundColor: '#0F172A',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  demoText: { color: '#E2E8F0', fontSize: 11, fontWeight: '600' },
});
