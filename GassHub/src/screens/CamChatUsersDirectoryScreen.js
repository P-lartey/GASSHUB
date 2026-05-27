import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Image, Alert, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { collection, collectionGroup, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';
import { CAM_CHAT_PUBLIC_PROFILES } from '../constants/camChatCollections';
import { CAM_CHAT_USER_MIRROR_COLLECTION, syncCamChatPublicProfile } from '../services/camChatPublicProfile';
import { ShinyBorderFrame } from '../components/chat/ShinyChatChrome';
import { usePrivateDmRoster } from '../hooks/usePrivateDmRoster';
import { buildProfilePayload, sendPrivateDmTextToPeer } from '../hooks/usePrivateDm';
import InvitePrivateMessageModal from '../components/chat/InvitePrivateMessageModal';

const PUBLIC_LIMIT = 800;
/** Approximate row height (card + margins) for scroll-to-member. */
const EST_USER_ROW_OFFSET = 252;

function mergeDirectoryRows(pubMap, mirMap) {
  const out = new Map();
  mirMap.forEach((v, id) => {
    out.set(id, { ...v, id });
  });
  pubMap.forEach((v, id) => {
    const prev = out.get(id) || {};
    const pStats = v.stats && typeof v.stats === 'object' ? v.stats : {};
    const prevStats = prev.stats && typeof prev.stats === 'object' ? prev.stats : {};
    out.set(id, {
      ...prev,
      ...v,
      id,
      stats: { ...prevStats, ...pStats },
      profilePhotoUrl: String(v.profilePhotoUrl || prev.profilePhotoUrl || '').trim(),
      camChatBannerUrl: String(v.camChatBannerUrl || prev.camChatBannerUrl || '').trim(),
      displayName: String(v.displayName || prev.displayName || '').trim() || 'Member',
      handle: String(v.handle || prev.handle || '').trim(),
      programLabel: String(v.programLabel || prev.programLabel || '').trim(),
    });
  });
  const list = Array.from(out.values());
  list.sort((a, b) => String(a.displayName || '').localeCompare(String(b.displayName || '')));
  return list;
}

export default function CamChatUsersDirectoryScreen({ isDark, onBack, currentUser, userDetails, focusUserId }) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState([]);
  const pubRef = useRef(new Map());
  const mirRef = useRef(new Map());
  const listRef = useRef(null);
  const headerHeightRef = useRef(96);
  const [inviteModalItem, setInviteModalItem] = useState(null);
  const [inviteModalBusy, setInviteModalBusy] = useState(false);

  const rosterSelfForMirror = useMemo(() => {
    if (!currentUser || !userDetails) return null;
    const p = buildProfilePayload(userDetails, currentUser);
    return {
      displayName: p.displayName,
      handle: p.handle,
      profilePhotoUrl: p.profilePhotoUrl,
      programLabel: p.programLabel,
    };
  }, [currentUser, userDetails]);

  const { addPeer } = usePrivateDmRoster(currentUser?.uid || null, rosterSelfForMirror);

  const flush = useCallback(() => {
    setRows(mergeDirectoryRows(pubRef.current, mirRef.current));
  }, []);

  /** Re-publish this device’s row when opening Users (helps if a prior sync failed or rules were updated). */
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) return undefined;
    let cancelled = false;
    (async () => {
      try {
        if (userDetails && String(userDetails.uid || '') === uid) {
          const em = String(userDetails.email || currentUser.email || '').trim();
          const handle = em.includes('@') ? em.split('@')[0].toLowerCase() : 'member';
          await syncCamChatPublicProfile(uid, {
            ...userDetails,
            displayName: userDetails.name,
            handle,
            programLabel: userDetails.departmentName || userDetails.programName || '',
          });
        } else {
          const em = String(currentUser.email || '').trim();
          const handle = em.includes('@') ? em.split('@')[0].toLowerCase() : 'member';
          const nm = String(currentUser.displayName || '').trim() || handle || 'Member';
          await syncCamChatPublicProfile(uid, {
            uid,
            email: em,
            name: nm,
            displayName: nm,
            handle,
            profilePhotoUrl: String(currentUser.photoURL || '').trim(),
            departmentName: '',
            programName: '',
          });
        }
      } catch (e) {
        if (!cancelled) console.warn('CamChatUsersDirectory self-sync', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser, userDetails]);

  useEffect(() => {
    const qPub = query(collection(db, CAM_CHAT_PUBLIC_PROFILES), limit(PUBLIC_LIMIT));
    const unsubPub = onSnapshot(
      qPub,
      (snap) => {
        const m = new Map();
        snap.forEach((d) => m.set(d.id, { id: d.id, ...d.data() }));
        pubRef.current = m;
        flush();
      },
      (err) => console.warn('CamChatUsersDirectory camChatPublicProfiles', err)
    );

    const qMir = query(collectionGroup(db, CAM_CHAT_USER_MIRROR_COLLECTION));
    const unsubMir = onSnapshot(
      qMir,
      (snap) => {
        const m = new Map();
        snap.forEach((d) => {
          const data = d.data() || {};
          const parentUid = d.ref.parent?.parent?.id;
          const uid = String(data.uid || parentUid || '').trim();
          if (!uid) return;
          m.set(uid, { id: uid, ...data, uid });
        });
        mirRef.current = m;
        flush();
      },
      (err) => console.warn('CamChatUsersDirectory mirrorRow', err)
    );

    return () => {
      unsubPub();
      unsubMir();
    };
  }, [flush]);

  const fid = String(focusUserId || '').trim();
  useEffect(() => {
    if (!fid || !rows.length) return undefined;
    const idx = rows.findIndex((r) => r.id === fid);
    if (idx < 0) return undefined;
    const run = () => {
      const headerPad = headerHeightRef.current || 96;
      const offset = Math.max(0, headerPad + idx * EST_USER_ROW_OFFSET - 24);
      listRef.current?.scrollToOffset({ offset, animated: true });
    };
    const t = setTimeout(run, 420);
    return () => clearTimeout(t);
  }, [fid, rows]);

  const openInviteModal = useCallback(
    (item) => {
      const peerUid = String(item?.id || '').trim();
      if (!peerUid || !currentUser?.uid || peerUid === currentUser.uid) return;
      if (!userDetails) {
        Alert.alert('Profile', 'Complete your profile to send invites.');
        return;
      }
      setInviteModalItem(item);
    },
    [currentUser?.uid, userDetails]
  );

  const closeInviteModal = useCallback(() => {
    if (inviteModalBusy) return;
    setInviteModalItem(null);
  }, [inviteModalBusy]);

  const handleDirectorySendMessage = useCallback(
    async (text) => {
      const item = inviteModalItem;
      if (!item || !currentUser || !userDetails) return;
      const peerUid = String(item.id || '').trim();
      setInviteModalBusy(true);
      try {
        await addPeer({
          peerUid,
          displayName: item.displayName,
          handle: item.handle,
          profilePhotoUrl: item.profilePhotoUrl,
          programLabel: item.programLabel,
        });
        await sendPrivateDmTextToPeer({
          peerUid,
          authUser: currentUser,
          userDetails,
          text,
        });
        Alert.alert('Sent');
        setInviteModalItem(null);
      } catch (e) {
        Alert.alert('Invite', e?.message || 'Try again');
      } finally {
        setInviteModalBusy(false);
      }
    },
    [inviteModalItem, addPeer, currentUser, userDetails]
  );

  const bg = isDark ? '#000' : '#fff';
  const title = isDark ? '#F7F9F9' : '#0F1419';
  const subtle = isDark ? '#8B98A5' : '#536471';
  const border = isDark ? '#2F3336' : '#E6E9EB';
  const accent = '#1d9bf0';

  const listHeader = (
    <View
      onLayout={(e) => {
        headerHeightRef.current = e.nativeEvent.layout.height;
      }}
      style={[styles.friendsBanner, { borderBottomColor: border, backgroundColor: isDark ? '#050505' : '#f8fafc' }]}
    >
      <Text style={[styles.friendsTitle, { color: title }]}>Make amazing friends across the globe</Text>
    </View>
  );

  const renderItem = ({ item }) => {
    const st = item.stats || {};
    const photo = String(item.profilePhotoUrl || '').trim();
    const banner = String(item.camChatBannerUrl || '').trim();
    const myUid = String(currentUser?.uid || '').trim();
    const isSelf = myUid && item.id === myUid;
    const isFocused = fid && item.id === fid;
    const busy = inviteModalBusy && inviteModalItem?.id === item.id;

    return (
      <View style={{ marginHorizontal: 12, marginBottom: 14 }}>
        <View
          style={[
            styles.focusRing,
            isFocused ? { borderColor: accent, borderWidth: 2 } : { borderColor: 'transparent', borderWidth: 2 },
          ]}
        >
          <ShinyBorderFrame isDark={isDark} borderRadius={16} borderWidth={1}>
            <View style={[styles.card, { backgroundColor: isDark ? '#0a0a0a' : '#fff' }]}>
              <View style={styles.banner}>
                {banner ? (
                  <Image source={{ uri: banner }} style={StyleSheet.absoluteFill} />
                ) : (
                  <View style={[StyleSheet.absoluteFill, { backgroundColor: '#2563eb' }]} />
                )}
              </View>
              <View style={styles.avatarRow}>
                <ShinyBorderFrame isDark={isDark} borderRadius={999} borderWidth={2} style={{ padding: 2 }}>
                  {photo ? (
                    <Image source={{ uri: photo }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, { backgroundColor: '#1d9bf0', alignItems: 'center', justifyContent: 'center' }]}>
                      <Ionicons name="person" size={28} color="#fff" />
                    </View>
                  )}
                </ShinyBorderFrame>
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={[styles.name, { color: title }]} numberOfLines={1}>
                    {item.displayName || 'Member'}
                  </Text>
                  {item.handle ? (
                    <Text style={[styles.handle, { color: subtle }]} numberOfLines={1}>
                      @{item.handle}
                    </Text>
                  ) : null}
                </View>
              </View>
              <View style={styles.metrics}>
                <Text style={[styles.m, { color: subtle, marginRight: 12 }]}>Posts {Number(st.postsCount) || 0}</Text>
                <Text style={[styles.m, { color: subtle, marginRight: 12 }]}>Likes {Number(st.likesReceived) || 0}</Text>
                <Text style={[styles.m, { color: subtle, marginRight: 12 }]}>Invites {Number(st.inviteTapsReceived) || 0}</Text>
              </View>
              {!isSelf && currentUser?.uid ? (
                <View style={[styles.inviteRow, { borderTopColor: border }]}>
                  <TouchableOpacity
                    style={[
                      styles.inviteBtn,
                      { borderColor: accent, backgroundColor: isDark ? '#0c1520' : '#eff6ff' },
                      busy && { opacity: 0.72 },
                    ]}
                    onPress={() => openInviteModal(item)}
                    disabled={inviteModalBusy || Boolean(inviteModalItem)}
                    activeOpacity={0.85}
                    accessibilityLabel={`Invite ${item.displayName || 'member'} to private chat`}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color={accent} style={{ marginRight: 8 }} />
                    ) : (
                      <Ionicons name="git-network-outline" size={18} color={accent} style={{ marginRight: 8 }} />
                    )}
                    <Text style={[styles.inviteBtnTxt, { color: accent }]} numberOfLines={1}>
                      Invite
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          </ShinyBorderFrame>
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={title} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: title }]}>Users</Text>
        <View style={{ width: 40 }} />
      </View>
      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(it) => it.id}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <Text style={[styles.empty, { color: subtle }]}>
            No members in the directory yet. Each account is listed after that person opens this app while signed in
            (Firestore sync). Ask teammates to update the app and sign in once, then reopen Users.
          </Text>
        }
        contentContainerStyle={{ paddingBottom: insets.bottom + 20, paddingTop: 8 }}
      />
      <InvitePrivateMessageModal
        visible={Boolean(inviteModalItem)}
        isDarkMode={isDark}
        onCancel={closeInviteModal}
        onSendWithMessage={handleDirectorySendMessage}
        busy={inviteModalBusy}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  friendsBanner: {
    marginHorizontal: 12,
    marginBottom: 10,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  friendsTitle: { fontSize: 18, fontWeight: '900', letterSpacing: -0.3 },
  empty: { textAlign: 'center', marginHorizontal: 28, marginTop: 24, fontSize: 13, lineHeight: 18 },
  focusRing: { borderRadius: 18, overflow: 'hidden' },
  card: { borderRadius: 14, overflow: 'hidden' },
  banner: { height: 72, width: '100%' },
  avatarRow: { flexDirection: 'row', alignItems: 'center', marginTop: -36, paddingHorizontal: 12, paddingBottom: 8 },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  name: { fontSize: 17, fontWeight: '800' },
  handle: { fontSize: 13, marginTop: 2 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingBottom: 4 },
  m: { fontSize: 12, fontWeight: '700' },
  inviteRow: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inviteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  inviteBtnTxt: { fontSize: 14, fontWeight: '800' },
});
