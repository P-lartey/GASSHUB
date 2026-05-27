import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';
import { CAM_CHAT_ABOUT } from '../constants/camChatCollections';
import { ShinyBorderFrame } from '../components/chat/ShinyChatChrome';

const ABOUT_DOC = 'global';

const TEAM_AVATAR_SIZE = 72;
const TEAM_RING_BORDER = 1;
const TEAM_OUTER_SIZE = TEAM_AVATAR_SIZE + 2 * TEAM_RING_BORDER;

/** Accept common Firestore / CMS field variants and trim; keep only plausible HTTP(S) URLs. */
function normalizeImageUrl(raw) {
  if (raw == null) return '';
  const s = String(raw).trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

function pickFounderPhotoUrl(data) {
  if (!data || typeof data !== 'object') return '';
  const keys = ['founderPhotoUrl', 'founderPhoto', 'founderImageUrl', 'founder_image_url', 'founderPhotoURL'];
  for (const k of keys) {
    const u = normalizeImageUrl(data[k]);
    if (u) return u;
  }
  return '';
}

function normalizeTeamMembers(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((m, idx) => {
      const id = String(m?.id || '').trim() || `idx_${idx}`;
      const photoUrl = normalizeImageUrl(m?.photoUrl || m?.photoURL || m?.imageUrl || m?.photo);
      return {
        id,
        name: String(m?.name || '').trim(),
        role: String(m?.role || '').trim(),
        bio: String(m?.bio || '').trim(),
        photoUrl,
        sortOrder: Number.isFinite(Number(m?.sortOrder)) ? Number(m.sortOrder) : idx,
      };
    })
    .filter((m) => m.name || m.role || m.bio || m.photoUrl)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export default function CamChatAboutManagedScreen({ isDark, onBack }) {
  const insets = useSafeAreaInsets();
  const [d, setD] = useState(null);
  const [founderImgNonce, setFounderImgNonce] = useState(0);
  const [failedFounderUrl, setFailedFounderUrl] = useState(null);
  const bg = isDark ? '#000' : '#fff';
  const title = isDark ? '#F7F9F9' : '#0F1419';
  const subtle = isDark ? '#8B98A5' : '#536471';

  useEffect(() => {
    const ref = doc(db, CAM_CHAT_ABOUT, ABOUT_DOC);
    const unsub = onSnapshot(ref, (snap) => {
      setD(snap.exists() ? snap.data() : {});
    });
    return () => unsub();
  }, []);

  const founderPhoto = useMemo(() => pickFounderPhotoUrl(d || {}), [d]);
  const teamMembers = useMemo(() => normalizeTeamMembers(d?.teamMembers), [d?.teamMembers]);

  useEffect(() => {
    setFounderImgNonce((n) => n + 1);
    setFailedFounderUrl(null);
  }, [founderPhoto]);

  const showFounderPlaceholder = !founderPhoto || failedFounderUrl === founderPhoto;

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={title} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: title }]}>About Camchat</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}>
        <ShinyBorderFrame isDark={isDark} borderRadius={14} borderWidth={1} style={{ marginBottom: 14 }}>
          <View style={[styles.block, { backgroundColor: isDark ? '#0a0a0a' : '#f8fafc' }]}>
            <Text style={[styles.h, { color: title }]}>Mission</Text>
            <Text style={[styles.p, { color: subtle }]}>
              {d?.mission ||
                'Your team can set this from the admin portal: CEO Manage → camChat → About management, then Save About page.'}
            </Text>
          </View>
        </ShinyBorderFrame>
        <ShinyBorderFrame isDark={isDark} borderRadius={14} borderWidth={1} style={{ marginBottom: 14 }}>
          <View style={[styles.block, { backgroundColor: isDark ? '#0a0a0a' : '#f8fafc' }]}>
            <Text style={[styles.h, { color: title }]}>Vision</Text>
            <Text style={[styles.p, { color: subtle }]}>{d?.vision || '—'}</Text>
          </View>
        </ShinyBorderFrame>

        <Text style={[styles.section, { color: title }]}>Founder</Text>
        <ShinyBorderFrame isDark={isDark} borderRadius={16} borderWidth={1}>
          <View style={[styles.founder, { backgroundColor: isDark ? '#0a0a0a' : '#fff' }]}>
            <ShinyBorderFrame isDark={isDark} borderRadius={999} borderWidth={2} style={{ alignSelf: 'center', padding: 3 }}>
              {showFounderPlaceholder ? (
                <View style={[styles.fPhoto, { backgroundColor: '#1d9bf0', alignItems: 'center', justifyContent: 'center' }]}>
                  <Ionicons name="person" size={40} color="#fff" />
                </View>
              ) : (
                <Image
                  key={`founder-${founderImgNonce}`}
                  source={{ uri: founderPhoto }}
                  style={styles.fPhoto}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                  transition={200}
                  accessibilityLabel="Founder photo"
                  onError={() => setFailedFounderUrl(founderPhoto)}
                />
              )}
            </ShinyBorderFrame>
            <Text style={[styles.fn, { color: title }]}>{d?.founderName || '—'}</Text>
            <Text style={[styles.ft, { color: subtle }]}>{d?.founderTitle || ''}</Text>
            <Text style={[styles.p, { color: subtle, marginTop: 10 }]}>{d?.founderBio || ''}</Text>
          </View>
        </ShinyBorderFrame>

        {teamMembers.length > 0 ? (
          <>
            <Text style={[styles.section, { color: title }]}>Team</Text>
            {teamMembers.map((m) => {
              const photo = String(m.photoUrl || '').trim();
              return (
                <ShinyBorderFrame key={m.id} isDark={isDark} borderRadius={16} borderWidth={1} style={{ marginBottom: 14 }}>
                  <View style={[styles.memberCard, { backgroundColor: isDark ? '#0a0a0a' : '#fff' }]}>
                    <View style={styles.teamAvatarRingMargin}>
                      <ShinyBorderFrame
                        isDark={isDark}
                        borderRadius={TEAM_OUTER_SIZE / 2}
                        borderWidth={TEAM_RING_BORDER}
                        innerBackgroundColor={isDark ? '#0a0a0a' : '#fff'}
                        style={styles.teamAvatarRing}
                        innerStyle={styles.teamAvatarRingInner}
                      >
                        {photo ? (
                          <View style={styles.teamAvatarClip}>
                            <Image
                              source={{ uri: photo }}
                              style={styles.teamAvatarImg}
                              contentFit="cover"
                              cachePolicy="memory-disk"
                              transition={200}
                              accessibilityLabel={m.name ? `${m.name} photo` : 'Team member photo'}
                            />
                          </View>
                        ) : (
                          <View style={[styles.teamAvatarClip, { alignItems: 'center', justifyContent: 'center' }]}>
                            <Ionicons name="person" size={32} color="#fff" />
                          </View>
                        )}
                      </ShinyBorderFrame>
                    </View>
                    <View style={styles.memberTextCol}>
                      <Text style={[styles.memberName, { color: title }]} numberOfLines={2}>
                        {m.name || 'Member'}
                      </Text>
                      {!!m.role && (
                        <Text style={[styles.memberRole, { color: subtle }]} numberOfLines={2}>
                          {m.role}
                        </Text>
                      )}
                      {!!m.bio && (
                        <Text style={[styles.p, { color: subtle, marginTop: 8 }]}>{m.bio}</Text>
                      )}
                    </View>
                  </View>
                </ShinyBorderFrame>
              );
            })}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  block: { padding: 14, borderRadius: 12 },
  h: { fontSize: 15, fontWeight: '900', marginBottom: 8 },
  p: { fontSize: 14, lineHeight: 21 },
  section: { fontSize: 16, fontWeight: '900', marginBottom: 10, marginTop: 6 },
  founder: { padding: 16, borderRadius: 14, alignItems: 'center' },
  fPhoto: { width: 108, height: 108, borderRadius: 54 },
  fn: { fontSize: 20, fontWeight: '900', marginTop: 12 },
  ft: { fontSize: 14, marginTop: 4 },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 14,
  },
  /** Margin outside the ring so `ShinyBorderFrame` stays a perfect square (margin inside widened the pill). */
  teamAvatarRingMargin: {
    marginRight: 14,
  },
  teamAvatarRing: {
    alignSelf: 'flex-start',
    width: TEAM_OUTER_SIZE,
    height: TEAM_OUTER_SIZE,
  },
  teamAvatarRingInner: {
    width: TEAM_AVATAR_SIZE,
    height: TEAM_AVATAR_SIZE,
    borderRadius: TEAM_AVATAR_SIZE / 2,
    overflow: 'hidden',
  },
  teamAvatarClip: {
    width: TEAM_AVATAR_SIZE,
    height: TEAM_AVATAR_SIZE,
    borderRadius: TEAM_AVATAR_SIZE / 2,
    overflow: 'hidden',
    backgroundColor: '#1d9bf0',
  },
  teamAvatarImg: { width: '100%', height: '100%' },
  memberTextCol: { flex: 1, minWidth: 0 },
  memberName: { fontSize: 17, fontWeight: '900' },
  memberRole: { fontSize: 13, fontWeight: '700', marginTop: 4 },
});
