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
import { KAF_COLORS, UserSummary } from '@kaf/shared';
import { apiRequest, getApiUrl, setApiUrl, setToken } from '../services/api';

interface AuthScreenProps {
  onAuthenticated: (token: string, user: UserSummary) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('0241111111');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('KafPass123!');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [serverUrl, setServerUrl] = useState(getApiUrl());
  const [showServerConfig, setShowServerConfig] = useState(false);

  const [pendingOtp, setPendingOtp] = useState<{
    phone: string;
    token: string;
    user: UserSummary;
    devCode?: string;
  } | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);
    try {
      setApiUrl(serverUrl);
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: UserSummary }>('/api/v1/auth/login', {
          method: 'POST',
          body: { phone, password },
        });
        if (res.user.role !== 'passenger' && res.user.role !== 'admin') {
          throw new Error(`This account is registered as "${res.user.role}". Please use the Rider App or Admin Dashboard.`);
        }
        setToken(res.token);
        onAuthenticated(res.token, res.user);
      } else {
        const res = await apiRequest<{
          token: string;
          user: UserSummary;
          devOtpCode?: string;
        }>('/api/v1/auth/register', {
          method: 'POST',
          body: {
            fullName,
            phone,
            email: email || undefined,
            password,
            role: 'passenger',
            emergencyContactName: emergencyName || undefined,
            emergencyContactPhone: emergencyPhone || undefined,
          },
        });
        setPendingOtp({
          phone: res.user.phone,
          token: res.token,
          user: res.user,
          devCode: res.devOtpCode,
        });
        if (res.devOtpCode) setOtpInput(res.devOtpCode);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!pendingOtp) return;
    setError(null);
    setLoading(true);
    try {
      await apiRequest('/api/v1/auth/verify-otp', {
        method: 'POST',
        body: { phone: pendingOtp.phone, code: otpInput.trim() },
      });
      setToken(pendingOtp.token);
      onAuthenticated(pendingOtp.token, { ...pendingOtp.user, phone_verified: 1 });
    } catch (err: any) {
      setError(err.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.brandHeader}>
        <View style={styles.logoBadge}>
          <Text style={styles.logoText}>KAF</Text>
        </View>
        <Text style={styles.title}>KAF Passenger</Text>
        <Text style={styles.subtitle}>
          Fast, Verified Motorbike Rides & Parcel Delivery in Accra, Ghana (GH₵)
        </Text>
      </View>

      {pendingOtp ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Verify Your Ghana Phone</Text>
          <Text style={styles.helperText}>
            Enter the 6-digit SMS code sent to {pendingOtp.phone}.
          </Text>
          {pendingOtp.devCode && (
            <View style={styles.devBanner}>
              <Text style={styles.devBannerText}>
                Dev SMS OTP Preview: {pendingOtp.devCode}
              </Text>
            </View>
          )}
          <TextInput
            style={styles.input}
            value={otpInput}
            onChangeText={setOtpInput}
            placeholder="6-digit OTP code"
            keyboardType="number-pad"
            maxLength={6}
          />
          {error && <Text style={styles.errorText}>{error}</Text>}
          <TouchableOpacity style={styles.primaryBtn} onPress={handleVerifyOtp} disabled={loading}>
            {loading ? (
              <ActivityIndicator color={KAF_COLORS.obsidian} />
            ) : (
              <Text style={styles.primaryBtnText}>Verify & Continue</Text>
            )}
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.card}>
          <View style={styles.modeTabs}>
            <TouchableOpacity
              style={[styles.modeTab, mode === 'login' && styles.modeTabActive]}
              onPress={() => {
                setMode('login');
                setError(null);
              }}
            >
              <Text style={[styles.modeTabText, mode === 'login' && styles.modeTabTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modeTab, mode === 'register' && styles.modeTabActive]}
              onPress={() => {
                setMode('register');
                setPhone('');
                setPassword('');
                setError(null);
              }}
            >
              <Text style={[styles.modeTabText, mode === 'register' && styles.modeTabTextActive]}>
                Create Account
              </Text>
            </TouchableOpacity>
          </View>

          {mode === 'register' && (
            <>
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
                placeholder="e.g. Kwesi Boateng"
              />
            </>
          )}

          <Text style={styles.label}>Ghana Phone Number (+233)</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="024 111 1111 or +233241111111"
            keyboardType="phone-pad"
            autoCapitalize="none"
          />

          {mode === 'register' && (
            <>
              <Text style={styles.label}>Email (Optional)</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </>
          )}

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Minimum 6 characters"
            secureTextEntry
          />

          {mode === 'register' && (
            <>
              <Text style={styles.label}>Emergency Contact Name (Recommended)</Text>
              <TextInput
                style={styles.input}
                value={emergencyName}
                onChangeText={setEmergencyName}
                placeholder="Family member or trusted friend"
              />
              <Text style={styles.label}>Emergency Contact Phone</Text>
              <TextInput
                style={styles.input}
                value={emergencyPhone}
                onChangeText={setEmergencyPhone}
                placeholder="024 000 9999"
                keyboardType="phone-pad"
              />
            </>
          )}

          {error && <Text style={styles.errorText}>{error}</Text>}

          <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmit} disabled={loading}>
            {loading ? (
              <ActivityIndicator color={KAF_COLORS.obsidian} />
            ) : (
              <Text style={styles.primaryBtnText}>
                {mode === 'login' ? 'Sign In to KAF' : 'Register & Send OTP'}
              </Text>
            )}
          </TouchableOpacity>

          {mode === 'login' && (
            <TouchableOpacity
              style={styles.demoBtn}
              onPress={() => {
                setPhone('0241111111');
                setPassword('KafPass123!');
              }}
            >
              <Text style={styles.demoBtnText}>
                Fill Demo Accra Passenger (Ama Osei • 0241111111)
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.serverToggle}
            onPress={() => setShowServerConfig((v) => !v)}
          >
            <Text style={styles.serverToggleText}>
              {showServerConfig ? 'Hide API Server Settings' : `API Server: ${serverUrl}`}
            </Text>
          </TouchableOpacity>

          {showServerConfig && (
            <View style={{ marginTop: 8 }}>
              <Text style={styles.label}>Backend API URL (use LAN IP on real phone)</Text>
              <TextInput
                style={styles.input}
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="http://localhost:4000"
                autoCapitalize="none"
              />
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: KAF_COLORS.obsidian,
    padding: 20,
    justifyContent: 'center',
  },
  brandHeader: { alignItems: 'center', marginBottom: 24 },
  logoBadge: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: KAF_COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoText: { fontSize: 26, fontWeight: '900', color: KAF_COLORS.obsidian, letterSpacing: 1 },
  title: { fontSize: 26, fontWeight: '800', color: '#FFFFFF' },
  subtitle: { fontSize: 13, color: '#94A3B8', textAlign: 'center', marginTop: 6, maxWidth: 320 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  cardTitle: { fontSize: 20, fontWeight: '800', color: KAF_COLORS.obsidian, marginBottom: 8 },
  helperText: { fontSize: 13, color: KAF_COLORS.muted, marginBottom: 14 },
  devBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: KAF_COLORS.gold,
  },
  devBannerText: { color: '#92400E', fontWeight: '700', fontSize: 13 },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  modeTab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 10 },
  modeTabActive: { backgroundColor: KAF_COLORS.obsidian },
  modeTabText: { fontWeight: '700', color: KAF_COLORS.muted, fontSize: 14 },
  modeTabTextActive: { color: '#FFFFFF' },
  label: { fontSize: 12, fontWeight: '700', color: KAF_COLORS.obsidian, marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: KAF_COLORS.obsidian,
    backgroundColor: '#F8FAFC',
  },
  errorText: { color: KAF_COLORS.danger, fontSize: 13, fontWeight: '600', marginTop: 10 },
  primaryBtn: {
    backgroundColor: KAF_COLORS.gold,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  primaryBtnText: { color: KAF_COLORS.obsidian, fontWeight: '800', fontSize: 15 },
  demoBtn: {
    marginTop: 12,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
  },
  demoBtnText: { color: '#334155', fontSize: 12, fontWeight: '600' },
  serverToggle: { marginTop: 14, alignItems: 'center' },
  serverToggleText: { fontSize: 11, color: KAF_COLORS.muted, textDecorationLine: 'underline' },
});
