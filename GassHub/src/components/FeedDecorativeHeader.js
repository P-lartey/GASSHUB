import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';

const SECTION_COLORS = {
  INTERNSHIP: ['#2563EB', '#1E3A8A'],
  JOBS: ['#0F766E', '#134E4A'],
  'SKILL DEVELOPMENT': ['#7C3AED', '#4C1D95'],
  RESUME: ['#EA580C', '#7C2D12'],
  ANNOUNCEMENT: ['#DC2626', '#7F1D1D'],
};

/**
 * Same gradient + title header used on internship/job feed cards when no image is set.
 */
export default function FeedDecorativeHeader({
  sectionLabel,
  headerText = '',
  height = 170,
  compact = false,
}) {
  const decorativeColors = useMemo(() => {
    return SECTION_COLORS[sectionLabel] || ['#334155', '#0F172A'];
  }, [sectionLabel]);

  const resolvedHeaderText = useMemo(() => {
    const raw = String(headerText || sectionLabel || '').trim();
    if (!raw) return '';
    const upper = raw.toUpperCase();
    const maxLen = compact ? 36 : 48;
    return upper.length > maxLen ? `${upper.slice(0, maxLen)}…` : upper;
  }, [headerText, sectionLabel, compact]);

  return (
    <View style={[styles.wrap, { height }]}>
      <View style={[styles.decorativeHeader, { backgroundColor: decorativeColors[0] }]}>
        <View style={[styles.decorativeBlob, { backgroundColor: decorativeColors[1], top: -26, right: -18 }]} />
        <View
          style={[styles.decorativeBlob, { backgroundColor: 'rgba(255,255,255,0.12)', bottom: -34, left: -22 }]}
        />
        <Text
          style={[styles.decorativeText, compact && styles.decorativeTextCompact]}
          numberOfLines={compact ? 2 : 3}
        >
          {resolvedHeaderText}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    overflow: 'hidden',
  },
  decorativeHeader: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  decorativeBlob: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  decorativeText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 1,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  decorativeTextCompact: {
    fontSize: 15,
    letterSpacing: 0.6,
    lineHeight: 20,
    paddingHorizontal: 12,
  },
});
