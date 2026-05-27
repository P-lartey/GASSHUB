import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

/** Small “cam / CHAT” wordmark for banner overlays (matches header styling). */
export function CamChatMiniBrand({ isDark }) {
  return (
    <View style={styles.row} pointerEvents="none">
      <Text style={[styles.cam, { color: isDark ? 'rgba(248,250,252,0.92)' : '#1e293b' }]} allowFontScaling={false}>
        cam
      </Text>
      <Text style={[styles.chat, { color: isDark ? '#60a5fa' : '#2563eb' }]} allowFontScaling={false}>
        CHAT
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline' },
  cam: { fontSize: 11, fontWeight: '800', letterSpacing: 0.2 },
  chat: { fontSize: 11, fontWeight: '900', letterSpacing: 0.4, marginLeft: 1 },
});
