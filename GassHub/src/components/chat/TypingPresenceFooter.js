import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';

const CYCLE_MS = 2800;

/**
 * Subtle “peer is typing” row: label + three dots with a gentle wave motion.
 * When several people type on campus chat, cycles one name at a time with a short fade (not a list).
 */
export default function TypingPresenceFooter({ peers, isDark, compact }) {
  const d1 = useRef(new Animated.Value(0)).current;
  const d2 = useRef(new Animated.Value(0)).current;
  const d3 = useRef(new Animated.Value(0)).current;
  const labelOpacity = useRef(new Animated.Value(1)).current;

  const sorted = useMemo(() => {
    const list = Array.isArray(peers) ? [...peers] : [];
    list.sort((a, b) => String(a.uid).localeCompare(String(b.uid)));
    return list;
  }, [peers]);

  const [cursor, setCursor] = useState(0);

  const peerIdsKey = useMemo(
    () => (Array.isArray(peers) ? peers : []).map((p) => String(p.uid || '')).sort().join('|'),
    [peers]
  );

  useEffect(() => {
    setCursor(0);
  }, [peerIdsKey]);

  const sortedRef = useRef(sorted);
  sortedRef.current = sorted;

  useEffect(() => {
    if (sortedRef.current.length <= 1) return undefined;
    const id = setInterval(() => {
      setCursor((c) => {
        const n = sortedRef.current.length;
        if (!n) return 0;
        return (c + 1) % n;
      });
    }, CYCLE_MS);
    return () => clearInterval(id);
  }, [peerIdsKey]);

  useEffect(() => {
    if (!sorted.length) return;
    labelOpacity.setValue(0.25);
    Animated.timing(labelOpacity, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [cursor, sorted.length, labelOpacity]);

  useEffect(() => {
    if (!sorted.length) return undefined;
    const mk = (v, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, {
            toValue: 1,
            duration: 420,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(v, {
            toValue: 0,
            duration: 420,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ])
      );
    const a = mk(d1, 0);
    const b = mk(d2, 120);
    const c = mk(d3, 240);
    a.start();
    b.start();
    c.start();
    return () => {
      a.stop();
      b.stop();
      c.stop();
    };
  }, [sorted, d1, d2, d3]);

  if (!sorted.length) return null;

  const current = sorted[cursor % sorted.length];
  const label = `${current?.displayName || 'Someone'} is typing`;

  const y1 = d1.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const y2 = d2.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });
  const y3 = d3.interpolate({ inputRange: [0, 1], outputRange: [0, -5] });

  const fg = isDark ? '#8B98A5' : '#64748b';
  const dot = isDark ? '#60a5fa' : '#2563eb';

  return (
    <View
      style={[styles.row, compact && styles.rowCompact]}
      accessibilityLiveRegion="polite"
    >
      <Animated.Text
        style={[styles.label, { color: fg, opacity: labelOpacity }]}
        numberOfLines={1}
      >
        {label}
      </Animated.Text>
      <View style={styles.dots}>
        <Animated.View style={[styles.dot, { backgroundColor: dot, transform: [{ translateY: y1 }] }]} />
        <Animated.View style={[styles.dot, { backgroundColor: dot, transform: [{ translateY: y2 }] }]} />
        <Animated.View style={[styles.dot, { backgroundColor: dot, transform: [{ translateY: y3 }] }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  rowCompact: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  label: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    fontStyle: 'italic',
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    height: 18,
    paddingBottom: 2,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
