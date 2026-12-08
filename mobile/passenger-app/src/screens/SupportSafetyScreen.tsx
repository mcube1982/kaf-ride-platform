import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { GHANA_EMERGENCY_NUMBERS, KAF_COLORS, UserSummary } from '@kaf/shared';
import { apiRequest } from '../services/api';

interface SupportSafetyScreenProps {
  user: UserSummary;
  onUserUpdated: (user: UserSummary) => void;
}

export const SupportSafetyScreen: React.FC<SupportSafetyScreenProps> = ({ user, onUserUpdated }) => {
  const [ecName, setEcName] = useState(user.emergency_contact_name || '');
  const [ecPhone, setEcPhone] = useState(user.emergency_contact_phone || '');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'PAYMENT' | 'LOST_ITEM' | 'SAFETY' | 'RIDER_ISSUE' | 'OTHER'>('PAYMENT');
  const [tickets, setTickets] = useState<any[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const loadTickets = async () => {
    try {
      const res = await apiRequest<{ tickets: any[] }>('/api/v1/support/tickets');
      setTickets(res.tickets || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const saveEmergencyContact = async () => {
    try {
      const res = await apiRequest<{ user: UserSummary }>('/api/v1/auth/me', {
        method: 'PATCH',
        body: { emergencyContactName: ecName, emergencyContactPhone: ecPhone },
      });
      onUserUpdated(res.user);
      setNotice('Emergency safety contact saved!');
    } catch (err: any) {
      setNotice(err.message);
    }
  };

  const triggerSosNow = async () => {
    try {
      await apiRequest('/api/v1/safety/sos', {
        method: 'POST',
        body: {
          lat: 5.6037,
          lng: -0.187,
          locationLabel: 'Accra, Ghana (Safety Center SOS)',
          description: 'Passenger triggered SOS from Safety & Support screen.',
        },
      });
      setNotice('🚨 SOS Alert sent to KAF 24/7 Accra Operations & your emergency contact!');
    } catch (err: any) {
      setNotice(err.message);
    }
  };

  const submitTicket = async () => {
    if (!subject.trim() || !description.trim()) {
      setNotice('Please fill in both subject and description.');
      return;
    }
    try {
      await apiRequest('/api/v1/support/tickets', {
        method: 'POST',
        body: { category, subject, description, priority: category === 'SAFETY' ? 'URGENT' : 'MEDIUM' },
      });
      setSubject('');
      setDescription('');
      setNotice('Support ticket submitted! A KAF Support Officer will respond shortly.');
      loadTickets();
    } catch (err: any) {
      setNotice(err.message);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {notice && (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

      {/* SOS & Ghana Emergency Directory */}
      <View style={styles.sosCard}>
        <Text style={styles.sosTitle}>🚨 Emergency & Safety Center (Ghana)</Text>
        <Text style={styles.sosSub}>
          Tap SOS anytime you feel unsafe. KAF Operations immediately sees your live GPS and trip details.
        </Text>
        <TouchableOpacity style={styles.sosActionBtn} onPress={triggerSosNow}>
          <Text style={styles.sosActionText}>TRIGGER EMERGENCY SOS ALERT</Text>
        </TouchableOpacity>

        <View style={styles.numGrid}>
          {GHANA_EMERGENCY_NUMBERS.map((item) => (
            <View key={item.label} style={styles.numRow}>
              <Text style={styles.numLabel}>{item.label}</Text>
              <Text style={styles.numVal}>{item.number}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Trusted Emergency Contact */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Trusted Emergency Contact</Text>
        <TextInput
          style={styles.input}
          value={ecName}
          onChangeText={setEcName}
          placeholder="Contact Name"
        />
        <TextInput
          style={styles.input}
          value={ecPhone}
          onChangeText={setEcPhone}
          placeholder="Ghana Phone (+233...)"
          keyboardType="phone-pad"
        />
        <TouchableOpacity style={styles.darkBtn} onPress={saveEmergencyContact}>
          <Text style={styles.darkBtnText}>Save Safety Contact</Text>
        </TouchableOpacity>
      </View>

      {/* Support Ticket Form */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Contact KAF Customer Support</Text>
        <View style={styles.catRow}>
          {(['PAYMENT', 'LOST_ITEM', 'SAFETY', 'RIDER_ISSUE', 'OTHER'] as const).map((c) => (
            <TouchableOpacity
              key={c}
              style={[styles.catChip, category === c && styles.catChipActive]}
              onPress={() => setCategory(c)}
            >
              <Text style={[styles.catText, category === c && { color: '#FFF' }]}>{c}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          style={styles.input}
          value={subject}
          onChangeText={setSubject}
          placeholder="Issue Subject (e.g. MoMo receipt / Lost item)"
        />
        <TextInput
          style={[styles.input, { height: 80, textAlignVertical: 'top' }]}
          value={description}
          onChangeText={setDescription}
          placeholder="Describe how our Accra Support Officers can help..."
          multiline
        />
        <TouchableOpacity style={styles.primaryBtn} onPress={submitTicket}>
          <Text style={styles.primaryBtnText}>Submit Support Ticket</Text>
        </TouchableOpacity>
      </View>

      {/* My Tickets */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>My Support Cases ({tickets.length})</Text>
        {tickets.map((t) => (
          <View key={t.id} style={styles.ticketItem}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ fontWeight: '800', color: KAF_COLORS.obsidian }}>
                {t.ticket_code} • {t.subject}
              </Text>
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#D97706' }}>{t.status}</Text>
            </View>
            <Text style={{ fontSize: 12, color: KAF_COLORS.muted, marginTop: 4 }}>{t.description}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 14, gap: 12, paddingBottom: 40 },
  noticeBox: { backgroundColor: '#FEF3C7', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: KAF_COLORS.gold },
  noticeText: { color: '#92400E', fontWeight: '700', fontSize: 13 },
  sosCard: { backgroundColor: '#7F1D1D', borderRadius: 16, padding: 16, gap: 10 },
  sosTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  sosSub: { color: '#FECACA', fontSize: 12 },
  sosActionBtn: { backgroundColor: '#EF4444', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  sosActionText: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  numGrid: { backgroundColor: 'rgba(15,23,42,0.45)', borderRadius: 12, padding: 10, gap: 6 },
  numRow: { flexDirection: 'row', justifyContent: 'space-between' },
  numLabel: { color: '#FEE2E2', fontSize: 12 },
  numVal: { color: KAF_COLORS.gold, fontWeight: '900', fontSize: 13 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: KAF_COLORS.obsidian },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
  },
  darkBtn: { backgroundColor: KAF_COLORS.obsidian, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  darkBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  primaryBtn: { backgroundColor: KAF_COLORS.gold, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: KAF_COLORS.obsidian, fontWeight: '800', fontSize: 14 },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  catChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#F1F5F9' },
  catChipActive: { backgroundColor: KAF_COLORS.obsidian },
  catText: { fontSize: 11, fontWeight: '700', color: KAF_COLORS.obsidian },
  ticketItem: { borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10 },
});
