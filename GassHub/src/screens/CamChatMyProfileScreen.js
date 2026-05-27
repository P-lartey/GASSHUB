import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  TextInput,
  Switch,
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../services/FirebaseConfig';
import { ShinyBorderFrame } from '../components/chat/ShinyChatChrome';
import { CamChatMiniBrand } from '../components/camChat/CamChatMiniBrand';
import { syncCamChatPublicProfile } from '../services/camChatPublicProfile';
import { setChatSoundsMuted } from '../utils/chatSounds';

function StatTile({ label, value, isDark }) {
  return (
    <ShinyBorderFrame isDark={isDark} borderRadius={12} borderWidth={1} style={styles.statTileOuter}>
      <View style={[styles.statTileInner, { backgroundColor: isDark ? '#0a0a0a' : '#f8fafc' }]}>
        <Text style={[styles.statVal, { color: isDark ? '#F7F9F9' : '#0F1419' }]} numberOfLines={1}>
          {value}
        </Text>
        <Text style={[styles.statLbl, { color: isDark ? '#8B98A5' : '#64748b' }]} numberOfLines={2}>
          {label}
        </Text>
      </View>
    </ShinyBorderFrame>
  );
}

export default function CamChatMyProfileScreen({ isDark, currentUser, userDetails, onBack, uploadProfilePhotoFromUri, setUserDetails }) {
  const insets = useSafeAreaInsets();
  const uid = currentUser?.uid;
  const [camName, setCamName] = useState(String(userDetails?.camChatDisplayName || ''));
  const [bannerUrl, setBannerUrl] = useState(String(userDetails?.camChatBannerUrl || ''));
  const [muted, setMuted] = useState(Boolean(userDetails?.chatSoundsMuted));
  const [busy, setBusy] = useState(false);
  const [nameSaveAck, setNameSaveAck] = useState(false);
  const nameSaveAckTimerRef = useRef(null);
  const [imageAdjust, setImageAdjust] = useState(null);
  const [adjustPreviewUri, setAdjustPreviewUri] = useState('');

  useEffect(() => {
    setCamName(String(userDetails?.camChatDisplayName || ''));
    setBannerUrl(String(userDetails?.camChatBannerUrl || ''));
    setMuted(Boolean(userDetails?.chatSoundsMuted));
  }, [userDetails]);

  useEffect(() => {
    if (imageAdjust?.uri) setAdjustPreviewUri(imageAdjust.uri);
  }, [imageAdjust]);

  useEffect(() => {
    return () => {
      if (nameSaveAckTimerRef.current) clearTimeout(nameSaveAckTimerRef.current);
    };
  }, []);

  const stats = userDetails?.camChatStatsMerged || userDetails?.stats || {};
  const sPosts = Number(stats.postsCount) || 0;
  const sLikes = Number(stats.likesReceived) || 0;
  const sInv = Number(stats.inviteTapsReceived) || 0;
  const sRepR = Number(stats.repliesReceived) || 0;
  const sRepS = Number(stats.repliesSent) || 0;

  const displayName = useMemo(() => {
    const raw = String(userDetails?.name || '').trim();
    return String(userDetails?.camChatDisplayName || '').trim() || raw || 'Member';
  }, [userDetails]);

  const photo = String(userDetails?.profilePhotoUrl || '').trim();

  const persistFields = useCallback(
    async (patch) => {
      if (!uid) return false;
      setBusy(true);
      try {
        await setDoc(
          doc(db, 'users', uid),
          {
            ...patch,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        const next = { ...userDetails, ...patch };
        await syncCamChatPublicProfile(uid, {
          ...next,
          displayName: next.name,
          handle: String(next.email || '').includes('@')
            ? String(next.email).split('@')[0].toLowerCase()
            : 'member',
          programLabel: next.departmentName || next.programName || '',
        });
        setUserDetails(next);
        setChatSoundsMuted(Boolean(next.chatSoundsMuted));
        return true;
      } catch (e) {
        Alert.alert('Could not save', e?.message || 'Try again');
        return false;
      } finally {
        setBusy(false);
      }
    },
    [uid, userDetails, setUserDetails]
  );

  const closeImageAdjust = useCallback(() => {
    setImageAdjust(null);
    setAdjustPreviewUri('');
  }, []);

  const applyRotate = useCallback(async (deg) => {
    if (!adjustPreviewUri) return;
    setBusy(true);
    try {
      const { uri } = await ImageManipulator.manipulateAsync(
        adjustPreviewUri,
        [{ rotate: deg }],
        { compress: 0.92, format: ImageManipulator.SaveFormat.JPEG }
      );
      setAdjustPreviewUri(uri);
    } catch (e) {
      Alert.alert('Rotate', e?.message || 'Could not rotate image');
    } finally {
      setBusy(false);
    }
  }, [adjustPreviewUri]);

  const commitImageAdjust = useCallback(async () => {
    if (!imageAdjust || !uid || !adjustPreviewUri) return;
    setBusy(true);
    try {
      if (imageAdjust.mode === 'avatar') {
        const url = await uploadProfilePhotoFromUri(uid, adjustPreviewUri);
        await persistFields({ profilePhotoUrl: url });
      } else {
        const r = await fetch(adjustPreviewUri);
        const blob = await r.blob();
        const path = `camChatBanners/${uid}/banner.jpg`;
        const pref = ref(storage, path);
        await uploadBytes(pref, blob, { contentType: blob.type || 'image/jpeg' });
        const url = await getDownloadURL(pref);
        setBannerUrl(url);
        await persistFields({ camChatBannerUrl: url });
      }
      closeImageAdjust();
    } catch (e) {
      Alert.alert('Upload failed', e?.message || 'Try again');
    } finally {
      setBusy(false);
    }
  }, [imageAdjust, uid, adjustPreviewUri, uploadProfilePhotoFromUri, persistFields, closeImageAdjust]);

  const pickAndUploadAvatar = useCallback(async () => {
    if (!uid) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Permission', 'Photo library access is required.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    setImageAdjust({ uri: res.assets[0].uri, mode: 'avatar' });
  }, [uid]);

  const pickBanner = useCallback(async () => {
    if (!uid) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Permission', 'Photo library access is required.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 1,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    setImageAdjust({ uri: res.assets[0].uri, mode: 'banner' });
  }, [uid]);

  const saveCamName = useCallback(async () => {
    const ok = await persistFields({ camChatDisplayName: String(camName || '').trim() });
    if (ok) {
      if (nameSaveAckTimerRef.current) clearTimeout(nameSaveAckTimerRef.current);
      setNameSaveAck(true);
      nameSaveAckTimerRef.current = setTimeout(() => setNameSaveAck(false), 2600);
    }
  }, [camName, persistFields]);

  const toggleMute = useCallback(
    async (v) => {
      setMuted(v);
      await persistFields({ chatSoundsMuted: v });
    },
    [persistFields]
  );

  const bg = isDark ? '#000000' : '#FFFFFF';
  const title = isDark ? '#F7F9F9' : '#0F1419';
  const subtle = isDark ? '#8B98A5' : '#536471';

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={title} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: title }]}>My profile</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
        <TouchableOpacity activeOpacity={0.9} onPress={pickBanner} style={styles.bannerTouch}>
          {bannerUrl ? (
            <Image source={{ uri: bannerUrl }} style={styles.bannerImg} />
          ) : (
            <View style={[styles.bannerPlaceholder, { backgroundColor: isDark ? '#1d4ed8' : '#3b82f6' }]} />
          )}
          <View style={styles.bannerOverlay}>
            <CamChatMiniBrand isDark />
            <Text style={styles.bannerHint}>Tap to change banner</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.avatarWrap}>
          <ShinyBorderFrame isDark={isDark} borderRadius={999} borderWidth={2} style={styles.avatarRing}>
            {photo ? (
              <Image source={{ uri: photo }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPh, { backgroundColor: '#1d9bf0' }]}>
                <Ionicons name="person" size={40} color="#fff" />
              </View>
            )}
          </ShinyBorderFrame>
          <TouchableOpacity style={[styles.editFab, { borderColor: isDark ? '#2F3336' : '#e2e8f0' }]} onPress={pickAndUploadAvatar}>
            <Ionicons name="pencil" size={16} color="#fff" />
          </TouchableOpacity>
        </View>

        <Text style={[styles.name, { color: title }]}>{displayName}</Text>
        <Text style={[styles.hint, { color: subtle }]}>
          Profile photo updates your GassHub account — same image everywhere (including chat & personal info).
        </Text>

        <View style={[styles.fieldBlock, { borderColor: isDark ? '#2F3336' : '#e2e8f0' }]}>
          <Text style={[styles.fieldLbl, { color: subtle }]}>camChat name (optional)</Text>
          <TextInput
            value={camName}
            onChangeText={setCamName}
            onEndEditing={saveCamName}
            placeholder="Leave empty to use your signup name"
            placeholderTextColor={subtle}
            style={[styles.input, { color: title, borderColor: isDark ? '#38444d' : '#cbd5e1' }]}
          />
          <View style={styles.saveRow}>
            <TouchableOpacity onPress={saveCamName} style={styles.saveChip}>
              <Text style={styles.saveChipTxt}>Save name</Text>
            </TouchableOpacity>
            {nameSaveAck ? <Ionicons name="checkmark-circle" size={26} color="#22c55e" accessibilityLabel="Name saved" /> : null}
          </View>
        </View>

        <Text style={[styles.section, { color: title }]}>Dashboard</Text>
        <View style={styles.statGrid}>
          <StatTile label="Total likes" value={sLikes} isDark={isDark} />
          <StatTile label="Invite taps" value={sInv} isDark={isDark} />
          <StatTile label="Replies received" value={sRepR} isDark={isDark} />
          <StatTile label="Replies sent" value={sRepS} isDark={isDark} />
          <StatTile label="Campus posts" value={sPosts} isDark={isDark} />
        </View>

        <ShinyBorderFrame isDark={isDark} borderRadius={14} borderWidth={1} style={{ marginHorizontal: 16, marginTop: 16 }}>
          <View style={[styles.muteRow, { backgroundColor: isDark ? '#0a0a0a' : '#f8fafc' }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.muteTitle, { color: title }]}>Mute message sounds</Text>
              <Text style={[styles.hint, { color: subtle, marginTop: 4 }]}>
                Stops send & incoming chat pops in CamChat and DMs.
              </Text>
            </View>
            <Switch value={muted} onValueChange={toggleMute} trackColor={{ false: '#64748b', true: '#38bdf8' }} />
          </View>
        </ShinyBorderFrame>

        {busy ? <ActivityIndicator style={{ marginTop: 16 }} color="#1d9bf0" /> : null}
      </ScrollView>

      <Modal visible={Boolean(imageAdjust)} transparent animationType="fade" onRequestClose={closeImageAdjust}>
        <Pressable style={styles.adjustBackdrop} onPress={closeImageAdjust}>
          <Pressable style={[styles.adjustSheet, { backgroundColor: isDark ? '#16181C' : '#fff' }]} onPress={(e) => e.stopPropagation()}>
            <Text style={[styles.adjustTitle, { color: title }]}>Crop & rotate</Text>
            <Text style={[styles.adjustSub, { color: subtle }]}>
              {imageAdjust?.mode === 'banner' ? 'Wide banner — use rotate if needed, then upload.' : 'Square avatar — use rotate if needed, then upload.'}
            </Text>
            {adjustPreviewUri ? (
              <Image
                source={{ uri: adjustPreviewUri }}
                style={[
                  styles.adjustPreview,
                  imageAdjust?.mode === 'banner' ? styles.adjustPreviewBanner : styles.adjustPreviewAvatar,
                ]}
                resizeMode="contain"
              />
            ) : null}
            <View style={styles.adjustActions}>
              <TouchableOpacity style={[styles.adjustBtn, styles.adjustBtnGhost]} onPress={() => applyRotate(-90)} disabled={busy}>
                <Ionicons name="arrow-undo" size={20} color={title} />
                <Text style={[styles.adjustBtnTxt, { color: title }]}>Left</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.adjustBtn, styles.adjustBtnGhost]} onPress={() => applyRotate(90)} disabled={busy}>
                <Ionicons name="arrow-redo" size={20} color={title} />
                <Text style={[styles.adjustBtnTxt, { color: title }]}>Right</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.adjustFooter}>
              <TouchableOpacity style={[styles.adjustBtn, styles.adjustBtnGhost]} onPress={closeImageAdjust}>
                <Text style={[styles.adjustBtnTxt, { color: title }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.adjustBtn, styles.adjustBtnPrimary]} onPress={commitImageAdjust} disabled={busy}>
                <Text style={styles.adjustBtnPrimaryTxt}>Upload</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  bannerTouch: { height: 196, width: '100%' },
  bannerImg: { width: '100%', height: '100%' },
  bannerPlaceholder: { flex: 1 },
  bannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    padding: 12,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  bannerHint: { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 4, fontWeight: '600' },
  avatarWrap: { alignItems: 'center', marginTop: -68 },
  avatarRing: { padding: 3 },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarPh: { alignItems: 'center', justifyContent: 'center' },
  editFab: {
    position: 'absolute',
    right: '50%',
    marginRight: -56,
    bottom: 4,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#1d9bf0',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  name: { textAlign: 'center', fontSize: 22, fontWeight: '800', marginTop: 10 },
  hint: { textAlign: 'center', fontSize: 12, marginHorizontal: 28, marginTop: 8, lineHeight: 17 },
  fieldBlock: { marginHorizontal: 16, marginTop: 20, padding: 14, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  fieldLbl: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  saveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  saveChip: { backgroundColor: '#1d9bf0', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  saveChipTxt: { color: '#fff', fontWeight: '800', fontSize: 13 },
  section: { marginLeft: 16, marginTop: 22, fontSize: 15, fontWeight: '800' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10, marginTop: 8, justifyContent: 'space-between' },
  statTileOuter: { width: '48%', marginBottom: 10 },
  statTileInner: { paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10 },
  statVal: { fontSize: 20, fontWeight: '900' },
  statLbl: { fontSize: 11, fontWeight: '700', marginTop: 4, textTransform: 'uppercase', letterSpacing: 0.3 },
  muteRow: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 12 },
  muteTitle: { fontSize: 15, fontWeight: '800' },
  adjustBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  adjustSheet: { borderRadius: 16, padding: 16 },
  adjustTitle: { fontSize: 18, fontWeight: '800' },
  adjustSub: { fontSize: 13, marginTop: 6, marginBottom: 12 },
  adjustPreview: {
    width: '100%',
    borderRadius: 12,
    backgroundColor: '#0f172a',
  },
  adjustPreviewAvatar: { height: 220 },
  adjustPreviewBanner: { height: 160 },
  adjustActions: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 14 },
  adjustFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, gap: 12 },
  adjustBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    minWidth: 100,
  },
  adjustBtnGhost: { backgroundColor: 'rgba(148,163,184,0.2)' },
  adjustBtnPrimary: { backgroundColor: '#1d9bf0', flex: 1 },
  adjustBtnTxt: { fontWeight: '700', fontSize: 14 },
  adjustBtnPrimaryTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
