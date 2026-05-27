import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  Pressable,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

export default function InvitePrivateMessageModal({ visible, isDarkMode, onCancel, onSendWithMessage, busy = false }) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const border = isDarkMode ? '#38444d' : '#e2e8f0';
  const bg = isDarkMode ? '#16181C' : '#fff';
  const titleC = isDarkMode ? '#F7F9F9' : '#0F1419';
  const subtle = isDarkMode ? '#8B98A5' : '#536471';
  const accent = '#1d9bf0';

  useEffect(() => {
    if (visible) setText('');
  }, [visible]);

  const trimmed = text.trim();
  const canSend = trimmed.length > 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={busy ? undefined : onCancel}>
          <Pressable
            style={[styles.sheet, { backgroundColor: bg, borderColor: border, paddingBottom: insets.bottom + 16 }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.handleWrap}>
              <View style={[styles.handle, { backgroundColor: isDarkMode ? '#38444d' : '#CFD9DE' }]} />
            </View>
            <Text style={[styles.title, { color: titleC }]}>Say hello</Text>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Say hello"
              placeholderTextColor={subtle}
              multiline
              maxLength={2000}
              editable={!busy}
              style={[
                styles.input,
                { color: titleC, borderColor: border, backgroundColor: isDarkMode ? '#0a0a0a' : '#f8fafc' },
              ]}
            />
            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: accent, opacity: canSend && !busy ? 1 : 0.45 }]}
              onPress={() => canSend && !busy && onSendWithMessage(trimmed)}
              disabled={!canSend || busy}
              activeOpacity={0.85}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="send-outline" size={18} color="#fff" style={{ marginRight: 8 }} />
                  <Text style={styles.primaryTxt}>Send</Text>
                </>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelWrap} onPress={onCancel} disabled={busy}>
              <Text style={[styles.cancelTxt, { color: subtle }]}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  handleWrap: { alignItems: 'center', marginBottom: 12 },
  handle: { width: 40, height: 4, borderRadius: 2 },
  title: { fontSize: 20, fontWeight: '800', marginBottom: 12 },
  input: {
    minHeight: 100,
    maxHeight: 160,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    marginBottom: 6,
  },
  primaryTxt: { color: '#fff', fontWeight: '800', fontSize: 16 },
  cancelWrap: { paddingVertical: 10, alignItems: 'center' },
  cancelTxt: { fontSize: 14, fontWeight: '600' },
});
