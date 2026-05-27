import React from 'react';
import { View, Text, TouchableOpacity, Modal, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ShinyBorderFrame } from '../chat/ShinyChatChrome';

const ITEMS = [
  { key: 'myProfile', label: 'My profile', icon: 'person-circle-outline', sub: 'Photo, banner, name' },
  { key: 'postSchedule', label: 'Post schedule', icon: 'time-outline', sub: 'Schedule to campus or DMs' },
  { key: 'users', label: 'Users', icon: 'people-outline', sub: 'Member directory' },
  { key: 'about', label: 'About Camchat', icon: 'information-circle-outline', sub: 'Mission & founder' },
];

export function CamChatHubMenuModal({ visible, isDark, onClose, onSelect }) {
  const insets = useSafeAreaInsets();
  const bg = isDark ? 'rgba(0,0,0,0.55)' : 'rgba(15,20,25,0.35)';
  const card = isDark ? '#0a0a0a' : '#ffffff';
  const border = isDark ? '#2F3336' : '#E6E9EB';
  const title = isDark ? '#F7F9F9' : '#0F1419';
  const sub = isDark ? '#8B98A5' : '#536471';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: bg }]} onPress={onClose}>
        <Pressable
          style={[styles.cardWrap, { marginTop: insets.top + 40, marginRight: 10 }]}
          onPress={(e) => e.stopPropagation()}
        >
          <ShinyBorderFrame isDark={isDark} borderRadius={14} borderWidth={1} style={{ alignSelf: 'stretch' }}>
            <View style={[styles.cardInner, { backgroundColor: card, borderColor: border }]}>
              <Text style={[styles.menuTitle, { color: title }]}>CamChat</Text>
              {ITEMS.map((it, i) => (
                <TouchableOpacity
                  key={it.key}
                  delayPressIn={0}
                  delayPressOut={0}
                  style={[
                    styles.row,
                    i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border } : null,
                  ]}
                  onPress={() => onSelect(it.key)}
                  activeOpacity={0.75}
                >
                  <View style={[styles.iconInner, { backgroundColor: isDark ? '#151515' : '#f1f5f9' }]}>
                    <Ionicons name={it.icon} size={20} color="#1d9bf0" />
                  </View>
                  <View style={styles.textCol}>
                    <Text style={[styles.label, { color: title }]}>{it.label}</Text>
                    <Text style={[styles.sub, { color: sub }]} numberOfLines={1}>
                      {it.sub}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={sub} />
                </TouchableOpacity>
              ))}
            </View>
          </ShinyBorderFrame>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  cardWrap: { alignSelf: 'flex-end', maxWidth: 268, width: '72%' },
  cardInner: { borderRadius: 12, overflow: 'hidden', paddingBottom: 4 },
  menuTitle: { fontSize: 14, fontWeight: '800', paddingHorizontal: 12, paddingTop: 8, paddingBottom: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  iconInner: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  textCol: { flex: 1, minWidth: 0 },
  label: { fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 11, marginTop: 1, lineHeight: 14 },
});
