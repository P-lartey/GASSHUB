import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Dimensions,
  StatusBar,
} from 'react-native';
import AnimatedLogoCard from './auth/AnimatedLogoCard';

const LOGO_SRC = require('../../assets/images/gasslogo_display.png');
const { width: W, height: H } = Dimensions.get('window');
const BLUE = '#1D9BF0';
const TAGLINE = 'Next Gen of Students.';

/**
 * Full-screen launch: black canvas, animated logo, ambient motion, brand + tagline.
 * When `active` becomes false, fades out (parent keeps mounted briefly to finish the animation).
 */
export default function AppLaunchSplash({ active }) {
  const [mounted, setMounted] = useState(true);
  const rootOpacity = useRef(new Animated.Value(1)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const ringSlow = useRef(new Animated.Value(0)).current;
  const ringFast = useRef(new Animated.Value(0)).current;
  const driftA = useRef(new Animated.Value(0)).current;
  const driftB = useRef(new Animated.Value(0)).current;
  const shimmer = useRef(new Animated.Value(0)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const taglineSlide = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    if (active) {
      rootOpacity.setValue(1);
      setMounted(true);
      return undefined;
    }
    Animated.timing(rootOpacity, {
      toValue: 0,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
    return undefined;
  }, [active, rootOpacity]);

  useEffect(() => {
    if (!mounted) return undefined;

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    const slow = Animated.loop(
      Animated.timing(ringSlow, {
        toValue: 1,
        duration: 24000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    slow.start();

    const fast = Animated.loop(
      Animated.timing(ringFast, {
        toValue: 1,
        duration: 11000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    fast.start();

    const dA = Animated.loop(
      Animated.sequence([
        Animated.timing(driftA, { toValue: 1, duration: 5200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(driftA, { toValue: 0, duration: 5200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    dA.start();

    const dB = Animated.loop(
      Animated.sequence([
        Animated.timing(driftB, { toValue: 1, duration: 6800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(driftB, { toValue: 0, duration: 6800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    dB.start();

    const sh = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(1000),
      ])
    );
    sh.start();

    Animated.parallel([
      Animated.timing(taglineOpacity, {
        toValue: 1,
        duration: 900,
        delay: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(taglineSlide, {
        toValue: 0,
        duration: 900,
        delay: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    return () => {
      pulseLoop.stop();
      slow.stop();
      fast.stop();
      dA.stop();
      dB.stop();
      sh.stop();
    };
  }, [mounted, pulse, ringSlow, ringFast, driftA, driftB, shimmer, taglineOpacity, taglineSlide]);

  const ringSlowRot = ringSlow.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const ringFastRot = ringFast.interpolate({ inputRange: [0, 1], outputRange: ['360deg', '0deg'] });
  const orbScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const orbOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.12, 0.26] });
  const driftAY = driftA.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });
  const driftAX = driftA.interpolate({ inputRange: [0, 1], outputRange: [0, 10] });
  const driftBY = driftB.interpolate({ inputRange: [0, 1], outputRange: [0, 14] });
  const driftBX = driftB.interpolate({ inputRange: [0, 1], outputRange: [0, -12] });
  const shimmerX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-W * 0.5, W * 0.5],
  });

  const dots = useMemo(() => {
    const rows = 7;
    const cols = 6;
    const out = [];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const opacity = 0.04 + ((r + c) % 3) * 0.02;
        const denom = Math.max(1, cols - 1);
        out.push(
          <View
            key={`d-${r}-${c}`}
            style={[
              styles.gridDot,
              {
                left: (c / denom) * (W - 40) + 20,
                top: (r / Math.max(1, rows - 1)) * (H * 0.34) + H * 0.1,
                opacity,
              },
            ]}
          />
        );
      }
    }
    return out;
  }, []);

  if (!mounted) return null;

  return (
    <Animated.View style={[styles.root, { opacity: rootOpacity }]} pointerEvents="auto">
      <StatusBar backgroundColor="#000000" barStyle="light-content" />
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {dots}
      </View>

      <Animated.View
        style={[
          styles.orb,
          styles.orbBlue,
          {
            opacity: orbOpacity,
            transform: [{ translateX: driftAX }, { translateY: driftAY }, { scale: orbScale }],
          },
        ]}
        pointerEvents="none"
      />
      <Animated.View
        style={[
          styles.orb,
          styles.orbTeal,
          {
            opacity: orbOpacity,
            transform: [{ translateX: driftBX }, { translateY: driftBY }, { scale: orbScale }],
          },
        ]}
        pointerEvents="none"
      />

      <View style={styles.centerBlock} pointerEvents="none">
        <View style={styles.logoCluster}>
          <Animated.View
            style={[
              styles.haloRing,
              styles.haloOuter,
              { transform: [{ rotate: ringSlowRot }] },
            ]}
          />
          <Animated.View
            style={[
              styles.haloRing,
              styles.haloInner,
              { transform: [{ rotate: ringFastRot }] },
            ]}
          />
          <View style={styles.logoCardSlot}>
            <AnimatedLogoCard size={108} radius={26} logoSource={LOGO_SRC} />
            <Animated.View
              style={[
                styles.shimmerSweep,
                {
                  transform: [{ translateX: shimmerX }, { rotate: '20deg' }],
                },
              ]}
            />
          </View>
        </View>
        <Text style={styles.brand}>GASSHUB</Text>
        <Animated.Text
          style={[
            styles.tagline,
            {
              opacity: taglineOpacity,
              transform: [{ translateY: taglineSlide }],
            },
          ]}
        >
          {TAGLINE}
        </Animated.Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    zIndex: 10000,
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridDot: {
    position: 'absolute',
    width: 3,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#ffffff',
  },
  orb: {
    position: 'absolute',
    width: W * 0.88,
    height: W * 0.88,
    borderRadius: (W * 0.88) / 2,
  },
  orbBlue: {
    top: H * 0.05,
    alignSelf: 'center',
    backgroundColor: BLUE,
  },
  orbTeal: {
    bottom: H * 0.02,
    alignSelf: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.5)',
  },
  centerBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  logoCluster: {
    width: 220,
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  haloRing: {
    position: 'absolute',
    borderWidth: 1.5,
    borderRadius: 999,
  },
  haloOuter: {
    width: 178,
    height: 178,
    borderColor: 'rgba(29,155,240,0.38)',
  },
  haloInner: {
    width: 198,
    height: 198,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  logoCardSlot: {
    position: 'relative',
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shimmerSweep: {
    position: 'absolute',
    width: 36,
    height: 140,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  brand: {
    marginTop: 18,
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 3,
  },
  tagline: {
    marginTop: 10,
    color: 'rgba(255,255,255,0.68)',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
});
