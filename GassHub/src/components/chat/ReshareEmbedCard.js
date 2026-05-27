import React from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ShinyBorderFrame } from './ShinyChatChrome';

function attachmentSummaryLine(attachments) {
  const atts = Array.isArray(attachments) ? attachments : [];
  if (!atts.length) return '';
  const parts = [];
  for (const a of atts) {
    const mime = String(a?.mimeType || '');
    if (a?.type === 'poll') {
      parts.push('Poll');
      break;
    }
    if (a?.type === 'contact') parts.push('Contact');
    else if (a?.type === 'image' || mime.startsWith('image/')) parts.push('Photo');
    else if (a?.type === 'video' || mime.startsWith('video/')) parts.push('Video');
    else if (a?.kind === 'voiceNote' || mime.startsWith('audio/')) parts.push('Voice');
    else parts.push('File');
  }
  return [...new Set(parts)].join(' · ');
}

/** Nested “quote” body for a reshare — original author + content, wrapped in shiny border. */
export function ReshareEmbedCard({ embed, isDark, depth = 0, renderAttachments }) {
  if (!embed || typeof embed !== 'object' || depth > 1) return null;

  const photo = String(embed.profilePhotoUrl || '').trim();
  const name = String(embed.displayName || 'Member').trim() || 'Member';
  const handle = String(embed.handle || '').trim();
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const body = String(embed.text || '').trim();
  const summary = attachmentSummaryLine(embed.attachments);
  const firstImg = (Array.isArray(embed.attachments) ? embed.attachments : []).find((a) => {
    const m = String(a?.mimeType || '');
    return a?.type === 'image' || m.startsWith('image/');
  });
  const imgUrl = firstImg?.url ? String(firstImg.url).trim() : '';

  return (
    <ShinyBorderFrame isDark={isDark} borderRadius={12} borderWidth={1} style={styles.outer}>
      <View style={styles.inner}>
        <View style={styles.headerRow}>
          {photo ? (
            <Image source={{ uri: photo }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatarFallback, { backgroundColor: '#1d9bf0' }]}>
              <Text style={styles.avatarFallbackTxt}>{initials}</Text>
            </View>
          )}
          <View style={styles.headerText}>
            <Text style={[styles.name, { color: isDark ? '#F7F9F9' : '#0F1419' }]} numberOfLines={1}>
              {name}
            </Text>
            {handle ? (
              <Text style={[styles.handle, { color: isDark ? '#8B98A5' : '#536471' }]} numberOfLines={1}>
                @{handle}
              </Text>
            ) : null}
          </View>
        </View>

        {(embed.replySnippet || embed.replyToId) && (
          <View style={[styles.replyStrip, { borderLeftColor: '#1d9bf0' }]}>
            <Text style={[styles.replyLabel, { color: '#1d9bf0' }]} numberOfLines={1}>
              Replying to {embed.replyAuthorName || 'message'}
            </Text>
            <Text style={[styles.replyBody, { color: isDark ? '#8B98A5' : '#536471' }]} numberOfLines={2}>
              {embed.replySnippet || ''}
            </Text>
          </View>
        )}

        {body ? (
          <Text style={[styles.body, { color: isDark ? '#E7E9EA' : '#0F1419' }]} numberOfLines={8}>
            {body}
          </Text>
        ) : null}

        {typeof renderAttachments === 'function' ? (
          <View style={styles.embedMediaCol}>{renderAttachments(embed, depth)}</View>
        ) : imgUrl ? (
          <Image source={{ uri: imgUrl }} style={styles.previewImg} resizeMode="cover" />
        ) : summary ? (
          <View style={styles.mediaRow}>
            <Ionicons name="attach-outline" size={16} color={isDark ? '#8B98A5' : '#64748b'} />
            <Text style={[styles.mediaSummary, { color: isDark ? '#94a3b8' : '#64748b' }]} numberOfLines={1}>
              {summary}
            </Text>
          </View>
        ) : null}

        {embed.reshareEmbed && depth === 0 ? (
          <View style={styles.nestedWrap}>
            <ReshareEmbedCard embed={embed.reshareEmbed} isDark={isDark} depth={depth + 1} renderAttachments={renderAttachments} />
          </View>
        ) : null}
      </View>
    </ShinyBorderFrame>
  );
}

const styles = StyleSheet.create({
  outer: {
    marginTop: 6,
    marginBottom: 8,
    alignSelf: 'stretch',
  },
  inner: {
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  avatar: { width: 30, height: 30, borderRadius: 15 },
  avatarFallback: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  avatarFallbackTxt: { color: '#fff', fontWeight: '800', fontSize: 11 },
  headerText: { flex: 1, minWidth: 0 },
  name: { fontSize: 14, fontWeight: '800' },
  handle: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  replyStrip: {
    borderLeftWidth: 3,
    paddingLeft: 8,
    marginBottom: 8,
  },
  replyLabel: { fontSize: 11, fontWeight: '800' },
  replyBody: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  body: { fontSize: 14, lineHeight: 20, marginBottom: 6 },
  embedMediaCol: {
    marginTop: 4,
    alignSelf: 'stretch',
    gap: 6,
  },
  previewImg: {
    width: '100%',
    maxWidth: '100%',
    height: 140,
    borderRadius: 10,
    backgroundColor: '#111',
    marginTop: 4,
  },
  mediaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  mediaSummary: { fontSize: 12, fontWeight: '700', flex: 1 },
  nestedWrap: { marginTop: 8 },
});
