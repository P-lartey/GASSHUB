import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const BAR_COUNT = 28;
const RED = '#EF4444';

function formatMs(totalMs) {
  const s = Math.floor(totalMs / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

/**
 * WhatsApp-inspired recording chrome: timer, decorative waveform, trash, stop.
 */
export default function VoiceRecordingDock({ isDark, onDelete, onStop }) {
  const started = useRef(Date.now());
  const [elapsedMs, setElapsedMs] = useState(0);
  const bars = useRef(Array.from({ length: BAR_COUNT }, () => new Animated.Value(0.35))).current;
  const loopsRef = useRef([]);

  useEffect(() => {
    started.current = Date.now();
    const id = setInterval(() => setElapsedMs(Date.now() - started.current), 200);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    loopsRef.current.forEach((l) => l?.stop?.());
    loopsRef.current = bars.map((v, i) => {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(v, {
            toValue: 0.15 + ((i * 17) % 7) * 0.08,
            duration: 220 + (i % 5) * 40,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(v, {
            toValue: 0.55 + ((i * 11) % 5) * 0.07,
            duration: 240 + (i % 4) * 45,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );
      loop.start();
      return loop;
    });
    return () => {
      loopsRef.current.forEach((l) => l?.stop?.());
    };
  }, [bars]);

  const bg = isDark ? '#202328' : '#E8EAED';
  const fg = isDark ? '#F7F9F9' : '#0F1419';
  const sub = isDark ? '#8B98A5' : '#536471';
  const barBg = isDark ? 'rgba(148,163,184,0.35)' : 'rgba(15,23,42,0.22)';

  return (
    <View style={[styles.wrap, { backgroundColor: bg }]}>
      <View style={styles.topRow}>
        <Text style={[styles.timer, { color: fg }]}>{formatMs(elapsedMs)}</Text>
        <View style={styles.waveRow}>
          {bars.map((anim, i) => (
            <Animated.View
              key={i}
              style={[
                styles.bar,
                { backgroundColor: barBg, transform: [{ scaleY: anim }], height: 22 },
              ]}
            />
          ))}
        </View>
        <View style={styles.speedPlaceholder}>
          <Text style={[styles.speedTxt, { color: sub }]}>●</Text>
        </View>
      </View>

      <View style={styles.bottomRow}>
        <TouchableOpacity onPress={onDelete} style={styles.iconHit} accessibilityLabel="Discard recording">
          <Ionicons name="trash-outline" size={26} color={fg} />
        </TouchableOpacity>

        <TouchableOpacity onPress={onStop} style={styles.stopFab} accessibilityLabel="Stop and attach">
          <View style={styles.stopInner}>
            <View style={styles.stopSquare} />
          </View>
        </TouchableOpacity>

        <View style={styles.iconHit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginHorizontal: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  timer: {
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    minWidth: 44,
  },
  waveRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 28,
    overflow: 'hidden',
    gap: 2,
  },
  bar: {
    flex: 1,
    borderRadius: 2,
    maxWidth: 4,
  },
  speedPlaceholder: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedTxt: {
    fontSize: 10,
    opacity: 0.45,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  iconHit: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopFab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: RED,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
  stopInner: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopSquare: {
    width: 14,
    height: 14,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
});
