import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const BLUE = '#1D9BF0';

export default function AnimatedLogoCard({
  size = 92,
  radius = 22,
  logoSource,
}) {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, {
        toValue: 1,
        duration: 2200,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [t]);

  const rotate = useMemo(
    () =>
      t.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg'],
      }),
    [t]
  );

  const glowOpacity = useMemo(
    () =>
      t.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [0.55, 1, 0.55],
      }),
    [t]
  );

  const innerPad = 6;
  const innerBox = size - innerPad * 2;
  const logoPx = Math.max(40, Math.floor(innerBox * 0.72));

  return (
    <View style={[styles.host, { width: size, height: size, borderRadius: radius }]}>
      <Animated.View
        style={[
          styles.edgeGlowWrap,
          { borderRadius: radius, opacity: glowOpacity, transform: [{ rotate }] },
        ]}
        pointerEvents="none"
      >
        <LinearGradient
          colors={['transparent', BLUE, 'transparent', 'transparent']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={[styles.edgeGlow, { borderRadius: radius }]}
        />
      </Animated.View>

      <View style={[styles.inner, { borderRadius: Math.max(8, radius - 4), margin: innerPad, zIndex: 2 }]}>
        <View
          style={[
            styles.logoPlate,
            {
              borderRadius: Math.max(8, radius - 10),
              width: innerBox - 4,
              height: innerBox - 4,
            },
          ]}
        >
          <Image
            source={logoSource}
            style={{ width: logoPx, height: logoPx }}
            resizeMode="contain"
            accessibilityLabel="App logo"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    backgroundColor: '#0B0E13',
    borderWidth: 1,
    borderColor: 'rgba(29,155,240,0.22)',
    overflow: 'hidden',
  },
  edgeGlowWrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
  edgeGlow: {
    ...StyleSheet.absoluteFillObject,
  },
  inner: {
    flex: 1,
    backgroundColor: '#0F131A',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoPlate: {
    backgroundColor: '#F4FAFF',
    borderWidth: 1,
    borderColor: 'rgba(29,155,240,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});

