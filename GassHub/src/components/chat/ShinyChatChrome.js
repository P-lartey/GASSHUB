import React, { useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet, Animated, Easing, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const HAIRLINE = StyleSheet.hairlineWidth;

function useLoopingAnim(durationMs) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration: durationMs,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => {
      loop.stop();
      v.setValue(0);
    };
  }, [durationMs, v]);
  return v;
}

/** Bottom separator between chat rows — same thickness as hairline, sweep left → right. */
export function ShinyChatHairline({ isDark, style }) {
  const t = useLoopingAnim(3200);
  const base = isDark ? '#2F3336' : '#E6E9EB';
  const sweepW = 72;
  const span = Dimensions.get('window').width + sweepW * 2;
  const tx = t.interpolate({ inputRange: [0, 1], outputRange: [-sweepW, span] });

  return (
    <View style={[{ height: HAIRLINE, width: '100%', overflow: 'hidden', backgroundColor: base }, style]}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: sweepW,
          transform: [{ translateX: tx }],
        }}
      >
        <LinearGradient
          colors={
            isDark
              ? ['transparent', 'rgba(125,211,252,0.55)', 'rgba(224,242,254,0.95)', 'rgba(125,211,252,0.55)', 'transparent']
              : ['transparent', 'rgba(14,165,233,0.35)', 'rgba(255,255,255,0.95)', 'rgba(14,165,233,0.35)', 'transparent']
          }
          locations={[0, 0.35, 0.5, 0.65, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

/** Vertical 3px rail (thread / reply accent) — sweep top → bottom. */
export function ShinyVerticalRail({ isDark, style }) {
  const t = useLoopingAnim(2800);
  const base = isDark ? '#38444d' : '#CFD9DE';
  const sweepH = 56;
  const ty = t.interpolate({ inputRange: [0, 1], outputRange: [-sweepH, 520] });

  return (
    <View style={[{ width: 3, borderRadius: 2, overflow: 'hidden', backgroundColor: base }, style]}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: sweepH,
          transform: [{ translateY: ty }],
        }}
      >
        <LinearGradient
          colors={
            isDark
              ? ['transparent', 'rgba(56,189,248,0.45)', 'rgba(240,249,255,0.92)', 'rgba(56,189,248,0.45)', 'transparent']
              : ['transparent', 'rgba(2,132,199,0.4)', 'rgba(255,255,255,0.95)', 'rgba(2,132,199,0.4)', 'transparent']
          }
          locations={[0, 0.38, 0.5, 0.62, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

/** 1px “Cursor-style” animated ring; inner solid fill matches chat screen bg. */
export function ShinyBorderFrame({
  isDark,
  borderRadius = 10,
  borderWidth = 1,
  innerBackgroundColor,
  style,
  innerStyle,
  children,
}) {
  const spin = useLoopingAnim(4200);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const bg = innerBackgroundColor ?? (isDark ? '#000000' : '#FFFFFF');
  const innerR = Math.max(0, borderRadius - borderWidth);
  const { width: winW, height: winH } = Dimensions.get('window');
  const spinSize = useMemo(() => Math.ceil(Math.max(winW, winH) * 1.35), [winW, winH]);
  const spinHalf = spinSize / 2;

  return (
    <View style={[style, { borderRadius, padding: borderWidth, overflow: 'hidden' }]}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: spinSize,
          height: spinSize,
          left: '50%',
          top: '50%',
          marginLeft: -spinHalf,
          marginTop: -spinHalf,
          transform: [{ rotate }],
        }}
      >
        <LinearGradient
          colors={
            isDark
              ? ['#0f172a', '#0369a1', '#38bdf8', '#e0f2fe', '#38bdf8', '#0369a1', '#0f172a']
              : ['#e0f2fe', '#7dd3fc', '#0ea5e9', '#ffffff', '#0ea5e9', '#7dd3fc', '#e0f2fe']
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <View style={[{ borderRadius: innerR, backgroundColor: bg, overflow: 'hidden' }, innerStyle]}>{children}</View>
    </View>
  );
}

/** Pill-shaped frame — inner fill stays the branded translucent blue. */
export function ShinyPillBorderFrame({ isDark, borderRadius = 12, borderWidth = 1, style, innerStyle, children }) {
  return (
    <ShinyBorderFrame
      isDark={isDark}
      borderRadius={borderRadius}
      borderWidth={borderWidth}
      innerBackgroundColor="rgba(29,155,240,0.18)"
      style={style}
      innerStyle={innerStyle}
    >
      {children}
    </ShinyBorderFrame>
  );
}
