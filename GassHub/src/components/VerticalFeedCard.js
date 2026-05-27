import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import FeedDecorativeHeader from './FeedDecorativeHeader';

const REACTIONS = ['👍', '❤️', '🔥', '🎉', '👏'];

function buildInitialCounts(seed = 0) {
  return {
    '👍': seed + 2,
    '❤️': seed + 1,
    '🔥': seed,
    '🎉': Math.max(0, seed - 1),
    '👏': seed + 1,
  };
}

export default function VerticalFeedCard({
  isDarkMode,
  sectionLabel,
  headerText = '',
  title,
  description,
  imageUrl,
  metaLines = [],
  chips = [],
  badgeText = '',
  actionLabel = '',
  onAction,
  reactionSeed = 1,
}) {
  const [selectedReaction, setSelectedReaction] = useState(null);
  const [counts, setCounts] = useState(() => buildInitialCounts(reactionSeed));

  const toggleReaction = (emoji) => {
    setCounts((prev) => {
      const next = { ...prev };
      if (selectedReaction === emoji) {
        next[emoji] = Math.max(0, (next[emoji] || 0) - 1);
        return next;
      }
      if (selectedReaction) {
        next[selectedReaction] = Math.max(0, (next[selectedReaction] || 0) - 1);
      }
      next[emoji] = (next[emoji] || 0) + 1;
      return next;
    });
    setSelectedReaction((prev) => (prev === emoji ? null : emoji));
  };

  const resolvedImageUrl = useMemo(() => String(imageUrl ?? '').trim(), [imageUrl]);
  const [headerImageFailed, setHeaderImageFailed] = useState(false);

  useEffect(() => {
    setHeaderImageFailed(false);
  }, [resolvedImageUrl]);

  const showHeaderPhoto = Boolean(resolvedImageUrl) && !headerImageFailed;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: isDarkMode ? '#111827' : '#FFFFFF',
          borderColor: isDarkMode ? '#374151' : '#E2E8F0',
        },
      ]}
    >
      <View style={styles.headerWrap}>
        {showHeaderPhoto ? (
          <Image
            source={{ uri: resolvedImageUrl }}
            style={styles.headerImage}
            resizeMode="cover"
            onError={() => setHeaderImageFailed(true)}
          />
        ) : (
          <FeedDecorativeHeader sectionLabel={sectionLabel} headerText={headerText} height={170} />
        )}
      </View>

      <View style={styles.content}>
        {!!badgeText && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badgeText}</Text>
          </View>
        )}
        <Text style={[styles.title, { color: isDarkMode ? '#F8FAFC' : '#0F172A' }]}>{title}</Text>
        {!!description && (
          <Text style={[styles.description, { color: isDarkMode ? '#CBD5E1' : '#334155' }]}>{description}</Text>
        )}

        {chips.length > 0 && (
          <View style={styles.chipsRow}>
            {chips.slice(0, 5).map((chip, idx) => (
              <View
                key={`${chip}-${idx}`}
                style={[styles.chip, { backgroundColor: isDarkMode ? '#1F2937' : '#EFF6FF' }]}
              >
                <Text style={[styles.chipText, { color: isDarkMode ? '#E2E8F0' : '#1E3A8A' }]}>{chip}</Text>
              </View>
            ))}
          </View>
        )}

        {metaLines.map((line, idx) => (
          <Text key={`meta-${idx}`} style={[styles.meta, { color: isDarkMode ? '#94A3B8' : '#64748B' }]}>
            {line}
          </Text>
        ))}

        {!!actionLabel && (
          <TouchableOpacity style={styles.actionBtn} onPress={onAction}>
            <Text style={styles.actionText}>{actionLabel}</Text>
          </TouchableOpacity>
        )}

        <View style={styles.reactionRow}>
          {REACTIONS.map((emoji) => {
            const active = selectedReaction === emoji;
            return (
              <TouchableOpacity
                key={emoji}
                style={[
                  styles.reactionBtn,
                  {
                    backgroundColor: active ? '#DBEAFE' : isDarkMode ? '#1F2937' : '#F8FAFC',
                    borderColor: active ? '#60A5FA' : isDarkMode ? '#374151' : '#E2E8F0',
                  },
                ]}
                onPress={() => toggleReaction(emoji)}
              >
                <Text style={styles.reactionEmoji}>{emoji}</Text>
                <Text style={[styles.reactionCount, { color: isDarkMode ? '#E2E8F0' : '#334155' }]}>
                  {counts[emoji] || 0}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 18,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    elevation: 5,
  },
  headerWrap: {
    width: '100%',
    height: 170,
  },
  headerImage: {
    width: '100%',
    height: '100%',
  },
  content: {
    padding: 14,
    gap: 8,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: '#F59E0B',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 24,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  meta: {
    fontSize: 12,
  },
  actionBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#2563EB',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginTop: 4,
  },
  actionText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  reactionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  reactionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  reactionEmoji: {
    fontSize: 14,
  },
  reactionCount: {
    fontSize: 12,
    fontWeight: '700',
  },
});

