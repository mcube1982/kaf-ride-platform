import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KAF_COLORS, MoMoNetwork, Motorbike, RiderProfile } from '@kaf/shared';
import { apiRequest } from '../services/api';
import { KycPhotoPicker } from '../components/KycPhotoPicker';

interface VerificationBikeScreenProps {
  profile: RiderProfile | null;
  onProfileUpdated: (p: RiderProfile) => void;
}

export const VerificationBikeScreen: React.FC<VerificationBikeScreenProps> = ({
  profile,
  onProfileUpdated,
}) => {
  const [ghanaCard, setGhanaCard] = useState(profile?.ghana_card_number || '');
  const [ghanaCardDocUrl, setGhanaCardDocUrl] = useState(profile?.ghana_card_doc_url || '');
  const [dvlaLicense, setDvlaLicense] = useState(profile?.dvla_license_number || '');
  const [dvlaLicenseDocUrl, setDvlaLicenseDocUrl] = useState(profile?.dvla_license_doc_url || '');
  const [momoNetwork, setMomoNetwork] = useState<MoMoNetwork>(profile?.momo_network || 'MTN');
  const [momoNumber, setMomoNumber] = useState(profile?.momo_number || '');
  const [helmetVerified, setHelmetVerified] = useState(Boolean(profile?.helmet_verified ?? true));

  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('2025');
  const [color, setColor] = useState('');
  const [plateNumber, setPlateNumber] = useState('');
  const [insurancePolicy, setInsurancePolicy] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('2027-12-31');
  const [roadworthyCert, setRoadworthyCert] = useState('');
  const [roadworthyExpiry, setRoadworthyExpiry] = useState('2027-06-30');
  const [bikePhotoUrl, setBikePhotoUrl] = useState('');

  const [bikes, setBikes] = useState<Motorbike[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ profile: RiderProfile; motorbikes: Motorbike[] }>('/api/v1/riders/me')
      .then((res) => {
        if (res.profile) {
          onProfileUpdated(res.profile);
          setGhanaCard(res.profile.ghana_card_number || '');
          setGhanaCardDocUrl(res.profile.ghana_card_doc_url || '');
          setDvlaLicense(res.profile.dvla_license_number || '');
          setDvlaLicenseDocUrl(res.profile.dvla_license_doc_url || '');
          setMomoNetwork((res.profile.momo_network as MoMoNetwork) || 'MTN');
          setMomoNumber(res.profile.momo_number || '');
        }
        setBikes(res.motorbikes || []);
        const activeBike = res.motorbikes?.[0];
        if (activeBike) {
          setMake(activeBike.make);
          setModel(activeBike.model);
          setYear(String(activeBike.year));
          setColor(activeBike.color);
          setPlateNumber(activeBike.plate_number);
          setInsurancePolicy(activeBike.insurance_policy_number || '');
          setInsuranceExpiry(activeBike.insurance_expiry || '2027-12-31');
          setRoadworthyCert(activeBike.roadworthy_cert_number || '');
          setRoadworthyExpiry(activeBike.roadworthy_expiry || '2027-06-30');
          setBikePhotoUrl(activeBike.bike_photo_url || '');
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async () => {
    setMessage(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ profile: RiderProfile; motorbikes: Motorbike[] }>(
        '/api/v1/riders/verification',
        {
          method: 'POST',
          body: {
            ghanaCardNumber: ghanaCard,
            ghanaCardDocUrl: ghanaCardDocUrl || 'uploaded://ghana-card.jpg',
            dvlaLicenseNumber: dvlaLicense,
            dvlaLicenseDocUrl: dvlaLicenseDocUrl || 'uploaded://dvla-license.jpg',
            momoNetwork,
            momoNumber,
            helmetVerified,
            motorbike: {
              make,
              model,
              year: Number(year) || 2024,
              color,
              plateNumber,
              insurancePolicyNumber: insurancePolicy,
              insuranceExpiry,
              roadworthyCertNumber: roadworthyCert,
              roadworthyExpiry,
              bikePhotoUrl: bikePhotoUrl || undefined,
            },
          },
        }
      );
      onProfileUpdated(res.profile);
      setBikes(res.motorbikes || []);
      setMessage('✅ Submitted! KAF Accra Admins will review your Ghana Card, DVLA License & Motorbike shortly.');
    } catch (err: any) {
      setMessage(`❌ ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>INDEPENDENT RIDER VERIFICATION STATUS</Text>
        <Text style={styles.statusValue}>{profile?.verification_status || 'UNSUBMITTED'}</Text>
        {profile?.verification_notes && (
          <Text style={styles.statusNotes}>{profile.verification_notes}</Text>
        )}
      </View>

      {message && (
        <View style={styles.msgBox}>
          <Text style={styles.msgText}>{message}</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>1. Identity & Ghana DVLA License</Text>
        <Text style={styles.label}>Ghana Card Number</Text>
        <TextInput
          style={styles.input}
          value={ghanaCard}
          onChangeText={setGhanaCard}
          placeholder="GHA-721849302-4"
          placeholderTextColor="#64748B"
        />
        <KycPhotoPicker
          label="Ghana Card Photo (Front)"
          category="ghana_card"
          value={ghanaCardDocUrl}
          onChange={setGhanaCardDocUrl}
        />

        <Text style={styles.label}>DVLA Motorbike Rider License Number</Text>
        <TextInput
          style={styles.input}
          value={dvlaLicense}
          onChangeText={setDvlaLicense}
          placeholder="DVLA-GR-2025-88412"
          placeholderTextColor="#64748B"
        />
        <KycPhotoPicker
          label="DVLA Rider License Photo"
          category="dvla_license"
          value={dvlaLicenseDocUrl}
          onChange={setDvlaLicenseDocUrl}
        />

        <Text style={styles.label}>Mobile Money Payout Network</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['MTN', 'TELECEL', 'AIRTELTIGO'] as MoMoNetwork[]).map((net) => (
            <TouchableOpacity
              key={net}
              style={[styles.netChip, momoNetwork === net && styles.netChipActive]}
              onPress={() => setMomoNetwork(net)}
            >
              <Text style={[styles.netText, momoNetwork === net && { color: KAF_COLORS.obsidian }]}>
                {net}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Mobile Money Payout Number (+233)</Text>
        <TextInput
          style={styles.input}
          value={momoNumber}
          onChangeText={setMomoNumber}
          placeholder="024 222 2222"
          placeholderTextColor="#64748B"
        />

        <View style={styles.switchRow}>
          <Text style={styles.label}>I carry a clean spare passenger helmet</Text>
          <Switch value={helmetVerified} onValueChange={setHelmetVerified} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>2. Your Personally Owned Motorbike</Text>
        <Text style={styles.label}>Make (e.g. Honda, Bajaj, Royal, Haojue)</Text>
        <TextInput style={styles.input} value={make} onChangeText={setMake} placeholder="Honda" placeholderTextColor="#64748B" />

        <Text style={styles.label}>Model</Text>
        <TextInput style={styles.input} value={model} onChangeText={setModel} placeholder="Ace CB125 / Boxer BM150" placeholderTextColor="#64748B" />

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Year</Text>
            <TextInput style={styles.input} value={year} onChangeText={setYear} keyboardType="number-pad" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Color</Text>
            <TextInput style={styles.input} value={color} onChangeText={setColor} placeholder="Red / Black" placeholderTextColor="#64748B" />
          </View>
        </View>

        <Text style={styles.label}>Ghana Plate Number</Text>
        <TextInput
          style={styles.input}
          value={plateNumber}
          onChangeText={setPlateNumber}
          placeholder="M-25-GR-4821"
          placeholderTextColor="#64748B"
          autoCapitalize="characters"
        />

        <Text style={styles.label}>Motor Insurance Policy # & Expiry</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput style={[styles.input, { flex: 1 }]} value={insurancePolicy} onChangeText={setInsurancePolicy} placeholder="SIC-GH-88291" placeholderTextColor="#64748B" />
          <TextInput style={[styles.input, { width: 120 }]} value={insuranceExpiry} onChangeText={setInsuranceExpiry} placeholder="2027-12-31" placeholderTextColor="#64748B" />
        </View>

        <Text style={styles.label}>DVLA Roadworthy Certificate # & Expiry</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput style={[styles.input, { flex: 1 }]} value={roadworthyCert} onChangeText={setRoadworthyCert} placeholder="RW-GR-2026-441" placeholderTextColor="#64748B" />
          <TextInput style={[styles.input, { width: 120 }]} value={roadworthyExpiry} onChangeText={setRoadworthyExpiry} placeholder="2027-06-30" placeholderTextColor="#64748B" />
        </View>

        <KycPhotoPicker
          label="Motorbike Photo (Show Ghana License Plate Clearly)"
          category="motorbike"
          value={bikePhotoUrl}
          onChange={setBikePhotoUrl}
        />

        <TouchableOpacity style={styles.primaryBtn} onPress={handleSubmit} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={KAF_COLORS.obsidian} />
          ) : (
            <Text style={styles.primaryBtnText}>Submit / Update Verification Package</Text>
          )}
        </TouchableOpacity>
      </View>

      {bikes.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Registered Motorbikes ({bikes.length})</Text>
          {bikes.map((b) => (
            <View key={b.id} style={styles.bikeRow}>
              <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>
                🏍️ {b.make} {b.model} ({b.year}) — {b.plate_number}
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: 12 }}>
                Color: {b.color} • Insurance exp: {b.insurance_expiry} • Roadworthy exp: {b.roadworthy_expiry}
              </Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 14, gap: 12, paddingBottom: 40 },
  statusCard: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: KAF_COLORS.gold,
    alignItems: 'center',
  },
  statusLabel: { color: '#94A3B8', fontSize: 11, fontWeight: '700' },
  statusValue: { color: KAF_COLORS.gold, fontSize: 22, fontWeight: '900', marginTop: 4 },
  statusNotes: { color: '#E2E8F0', fontSize: 12, textAlign: 'center', marginTop: 6 },
  msgBox: { backgroundColor: '#1E293B', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#38BDF8' },
  msgText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  card: { backgroundColor: '#1E293B', borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: '#334155' },
  sectionTitle: { color: KAF_COLORS.gold, fontWeight: '800', fontSize: 15, marginBottom: 4 },
  label: { color: '#CBD5E1', fontSize: 12, fontWeight: '700', marginTop: 4 },
  input: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFFFFF',
    fontSize: 14,
  },
  netChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  netChipActive: { backgroundColor: KAF_COLORS.gold, borderColor: KAF_COLORS.gold },
  netText: { color: '#CBD5E1', fontWeight: '800', fontSize: 12 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  primaryBtn: { backgroundColor: KAF_COLORS.gold, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 10 },
  primaryBtnText: { color: KAF_COLORS.obsidian, fontWeight: '900', fontSize: 14 },
  bikeRow: { backgroundColor: '#0F172A', padding: 12, borderRadius: 10, gap: 4 },
});
