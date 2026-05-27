import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
  Easing,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: W, height: H } = Dimensions.get('window');

const MIN_HOLD_MS = 4200;
const MAX_WAIT_MS = 16000;
const POLL_MS = 120;

/**
 * Full-screen branded entry while chat data loads. Dismisses after data is ready + min hold,
 * or after max wait. Entrance / exit motion for a polished first paint.
 */
export default function CamChatEntrySplash({ dataReady, isDarkMode, onFinished }) {
  const insets = useSafeAreaInsets();
  const mountAt = useRef(Date.now());
  const [exiting, setExiting] = useState(false);
  const dismissed = useRef(false);

  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const ringScale = useRef(new Animated.Value(0.6)).current;
  const ringOpacity = useRef(new Animated.Value(0)).current;
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const titleTranslateY = useRef(new Animated.Value(24)).current;
  const titleScale = useRef(new Animated.Value(0.92)).current;
  const tagOpacity = useRef(new Animated.Value(0)).current;
  const tagTranslateY = useRef(new Animated.Value(16)).current;
  const accentLineWidth = useRef(new Animated.Value(0)).current;
  const footerOpacity = useRef(new Animated.Value(0)).current;
  const ringSpin = useRef(new Animated.Value(0)).current;

  const runExit = useCallback(() => {
    if (dismissed.current) return;
    dismissed.current = true;
    setExiting(true);
    Animated.parallel([
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 340,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(titleTranslateY, {
        toValue: -18,
        duration: 340,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(titleScale, {
        toValue: 1.04,
        duration: 340,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onFinished?.();
    });
  }, [overlayOpacity, titleTranslateY, titleScale, onFinished]);

  useEffect(() => {
    mountAt.current = Date.now();
    dismissed.current = false;

    Animated.sequence([
      Animated.parallel([
        Animated.timing(overlayOpacity, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacity, {
          toValue: 1,
          duration: 480,
          useNativeDriver: true,
        }),
        Animated.spring(ringScale, {
          toValue: 1,
          friction: 7,
          tension: 58,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.spring(titleScale, {
          toValue: 1,
          friction: 8,
          tension: 72,
          useNativeDriver: true,
        }),
        Animated.timing(titleOpacity, {
          toValue: 1,
          duration: 360,
          useNativeDriver: true,
        }),
        Animated.timing(titleTranslateY, {
          toValue: 0,
          duration: 400,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(tagOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(tagTranslateY, {
          toValue: 0,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(accentLineWidth, {
          toValue: 1,
          duration: 440,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(footerOpacity, {
          toValue: 1,
          duration: 340,
          delay: 90,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [overlayOpacity, ringOpacity, ringScale, titleOpacity, titleTranslateY, titleScale, tagOpacity, tagTranslateY, accentLineWidth, footerOpacity]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(ringSpin, {
        toValue: 1,
        duration: 3200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [ringSpin]);

  useEffect(() => {
    const id = setInterval(() => {
      if (dismissed.current || exiting) return;
      const elapsed = Date.now() - mountAt.current;
      const canLeave = (dataReady && elapsed >= MIN_HOLD_MS) || elapsed >= MAX_WAIT_MS;
      if (canLeave) {
        clearInterval(id);
        runExit();
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [dataReady, exiting, runExit]);

  const gradientColors = isDarkMode
    ? ['#060a12', '#0c1628', '#0a1424', '#070d18']
    : ['#f4f7ff', '#e8eefc', '#f0f4ff', '#fafbff'];

  const lineW = accentLineWidth.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.min(220, W * 0.55)],
  });

  const ringRotate = ringSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const traceGradientColors = isDarkMode
    ? ['rgba(255,255,255,0)', 'rgba(224,242,254,0.9)', 'rgba(147,197,253,0.45)', 'rgba(255,255,255,0)']
    : ['rgba(255,255,255,0)', 'rgba(255,255,255,0.98)', 'rgba(59,130,246,0.5)', 'rgba(255,255,255,0)'];

  return (
    <Animated.View
      style={[styles.absoluteFill, { opacity: overlayOpacity, paddingTop: insets.top }]}
      pointerEvents={exiting ? 'none' : 'auto'}
    >
      <LinearGradient colors={gradientColors} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />

      {/* Soft orbs */}
      <View style={[styles.orb, styles.orb1, isDarkMode ? styles.orb1Dark : styles.orb1Light]} pointerEvents="none" />
      <View style={[styles.orb, styles.orb2, isDarkMode ? styles.orb2Dark : styles.orb2Light]} pointerEvents="none" />

      <Animated.View
        style={[
          styles.ringWrap,
          {
            top: H * 0.26,
            opacity: ringOpacity,
            transform: [{ scale: ringScale }],
          },
        ]}
        pointerEvents="none"
      >
        <View style={[styles.ring, { borderColor: isDarkMode ? 'rgba(59,130,246,0.35)' : 'rgba(37,99,235,0.28)' }]} />
        <Animated.View style={[styles.ringSpinLayer, { transform: [{ rotate: ringRotate }] }]} pointerEvents="none">
          <LinearGradient
            colors={traceGradientColors}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.ringTrace}
          />
        </Animated.View>
      </Animated.View>

      <View style={styles.centerBlock}>
        <Animated.View
          style={{
            opacity: titleOpacity,
            transform: [{ translateY: titleTranslateY }, { scale: titleScale }],
            alignItems: 'center',
          }}
        >
          <View style={styles.brandRow}>
            <Text
              style={[styles.camPart, { color: isDarkMode ? 'rgba(248,250,252,0.92)' : '#1e293b' }]}
              allowFontScaling={false}
            >
              cam
            </Text>
            <Text
              style={[styles.chatPart, { color: isDarkMode ? '#60a5fa' : '#2563eb' }]}
              allowFontScaling={false}
            >
              CHAT
            </Text>
          </View>
        </Animated.View>

        <Animated.View style={{ opacity: tagOpacity, transform: [{ translateY: tagTranslateY }], alignItems: 'center' }}>
          <Text style={[styles.tagline, { color: isDarkMode ? 'rgba(226,232,240,0.88)' : '#475569' }]}>
            Next Gen of Students.
          </Text>
          <Animated.View
            style={[
              styles.accentBar,
              {
                width: lineW,
                backgroundColor: isDarkMode ? '#3b82f6' : '#2563eb',
              },
            ]}
          />
        </Animated.View>
      </View>

      <Animated.View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 16), opacity: footerOpacity },
        ]}
      >
        <ActivityIndicator size="small" color={isDarkMode ? '#94a3b8' : '#64748b'} />
        <Text style={[styles.footerTxt, { color: isDarkMode ? 'rgba(148,163,184,0.85)' : '#94a3b8' }]}>
          Preparing your conversation…
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  absoluteFill: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2000,
    justifyContent: 'space-between',
  },
  orb: {
    position: 'absolute',
    borderRadius: 999,
  },
  orb1: { width: W * 0.85, height: W * 0.85, top: -H * 0.08, right: -W * 0.25 },
  orb1Dark: { backgroundColor: 'rgba(59,130,246,0.08)' },
  orb1Light: { backgroundColor: 'rgba(37,99,235,0.07)' },
  orb2: { width: W * 0.65, height: W * 0.65, bottom: H * 0.12, left: -W * 0.2 },
  orb2Dark: { backgroundColor: 'rgba(56,189,248,0.06)' },
  orb2Light: { backgroundColor: 'rgba(59,130,246,0.06)' },
  ringWrap: {
    position: 'absolute',
    alignSelf: 'center',
    width: 168,
    height: 168,
  },
  ring: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 84,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
  },
  ringSpinLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
  },
  ringTrace: {
    marginTop: -1.5,
    width: 40,
    height: 3,
    borderRadius: 1.5,
  },
  centerBlock: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  camPart: {
    fontSize: 46,
    fontWeight: '200',
    fontStyle: 'italic',
    letterSpacing: 1,
  },
  chatPart: {
    fontSize: 46,
    fontWeight: '900',
    letterSpacing: -1.5,
    marginLeft: 2,
  },
  tagline: {
    marginTop: 18,
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
  accentBar: {
    height: 3,
    borderRadius: 2,
    marginTop: 14,
  },
  footer: {
    alignItems: 'center',
    gap: 10,
  },
  footerTxt: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
