import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Switch,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Audio } from 'expo-av';
import { addDoc, collection, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';
import { CAM_CHAT_SCHEDULED_POSTS } from '../constants/camChatCollections';
import { usePrivateDmRoster } from '../hooks/usePrivateDmRoster';
import { uploadChatMedia, getChatMediaUploadUserAlert, isOverChatMediaLimit, ChatMediaTooLargeError } from '../hooks/useGlobalChat';
import { ShinyBorderFrame } from '../components/chat/ShinyChatChrome';

function rosterSelf(userDetails, authUser) {
  if (!authUser || !userDetails) return null;
  const rawName = String(userDetails?.name || '').trim();
  const first = String(userDetails?.firstName || '').trim();
  const last = String(userDetails?.lastName || '').trim();
  const displayName = rawName || [first, last].filter(Boolean).join(' ') || first || 'Member';
  const email = String(authUser?.email || userDetails?.email || '').trim();
  const handle = email.includes('@') ? email.split('@')[0].toLowerCase() : 'member';
  return {
    displayName,
    handle,
    profilePhotoUrl: String(userDetails?.profilePhotoUrl || '').trim(),
    programLabel: String(userDetails?.departmentName || userDetails?.programName || '').trim() || 'Program',
  };
}

function buildAttachmentRows(uploaded) {
  const attachments = [];
  for (const up of uploaded) {
    let type = 'file';
    if (up.mimeType.startsWith('image/')) type = 'image';
    else if (up.mimeType.startsWith('video/')) type = 'video';
    const row = { type, url: up.url, mimeType: up.mimeType, name: up.name };
    if (up.kind) row.kind = up.kind;
    attachments.push(row);
  }
  return attachments;
}

export default function CamChatSchedulePostScreen({ isDark, currentUser, userDetails, onBack }) {
  const insets = useSafeAreaInsets();
  const myUid = currentUser?.uid;
  const rosterKey = useMemo(() => rosterSelf(userDetails, currentUser), [userDetails, currentUser]);
  const { peers } = usePrivateDmRoster(myUid, rosterKey);
  const [text, setText] = useState('');
  const [whenStr, setWhenStr] = useState('');
  const [sendGroup, setSendGroup] = useState(true);
  const [selected, setSelected] = useState({});
  const [pendingFiles, setPendingFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const recordingRef = useRef(null);

  const bg = isDark ? '#000' : '#fff';
  const title = isDark ? '#F7F9F9' : '#0F1419';
  const subtle = isDark ? '#8B98A5' : '#536471';

  const togglePeer = useCallback((uid) => {
    setSelected((prev) => ({ ...prev, [uid]: !prev[uid] }));
  }, []);

  const removePending = useCallback((idx) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const pickImage = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Permission', 'Photo library access is required.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const a = res.assets[0];
    const reportedSize = a.fileSize ?? a.size;
    if (isOverChatMediaLimit(reportedSize)) {
      const { title, message } = getChatMediaUploadUserAlert(new ChatMediaTooLargeError(reportedSize));
      Alert.alert(title, message);
      return;
    }
    setPendingFiles((prev) => [
      ...prev,
      { uri: a.uri, mimeType: a.mimeType || 'image/jpeg', name: 'photo.jpg' },
    ]);
  }, []);

  const pickVideo = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      videoMaxDuration: 120,
      quality: 0.8,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const a = res.assets[0];
    const reportedSize = a.fileSize ?? a.size;
    if (isOverChatMediaLimit(reportedSize)) {
      const { title, message } = getChatMediaUploadUserAlert(new ChatMediaTooLargeError(reportedSize));
      Alert.alert(title, message);
      return;
    }
    setPendingFiles((prev) => [
      ...prev,
      {
        uri: a.uri,
        mimeType: a.mimeType || 'video/mp4',
        name: 'clip.mp4',
      },
    ]);
  }, []);

  const startVoice = useCallback(async () => {
    if (isRecording) return;
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission', 'Microphone access is required for voice notes.');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recordingRef.current = recording;
      setIsRecording(true);
    } catch (e) {
      Alert.alert('Recording', e?.message || 'Could not start');
    }
  }, [isRecording]);

  const stopVoice = useCallback(async () => {
    if (!isRecording) return;
    const rec = recordingRef.current;
    recordingRef.current = null;
    setIsRecording(false);
    try {
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
      if (!rec) return;
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI();
      if (uri) {
        setPendingFiles((prev) => [...prev, { uri, mimeType: 'audio/m4a', name: 'voice.m4a', kind: 'voiceNote' }]);
      }
    } catch (e) {
      Alert.alert('Recording', e?.message || 'Could not save');
    }
  }, [isRecording]);

  const save = useCallback(async () => {
    if (!myUid) return;
    const trimmed = String(text || '').trim();
    const dmPeerUids = Object.keys(selected).filter((k) => selected[k]);
    if (!sendGroup && dmPeerUids.length === 0) {
      Alert.alert('Select direction', 'Turn on campus group and/or pick at least one person.');
      return;
    }
    if (!trimmed && pendingFiles.length === 0) {
      Alert.alert('Content', 'Add a message, image, video, or voice note.');
      return;
    }
    const t = Date.parse(String(whenStr || '').trim());
    if (!Number.isFinite(t)) {
      Alert.alert('Time', 'Use a clear date & time, e.g. 2026-05-20 14:30');
      return;
    }
    setBusy(true);
    try {
      const uploaded = [];
      for (const p of pendingFiles) {
        const up = await uploadChatMedia(p.uri, myUid, p.mimeType, p.name);
        uploaded.push({ ...up, name: p.name, kind: p.kind });
      }
      const attachments = buildAttachmentRows(uploaded);
      await addDoc(collection(db, CAM_CHAT_SCHEDULED_POSTS), {
        uid: myUid,
        text: trimmed,
        attachments,
        sendToGroup: sendGroup,
        dmPeerUids,
        scheduledAt: Timestamp.fromMillis(t),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      Alert.alert('Scheduled', 'We will send this when the time arrives (keep the app online for best results).');
      onBack();
    } catch (e) {
      const { title, message } = getChatMediaUploadUserAlert(e);
      Alert.alert(title, message);
    } finally {
      setBusy(false);
    }
  }, [myUid, text, whenStr, sendGroup, selected, pendingFiles, onBack]);

  return (
    <View style={[styles.root, { backgroundColor: bg, paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={title} />
        </TouchableOpacity>
        <Text style={[styles.topTitle, { color: title }]}>Post schedule</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }}>
        <ShinyBorderFrame isDark={isDark} borderRadius={14} borderWidth={1} style={{ marginBottom: 14 }}>
          <View style={[styles.card, { backgroundColor: isDark ? '#0a0a0a' : '#f8fafc' }]}>
            <Text style={[styles.lbl, { color: subtle }]}>Message (optional if you add media)</Text>
            <TextInput
              multiline
              value={text}
              onChangeText={setText}
              placeholder="What should we send?"
              placeholderTextColor={subtle}
              style={[styles.ta, { color: title, borderColor: isDark ? '#38444d' : '#cbd5e1' }]}
            />
          </View>
        </ShinyBorderFrame>

        <ShinyBorderFrame isDark={isDark} borderRadius={14} borderWidth={1} style={{ marginBottom: 14 }}>
          <View style={[styles.card, { backgroundColor: isDark ? '#0a0a0a' : '#f8fafc' }]}>
            <Text style={[styles.lbl, { color: subtle }]}>Image, video, or voice</Text>
            <View style={styles.mediaRow}>
              <TouchableOpacity style={[styles.mediaBtn, { borderColor: isDark ? '#38444d' : '#cbd5e1' }]} onPress={pickImage}>
                <Ionicons name="image-outline" size={22} color="#1d9bf0" />
                <Text style={[styles.mediaBtnTxt, { color: title }]}>Image</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.mediaBtn, { borderColor: isDark ? '#38444d' : '#cbd5e1' }]} onPress={pickVideo}>
                <Ionicons name="videocam-outline" size={22} color="#1d9bf0" />
                <Text style={[styles.mediaBtnTxt, { color: title }]}>Video</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.mediaBtn, { borderColor: isDark ? '#38444d' : '#cbd5e1' }]}
                onPress={isRecording ? stopVoice : startVoice}
              >
                <Ionicons name={isRecording ? 'stop-circle' : 'mic'} size={22} color={isRecording ? '#f87171' : '#1d9bf0'} />
                <Text style={[styles.mediaBtnTxt, { color: title }]}>{isRecording ? 'Stop' : 'Voice'}</Text>
              </TouchableOpacity>
            </View>
            {pendingFiles.length > 0 ? (
              <View style={{ marginTop: 10 }}>
                {pendingFiles.map((p, idx) => (
                  <View key={`${p.uri}-${idx}`} style={[styles.pendingRow, { borderColor: isDark ? '#38444d' : '#e2e8f0' }]}>
                    {String(p.mimeType || '').startsWith('image/') ? (
                      <Image source={{ uri: p.uri }} style={styles.thumb} />
                    ) : (
                      <View style={[styles.thumb, styles.thumbPh, { backgroundColor: isDark ? '#1e293b' : '#e2e8f0' }]}>
                        <Ionicons
                          name={String(p.mimeType || '').startsWith('video/') ? 'videocam' : 'musical-notes'}
                          size={20}
                          color="#1d9bf0"
                        />
                      </View>
                    )}
                    <Text style={{ color: title, flex: 1, marginLeft: 10 }} numberOfLines={1}>
                      {p.kind === 'voiceNote' ? 'Voice note' : p.name}
                    </Text>
                    <TouchableOpacity onPress={() => removePending(idx)} hitSlop={8}>
                      <Ionicons name="close-circle" size={22} color={subtle} />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </ShinyBorderFrame>

        <ShinyBorderFrame isDark={isDark} borderRadius={14} borderWidth={1} style={{ marginBottom: 14 }}>
          <View style={[styles.card, { backgroundColor: isDark ? '#0a0a0a' : '#f8fafc' }]}>
            <Text style={[styles.lbl, { color: subtle }]}>Send at (local time)</Text>
            <TextInput
              value={whenStr}
              onChangeText={setWhenStr}
              placeholder="e.g. 2026-05-20 15:00"
              placeholderTextColor={subtle}
              style={[styles.inp, { color: title, borderColor: isDark ? '#38444d' : '#cbd5e1' }]}
            />
          </View>
        </ShinyBorderFrame>

        <ShinyBorderFrame isDark={isDark} borderRadius={14} borderWidth={1} style={{ marginBottom: 14 }}>
          <View style={[styles.card, { backgroundColor: isDark ? '#0a0a0a' : '#f8fafc' }]}>
            <Text style={[styles.sectionInCard, { color: title }]}>Select direction</Text>
            <Text style={[styles.sub, { color: subtle, marginBottom: 10 }]}>
              Choose who receives this when it sends. You can combine campus with one or more private chats.
            </Text>
            {peers.length === 0 ? (
              <Text style={[styles.sub, { color: subtle, fontStyle: 'italic' }]}>No private chats yet — use campus or start a DM first.</Text>
            ) : (
              peers.map((p) => (
                <TouchableOpacity key={p.peerUid} onPress={() => togglePeer(p.peerUid)} style={{ marginBottom: 8 }}>
                  <View style={[styles.peerRow, { backgroundColor: isDark ? '#111' : '#fff', borderColor: isDark ? '#2F3336' : '#e2e8f0' }]}>
                    <Ionicons name={selected[p.peerUid] ? 'checkmark-circle' : 'ellipse-outline'} size={22} color="#1d9bf0" />
                    <Text style={{ color: title, marginLeft: 10, fontWeight: '700', flex: 1 }} numberOfLines={1}>
                      {p.displayName || 'Member'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
            <View style={[styles.rowBetween, { marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: isDark ? '#2F3336' : '#e2e8f0' }]}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ color: title, fontWeight: '800' }}>Campus group chat</Text>
                <Text style={[styles.sub, { color: subtle, marginTop: 4 }]}>Include the main campus feed</Text>
              </View>
              <Switch value={sendGroup} onValueChange={setSendGroup} />
            </View>
          </View>
        </ShinyBorderFrame>

        <TouchableOpacity style={styles.cta} onPress={save} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.ctaTxt}>Schedule</Text>}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8 },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '800' },
  card: { padding: 14, borderRadius: 12 },
  lbl: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  ta: { minHeight: 88, borderWidth: 1, borderRadius: 10, padding: 10, textAlignVertical: 'top' },
  inp: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 15 },
  mediaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  mediaBtn: {
    flex: 1,
    marginHorizontal: 4,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  mediaBtnTxt: { fontSize: 12, fontWeight: '700', marginTop: 4 },
  pendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 8,
    marginBottom: 8,
  },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  thumbPh: { alignItems: 'center', justifyContent: 'center' },
  sectionInCard: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
  sub: { fontSize: 12, lineHeight: 16 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  peerRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  cta: { marginTop: 8, backgroundColor: '#1d9bf0', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  ctaTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
});
