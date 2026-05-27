import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  Image,
  Modal,
  Pressable,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { usePrivateDmRoster } from '../hooks/usePrivateDmRoster';
import { buildProfilePayload, markPrivateDmThreadRead } from '../hooks/usePrivateDm';
import { useDmThreadsTypingPresence } from '../hooks/useDmThreadsTypingPresence';
import { GLOBAL_CHAT_COLLECTION } from '../hooks/useGlobalChat';
import { db } from '../services/FirebaseConfig';
import { APP_SHELL } from '../theme/appShellTheme';

function formatListTime(lastMessageAt) {
  if (!lastMessageAt) return '';
  const ms = lastMessageAt?.toMillis ? lastMessageAt.toMillis() : null;
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function dedupeCampusAuthors(rows, myUid) {
  const map = new Map();
  rows.forEach((msg) => {
    const uid = String(msg.uid || '').trim();
    if (!uid || uid === myUid || map.has(uid)) return;
    map.set(uid, {
      peerUid: uid,
      displayName: String(msg.displayName || 'Member').trim() || 'Member',
      handle: String(msg.handle || '').trim(),
      profilePhotoUrl: String(msg.profilePhotoUrl || '').trim(),
      programLabel: String(msg.programLabel || '').trim(),
    });
  });
  return [...map.values()];
}

const PrivateChatsListScreen = ({ onBack, onSelectPeer }) => {
  const insets = useSafeAreaInsets();
  const { isDarkMode } = useTheme();
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
  const { currentUser, userDetails } = useAuth();
  const myUid = currentUser?.uid;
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
  const { peers, loading, error, addPeer, canUse } = usePrivateDmRoster(myUid, rosterSelfForMirror);

  const rosterTypingKey = useMemo(
    () => [...new Set(peers.map((p) => String(p.peerUid || '').trim()).filter(Boolean))].sort().join(','),
    [peers]
  );
  const typingByPeerUid = useDmThreadsTypingPresence(myUid, rosterTypingKey);

  const [queryText, setQueryText] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [campusLoading, setCampusLoading] = useState(false);
  const [campusMembers, setCampusMembers] = useState([]);
  const [campusQuery, setCampusQuery] = useState('');

  const bg = isDarkMode ? '#000000' : '#FFFFFF';
  const border = isDarkMode ? '#2F3336' : '#EFF3F4';
  const subtle = isDarkMode ? '#71767B' : '#536471';

  const filteredPeers = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return peers;
    return peers.filter((p) => {
      const name = String(p.displayName || '').toLowerCase();
      const handle = String(p.handle || '').toLowerCase();
      const prog = String(p.programLabel || '').toLowerCase();
      return name.includes(q) || handle.includes(q) || prog.includes(q);
    });
  }, [peers, queryText]);

  const rosterUidSet = useMemo(() => new Set(peers.map((p) => p.peerUid).filter(Boolean)), [peers]);

  const filteredCampus = useMemo(() => {
    const q = campusQuery.trim().toLowerCase();
    let list = campusMembers.filter((m) => !rosterUidSet.has(m.peerUid));
    if (q) {
      list = list.filter((m) => {
        const name = String(m.displayName || '').toLowerCase();
        const handle = String(m.handle || '').toLowerCase();
        return name.includes(q) || handle.includes(q);
      });
    }
    return list;
  }, [campusMembers, campusQuery, rosterUidSet]);

  const loadCampusDirectory = useCallback(async () => {
    if (!myUid) return;
    setCampusLoading(true);
    try {
      const q = query(collection(db, GLOBAL_CHAT_COLLECTION), orderBy('createdAt', 'desc'), limit(200));
      const snap = await getDocs(q);
      const rows = [];
      snap.forEach((d) => rows.push(d.data()));
      setCampusMembers(dedupeCampusAuthors(rows, myUid));
    } catch (e) {
      Alert.alert('Campus directory', e?.message || 'Could not load recent members');
    } finally {
      setCampusLoading(false);
    }
  }, [myUid]);

  const openAddModal = useCallback(() => {
    setCampusQuery('');
    setAddOpen(true);
    loadCampusDirectory();
  }, [loadCampusDirectory]);

  const handleAddMember = useCallback(
    async (m) => {
      try {
        await addPeer(m);
        setAddOpen(false);
      } catch (e) {
        Alert.alert('Add contact', e?.message || 'Try again');
      }
    },
    [addPeer]
  );

  const renderPeer = useCallback(
    ({ item }) => {
      const photo = String(item.profilePhotoUrl || '').trim();
      const initials = String(item.displayName || '?')
        .split(/\s+/)
        .map((p) => p[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      const isTyping = Boolean(typingByPeerUid[item.peerUid]);
      const snippet = String(item.lastSnippet || '').trim();
      const lastFrom = String(item.lastMessageFromUid || '').trim();
      const timeStr = formatListTime(item.lastMessageAt);
      const unread = Math.max(0, Math.floor(Number(item.unreadCount) || 0));

      let subText = item.programLabel || (item.handle ? `@${item.handle}` : 'Private chat');
      let subItalic = false;
      if (isTyping) {
        subText = 'typing…';
        subItalic = true;
      } else if (snippet) {
        subText = lastFrom && lastFrom === myUid ? `You: ${snippet}` : snippet;
      }

      return (
        <TouchableOpacity
          style={[styles.row, { borderBottomColor: border }]}
          onPress={async () => {
            if (myUid && item.peerUid) {
              try {
                await markPrivateDmThreadRead(myUid, item.peerUid);
              } catch {
                /* still navigate */
              }
            }
            onSelectPeer({
              peerUid: item.peerUid,
              displayName: item.displayName,
              handle: item.handle,
              profilePhotoUrl: item.profilePhotoUrl,
              programLabel: item.programLabel,
            });
          }}
          activeOpacity={0.75}
        >
          <View style={styles.avatarWrap}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatarFallback, { backgroundColor: th.accent }]}>
                <Text style={styles.avatarTxt}>{initials}</Text>
              </View>
            )}
            {unread > 0 ? (
              <View
                style={[
                  styles.rowUnreadBadge,
                  { borderColor: isDarkMode ? '#000000' : '#FFFFFF' },
                ]}
              >
                <Text style={styles.rowUnreadBadgeTxt}>{unread > 99 ? '99+' : String(unread)}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.rowBody}>
            <View style={styles.rowTopLine}>
              <Text style={[styles.peerName, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]} numberOfLines={1}>
                {item.displayName || 'Member'}
              </Text>
              {timeStr ? (
                <Text style={[styles.peerTime, { color: subtle }]} numberOfLines={1}>
                  {timeStr}
                </Text>
              ) : null}
            </View>
            <Text
              style={[
                styles.peerSub,
                { color: isTyping ? th.accent : subtle },
                isTyping && styles.peerSubTyping,
                subItalic && styles.peerSubItalic,
              ]}
              numberOfLines={1}
            >
              {subText}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={subtle} />
        </TouchableOpacity>
      );
    },
    [border, isDarkMode, myUid, onSelectPeer, subtle, th.accent, typingByPeerUid]
  );

  if (!canUse) {
    return (
      <View style={[styles.center, { paddingTop: insets.top + 6, backgroundColor: bg }]}>
        <Text style={{ color: subtle }}>Sign in to use private chat.</Text>
        <TouchableOpacity onPress={onBack} style={{ marginTop: 16 }}>
          <Text style={{ color: th.accent, fontWeight: '800' }}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: Math.max(insets.top - 12, 8) }]}>
      <View style={[styles.topBar, { borderBottomColor: border }]}>
        <TouchableOpacity onPress={onBack} style={styles.backBtn} hitSlop={12}>
          <Ionicons name="arrow-back" size={22} color={isDarkMode ? '#E7E9EA' : '#0F1419'} />
        </TouchableOpacity>
        <Text style={[styles.screenTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>My private</Text>
        <TouchableOpacity onPress={openAddModal} style={styles.addIconBtn} hitSlop={12}>
          <Ionicons name="add-circle-outline" size={26} color={th.accent} />
        </TouchableOpacity>
      </View>

      <View style={[styles.searchWrap, { backgroundColor: isDarkMode ? '#202327' : '#F1F5F9', borderColor: border }]}>
        <Ionicons name="search" size={18} color={subtle} />
        <TextInput
          style={[styles.searchInput, { color: isDarkMode ? '#E7E9EA' : '#0F1419' }]}
          placeholder="Search names"
          placeholderTextColor={subtle}
          value={queryText}
          onChangeText={setQueryText}
        />
      </View>

      {error ? (
        <View style={styles.banner}>
          <Text style={styles.bannerTxt}>{error}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={th.accent} />
        </View>
      ) : (
        <FlatList
          data={filteredPeers}
          keyExtractor={(it) => String(it.peerUid || it.id)}
          renderItem={renderPeer}
          ListEmptyComponent={
            <Text style={[styles.empty, { color: subtle }]}>
              No private contacts yet. Tap + to add people you have seen on campus chat, or use Invite to private on a message.
            </Text>
          }
          contentContainerStyle={styles.listPad}
        />
      )}

      <Modal visible={addOpen} transparent animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setAddOpen(false)}>
          <Pressable
            style={[styles.modalSheet, { backgroundColor: isDarkMode ? '#16181C' : '#fff', borderColor: border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalGrab} />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>Add from campus</Text>
              <TouchableOpacity onPress={() => setAddOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={24} color={subtle} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.modalHint, { color: subtle }]}>
              People who recently posted in Campus chat. Pick someone to add to My private.
            </Text>
            <View style={[styles.searchWrap, { backgroundColor: isDarkMode ? '#202327' : '#F1F5F9', borderColor: border, marginBottom: 8 }]}>
              <Ionicons name="search" size={18} color={subtle} />
              <TextInput
                style={[styles.searchInput, { color: isDarkMode ? '#E7E9EA' : '#0F1419' }]}
                placeholder="Filter by name"
                placeholderTextColor={subtle}
                value={campusQuery}
                onChangeText={setCampusQuery}
              />
            </View>
            {campusLoading ? (
              <ActivityIndicator color={th.accent} style={{ marginVertical: 20 }} />
            ) : (
              <FlatList
                data={filteredCampus}
                keyExtractor={(it) => it.peerUid}
                style={{ maxHeight: 420 }}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.campusRow, { borderBottomColor: border }]}
                    onPress={() => handleAddMember(item)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="person-add-outline" size={20} color={th.accent} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={[styles.peerName, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]} numberOfLines={1}>
                        {item.displayName}
                      </Text>
                      <Text style={[styles.peerSub, { color: subtle }]} numberOfLines={1}>
                        @{item.handle || 'user'}
                      </Text>
                    </View>
                    <Text style={{ color: th.accent, fontWeight: '800' }}>Add</Text>
                  </TouchableOpacity>
                )}
                ListEmptyComponent={
                  <Text style={[styles.empty, { color: subtle, paddingVertical: 16 }]}>
                    No matches. Post on campus chat first so members appear here.
                  </Text>
                }
              />
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 8, width: 44 },
  addIconBtn: { padding: 8, width: 44, alignItems: 'flex-end' },
  screenTitle: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '900' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 6,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
  },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '600' },
  listPad: { paddingBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatarWrap: { position: 'relative', marginRight: 12 },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  avatarFallback: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  rowUnreadBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    backgroundColor: '#22c55e',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  rowUnreadBadgeTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  avatarTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  rowBody: { flex: 1, minWidth: 0 },
  rowTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  peerName: { fontSize: 16, fontWeight: '800', flex: 1, minWidth: 0 },
  peerTime: { fontSize: 12, fontWeight: '600', flexShrink: 0 },
  peerSub: { fontSize: 13, fontWeight: '600', marginTop: 3 },
  peerSubTyping: { fontWeight: '700' },
  peerSubItalic: { fontStyle: 'italic' },
  empty: { textAlign: 'center', marginTop: 36, paddingHorizontal: 28, fontSize: 14, lineHeight: 20 },
  banner: { padding: 8, backgroundColor: 'rgba(244,33,46,0.12)' },
  bannerTxt: { color: '#F4212E', textAlign: 'center', fontWeight: '600', fontSize: 13 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalSheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingBottom: 28,
    paddingTop: 8,
  },
  modalGrab: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(113,118,123,0.45)',
    marginBottom: 10,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  modalTitle: { fontSize: 18, fontWeight: '900' },
  modalHint: { fontSize: 12, fontWeight: '600', marginBottom: 10, lineHeight: 17 },
  campusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
});

export default PrivateChatsListScreen;
