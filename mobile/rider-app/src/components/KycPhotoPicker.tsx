import React, { useState } from 'react';
import { Image, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { KAF_COLORS } from '@kaf/shared';
import { apiRequest, getApiUrl } from '../services/api';

interface KycPhotoPickerProps {
  label: string;
  category: 'ghana_card' | 'dvla_license' | 'motorbike';
  value: string;
  onChange: (url: string) => void;
}

export const KycPhotoPicker: React.FC<KycPhotoPickerProps> = ({
  label,
  category,
  value,
  onChange,
}) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedPreview = value
    ? value.startsWith('http')
      ? value
      : value.startsWith('/uploads/')
      ? `${getApiUrl()}${value}`
      : ''
    : '';

  const handleWebFilePicked = (e: any) => {
    const file = e.target?.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const dataUrl = String(reader.result || '');
        const res = await apiRequest<{ url: string }>('/api/v1/uploads/kyc', {
          method: 'POST',
          body: { category, dataUrl },
        });
        onChange(res.url);
      } catch (err: any) {
        setError(err.message || 'Upload failed');
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      setError('Could not read selected image.');
      setUploading(false);
    };
    reader.readAsDataURL(file);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      {Platform.OS === 'web' ? (
        <label style={webUploadLabelStyle}>
          <span>{uploading ? 'Uploading photo...' : value ? '📷 Replace Photo (Camera / Gallery)' : '📷 Take or Upload Photo'}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={handleWebFilePicked}
            style={{ display: 'none' }}
          />
        </label>
      ) : (
        <View style={{ gap: 6 }}>
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={onChange}
            placeholder="Uploaded photo URL or cloud link"
            placeholderTextColor="#64748B"
            autoCapitalize="none"
          />
          <TouchableOpacity
            style={styles.nativeHint}
            onPress={() => onChange(`uploaded://${category}-${Date.now()}.jpg`)}
          >
            <Text style={{ color: KAF_COLORS.gold, fontSize: 11, fontWeight: '700' }}>
              Attach Device Photo Reference
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {error && <Text style={styles.err}>{error}</Text>}

      {resolvedPreview ? (
        <View style={styles.previewRow}>
          <Image source={{ uri: resolvedPreview }} style={styles.thumb} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={{ color: '#10B981', fontSize: 12, fontWeight: '800' }}>✅ Photo Uploaded</Text>
            <Text style={{ color: '#94A3B8', fontSize: 10 }} numberOfLines={1}>
              {value}
            </Text>
          </View>
        </View>
      ) : value ? (
        <Text style={{ color: '#94A3B8', fontSize: 11 }}>Document attached: {value}</Text>
      ) : null}
    </View>
  );
};

const webUploadLabelStyle: React.CSSProperties = {
  display: 'block',
  backgroundColor: '#0F172A',
  border: '1px dashed #F59E0B',
  borderRadius: 10,
  padding: '10px 12px',
  textAlign: 'center',
  color: '#F59E0B',
  fontWeight: 800,
  fontSize: 12,
  cursor: 'pointer',
};

const styles = StyleSheet.create({
  wrap: { gap: 6, marginTop: 6 },
  label: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
  input: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFFFFF',
    fontSize: 13,
  },
  nativeHint: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: KAF_COLORS.gold,
    borderRadius: 8,
    padding: 8,
    alignItems: 'center',
  },
  err: { color: '#F87171', fontSize: 11, fontWeight: '700' },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#0F172A',
    padding: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#10B981',
  },
  thumb: { width: 52, height: 40, borderRadius: 6, backgroundColor: '#334155' },
});
