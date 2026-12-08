import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { formatGHS, KAF_COLORS, RiderProfile } from '@kaf/shared';
import { apiRequest } from '../services/api';

export const EarningsWalletScreen: React.FC = () => {
  const [profile, setProfile] = useState<RiderProfile | null>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [withdrawAmount, setWithdrawAmount] = useState('50');
  const [notice, setNotice] = useState<string | null>(null);

  const loadWallet = async () => {
    try {
      const res = await apiRequest<{
        profile: RiderProfile;
        walletTransactions: any[];
        payoutRequests: any[];
      }>('/api/v1/riders/me');
      setProfile(res.profile);
      setTransactions(res.walletTransactions || []);
      setPayouts(res.payoutRequests || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadWallet();
  }, []);

  const handleRequestPayout = async () => {
    setNotice(null);
    try {
      const amount = Number(withdrawAmount);
      await apiRequest('/api/v1/riders/payouts', {
        method: 'POST',
        body: { amountGhs: amount },
      });
      setNotice(`✅ Requested GH₵ ${amount.toFixed(2)} payout to your ${profile?.momo_network || 'MoMo'} account!`);
      loadWallet();
    } catch (err: any) {
      setNotice(`❌ ${err.message}`);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {notice && (
        <View style={styles.notice}>
          <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>{notice}</Text>
        </View>
      )}

      <View style={styles.grid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Available Wallet (GH₵)</Text>
          <Text style={[styles.kpiVal, { color: KAF_COLORS.emerald }]}>
            {formatGHS(profile?.wallet_balance_ghs)}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Lifetime Earnings</Text>
          <Text style={[styles.kpiVal, { color: KAF_COLORS.gold }]}>
            {formatGHS(profile?.total_earnings_ghs)}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Cash Commission Owed</Text>
          <Text style={[styles.kpiVal, { color: '#F87171' }]}>
            {formatGHS(profile?.commission_owed_ghs)}
          </Text>
        </View>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Completed Trips</Text>
          <Text style={styles.kpiVal}>{profile?.total_trips ?? 0}</Text>
        </View>
      </View>

      {/* Withdraw to Mobile Money */}
      <View style={styles.card}>
        <Text style={styles.title}>Withdraw to Mobile Money</Text>
        <Text style={styles.sub}>
          Payout Account: {profile?.momo_network || 'Not set'} • {profile?.momo_number || 'Update in Bike & KYC'}
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={withdrawAmount}
            onChangeText={setWithdrawAmount}
            keyboardType="decimal-pad"
            placeholder="Amount in GHS (min 10)"
            placeholderTextColor="#64748B"
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={handleRequestPayout}>
            <Text style={styles.primaryBtnText}>Request MoMo Payout</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Payout Requests */}
      {payouts.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.title}>Payout Requests ({payouts.length})</Text>
          {payouts.map((p) => (
            <View key={p.id} style={styles.rowItem}>
              <View>
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                  {p.momo_network} MoMo ({p.momo_number})
                </Text>
                <Text style={{ color: '#94A3B8', fontSize: 11 }}>{p.status}</Text>
              </View>
              <Text style={{ color: KAF_COLORS.gold, fontWeight: '900' }}>{formatGHS(p.amount_ghs)}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Ledger */}
      <View style={styles.card}>
        <Text style={styles.title}>Wallet Ledger ({transactions.length})</Text>
        {transactions.map((tx) => (
          <View key={tx.id} style={styles.rowItem}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ color: '#E2E8F0', fontSize: 12, fontWeight: '600' }}>{tx.description}</Text>
              <Text style={{ color: '#64748B', fontSize: 10 }}>{tx.type}</Text>
            </View>
            <Text
              style={{
                fontWeight: '900',
                color: Number(tx.amount_ghs) >= 0 ? KAF_COLORS.emerald : '#F87171',
              }}
            >
              {Number(tx.amount_ghs) >= 0 ? '+' : ''}
              {formatGHS(tx.amount_ghs)}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: 14, gap: 12, paddingBottom: 40 },
  notice: { backgroundColor: '#1E293B', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: KAF_COLORS.gold },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48%',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  kpiLabel: { color: '#94A3B8', fontSize: 11, fontWeight: '700' },
  kpiVal: { color: '#FFFFFF', fontSize: 19, fontWeight: '900', marginTop: 4 },
  card: { backgroundColor: '#1E293B', borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: '#334155' },
  title: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  sub: { color: '#94A3B8', fontSize: 12 },
  input: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFFFFF',
  },
  primaryBtn: { backgroundColor: KAF_COLORS.gold, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' },
  primaryBtnText: { color: KAF_COLORS.obsidian, fontWeight: '900', fontSize: 12 },
  rowItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingTop: 10,
  },
});
