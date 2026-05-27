import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Image,
  ActivityIndicator,
  Alert,
  Pressable,
  Modal,
  Dimensions,
  Animated,
  Easing,
  ScrollView,
  Switch,
  Keyboard,
  Linking,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { PanGestureHandler, State } from 'react-native-gesture-handler';
import { Audio, Video, ResizeMode } from 'expo-av';
import * as Contacts from 'expo-contacts';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { useGlobalChat, uploadChatMedia, getChatMediaUploadUserAlert, isOverChatMediaLimit, ChatMediaTooLargeError, GLOBAL_CHAT_COLLECTION } from '../hooks/useGlobalChat';
import {
  usePrivateDm,
  buildProfilePayload,
  markPrivateDmThreadRead,
  PRIVATE_DM_COLLECTION,
  sendPrivateDmTextToPeer,
} from '../hooks/usePrivateDm';
import { usePrivateDmRoster, PRIVATE_DM_ROSTER_ROOT } from '../hooks/usePrivateDmRoster';
import { APP_SHELL } from '../theme/appShellTheme';
import { saveRemoteMedia } from '../utils/saveRemoteMedia';
import {
  markChatAttachmentViewOnceOpened,
  isAttachmentViewOnceEligible,
  VIEW_ONCE_RECEIPTS,
  getViewOnceStripKind,
} from '../utils/viewOnceChat';
import InvitePrivateMessageModal from '../components/chat/InvitePrivateMessageModal';
import CamChatEntrySplash from '../components/chat/CamChatEntrySplash';
import VoiceRecordingDock from '../components/chat/VoiceRecordingDock';
import FilePreviewCard from '../components/FilePreviewCard';
import TypingPresenceFooter from '../components/chat/TypingPresenceFooter';
import {
  ShinyBorderFrame,
  ShinyChatHairline,
  ShinyPillBorderFrame,
  ShinyVerticalRail,
} from '../components/chat/ShinyChatChrome';
import { ReshareEmbedCard } from '../components/chat/ReshareEmbedCard';
import { useChatTyping } from '../hooks/useChatTyping';
import { doc, setDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';
import { WebView } from 'react-native-webview';
import { playChatReceiveSound, playChatSendSound, setChatSoundsMuted } from '../utils/chatSounds';
import { useCamChatScheduledProcessor } from '../hooks/useCamChatScheduledProcessor';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

/** Low-latency taps on dense chat chrome (TouchableOpacity defaults can feel sluggish on Android). */
const QUICK_TOUCH = { delayPressIn: 0, delayPressOut: 0 };

const SAVED_STICKERS_KEY = '@gasshub_chat_saved_stickers_v1';

/** Persist campus (group) chat vertical scroll Y when leaving the chat tab / screen. */
function groupChatScrollStorageKey(uid) {
  return `@gasshub_campus_chat_scroll_y_${String(uid || '')}`;
}

/** Private DM thread scroll (per peer). */
function dmChatScrollStorageKey(myUid, peerUid) {
  const m = String(myUid || '').trim();
  const p = String(peerUid || '').trim();
  return `@gasshub_dm_chat_scroll_y_${m}_${p}`;
}

const REACTION_GROUPS = {
  Popular: ['👍', '❤️', '😂', '😮', '🙏', '🔥', '👏', '🎉'],
  Smileys: ['😀', '😃', '😄', '😁', '🤣', '😊', '🥰', '😍', '🤩', '😎'],
  Hearts: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍'],
  Hands: ['👍', '👎', '👏', '🙏', '✌️', '🤝', '💪'],
};

const ATTACHMENT_ACTIONS = [
  { id: 'camera', label: 'Camera', icon: 'camera' },
  { id: 'media', label: 'Image & video', icon: 'images' },
  { id: 'document', label: 'Documents', icon: 'document-text' },
  { id: 'audio', label: 'Audio', icon: 'musical-notes' },
  { id: 'poll', label: 'Poll', icon: 'bar-chart' },
  { id: 'contact', label: 'Contact', icon: 'person' },
];

/** Native square crop & pinch-zoom — same options as PersonalInfoScreen / SignUpScreen profile photo. */
const CHAT_IMAGE_NATIVE_EDITOR = {
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.85,
};

/** expo-document-picker only allows one active picker; serialize calls. */
let documentPickerChain = Promise.resolve();

function runDocumentPickerExclusive(task) {
  const next = documentPickerChain.then(() => task(), () => task());
  documentPickerChain = next.then(
    () => {},
    () => {}
  );
  return next;
}

function formatChatBytes(n) {
  if (n == null || !Number.isFinite(Number(n))) return undefined;
  const b = Number(n);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

/** File extension / label for `FilePreviewCard` (aligned with course materials). */
function inferChatFileTypeForPreview(mime, filename) {
  const m = String(mime || '').toLowerCase();
  const base = String(filename || '');
  const dot = base.lastIndexOf('.');
  const ext = dot >= 0 ? base.slice(dot + 1).toLowerCase() : '';
  if (m.includes('pdf') || ext === 'pdf') return 'pdf';
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) return ext === 'jpeg' ? 'jpg' : ext;
  if (m.startsWith('image/')) {
    if (m.includes('png')) return 'png';
    if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
    if (m.includes('gif')) return 'gif';
    if (m.includes('webp')) return 'webp';
    return ext || 'jpg';
  }
  if (['doc', 'docx'].includes(ext) || m.includes('word')) return ext || 'doc';
  if (['ppt', 'pptx'].includes(ext) || m.includes('powerpoint') || m.includes('presentation')) return ext || 'ppt';
  if (['xls', 'xlsx', 'csv'].includes(ext) || m.includes('excel') || m.includes('spreadsheet')) return ext || 'xls';
  if (['zip', 'rar', '7z'].includes(ext)) return ext;
  if (['txt', 'json', 'md'].includes(ext)) return ext;
  return ext || '';
}

const CHAT_MEDIA_MAX_W = Math.min(SCREEN_W - 72, SCREEN_W * 0.88);
const CHAT_MEDIA_MAX_H = Math.min(Math.round(SCREEN_H * 0.62), 720);
const CHAT_MEDIA_MIN_H = 100;
/** Inline chat videos: same aspect, slightly smaller footprint than images. */
const CHAT_INLINE_VIDEO_SCALE = 0.86;

function formatMediaDurationMs(ms) {
  const t = Math.max(0, Math.floor(Number(ms) || 0));
  const s = Math.floor(t / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function computeChatMediaDisplaySize(nw, nh) {
  const w = Number(nw);
  const h = Number(nh);
  if (!w || !h || w <= 0 || h <= 0) return null;
  const aspect = w / h;
  let dispW = CHAT_MEDIA_MAX_W;
  let dispH = Math.round(CHAT_MEDIA_MAX_W / aspect);
  if (dispH > CHAT_MEDIA_MAX_H) {
    dispH = CHAT_MEDIA_MAX_H;
    dispW = Math.round(CHAT_MEDIA_MAX_H * aspect);
  }
  if (dispH < CHAT_MEDIA_MIN_H) {
    dispH = CHAT_MEDIA_MIN_H;
    dispW = Math.round(CHAT_MEDIA_MIN_H * aspect);
    if (dispW > CHAT_MEDIA_MAX_W) dispW = CHAT_MEDIA_MAX_W;
  }
  return { width: dispW, height: dispH };
}

function InlineFeedImage({ url, mime, name, storedW, storedH, onLightbox, onSaveMedia, showActions = true }) {
  const [dims, setDims] = useState(() =>
    storedW && storedH ? computeChatMediaDisplaySize(storedW, storedH) : null
  );

  useEffect(() => {
    if (storedW && storedH) return undefined;
    let cancelled = false;
    Image.getSize(
      url,
      (w, h) => {
        if (!cancelled) setDims(computeChatMediaDisplaySize(w, h));
      },
      () => {
        if (!cancelled) setDims(computeChatMediaDisplaySize(3, 4));
      }
    );
    return () => {
      cancelled = true;
    };
  }, [url, storedW, storedH]);

  const s = dims || computeChatMediaDisplaySize(3, 4);
  return (
    <View style={[styles.mediaBlock, { alignItems: 'center' }]}>
      <Pressable onPress={() => onLightbox({ uri: url, kind: 'image', mimeType: mime, name })}>
        <Image
          source={{ uri: url }}
          style={[styles.attImage, { width: s.width, height: s.height }]}
          resizeMode="cover"
        />
      </Pressable>
      {showActions ? (
      <View style={styles.mediaOverlayRow}>
        <TouchableOpacity
          style={styles.mediaIconBtn}
          onPress={() => onLightbox({ uri: url, kind: 'image', mimeType: mime, name })}
        >
          <Ionicons name="expand-outline" size={18} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.mediaIconBtn} onPress={() => onSaveMedia(url, name, mime, 'image')}>
          <Ionicons name="download-outline" size={18} color="#fff" />
        </TouchableOpacity>
      </View>
      ) : null}
    </View>
  );
}

function InlineFeedVideo({
  url,
  mime,
  name,
  storedW,
  storedH,
  inViewport,
  onLightbox,
  onSaveMedia,
  showActions = true,
  loopVideo = true,
}) {
  const [dims, setDims] = useState(() =>
    storedW && storedH ? computeChatMediaDisplaySize(storedW, storedH) : null
  );
  const [userUnmuted, setUserUnmuted] = useState(false);
  const [durationMs, setDurationMs] = useState(0);
  const [positionMs, setPositionMs] = useState(0);
  const durationBlink = useRef(new Animated.Value(0)).current;

  const onReady = useCallback((e) => {
    const ns = e?.naturalSize;
    const nw = ns?.width;
    const nh = ns?.height;
    if (nw && nh) setDims(computeChatMediaDisplaySize(nw, nh));
  }, []);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(durationBlink, { toValue: 1, duration: 380, useNativeDriver: true }),
        Animated.delay(2600),
        Animated.timing(durationBlink, { toValue: 0, duration: 380, useNativeDriver: true }),
        Animated.delay(2800),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      durationBlink.setValue(0);
    };
  }, [url]);

  const base = dims || computeChatMediaDisplaySize(16, 9);
  const s = base
    ? {
        width: Math.max(80, Math.round(base.width * CHAT_INLINE_VIDEO_SCALE)),
        height: Math.max(56, Math.round(base.height * CHAT_INLINE_VIDEO_SCALE)),
      }
    : { width: 200, height: 112 };

  const onPlaybackStatusUpdate = useCallback((st) => {
    if (!st?.isLoaded) return;
    if (typeof st.durationMillis === 'number' && st.durationMillis > 0) {
      setDurationMs(st.durationMillis);
    }
    if (typeof st.positionMillis === 'number') setPositionMs(st.positionMillis);
  }, []);

  const totalLabel = durationMs > 0 ? formatMediaDurationMs(durationMs) : '—:—';
  const posLabel = durationMs > 0 ? formatMediaDurationMs(positionMs) : '0:00';

  return (
    <View style={[styles.mediaBlock, { alignItems: 'center' }]}>
      <View style={[styles.attVideoWrap, { width: s.width, height: s.height }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => onLightbox({ uri: url, kind: 'video', mimeType: mime, name })}>
          <Video
            source={{ uri: url }}
            style={styles.attVideo}
            resizeMode={ResizeMode.CONTAIN}
            useNativeControls={false}
            shouldPlay={inViewport}
            isMuted={!userUnmuted}
            isLooping={loopVideo}
            onReadyForDisplay={onReady}
            onPlaybackStatusUpdate={onPlaybackStatusUpdate}
          />
        </Pressable>
        <Animated.View
          style={[styles.videoDurationOverlay, { opacity: durationBlink }]}
          pointerEvents="none"
        >
          <Text style={styles.videoDurationText}>
            {posLabel} / {totalLabel}
          </Text>
        </Animated.View>
        <TouchableOpacity
          style={styles.videoSpeakerBtn}
          onPress={() => setUserUnmuted((u) => !u)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityLabel={userUnmuted ? 'Mute video' : 'Unmute video'}
        >
          <Ionicons name={userUnmuted ? 'volume-high' : 'volume-mute'} size={18} color="#fff" />
        </TouchableOpacity>
        {showActions ? (
        <View style={styles.mediaOverlayRow}>
          <TouchableOpacity
            style={styles.mediaIconBtn}
            onPress={() => onLightbox({ uri: url, kind: 'video', mimeType: mime, name })}
          >
            <Ionicons name="expand-outline" size={18} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.mediaIconBtn} onPress={() => onSaveMedia(url, name, mime, 'video')}>
            <Ionicons name="download-outline" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
        ) : null}
      </View>
    </View>
  );
}

function ChatAudioAttachmentRow({
  attKey,
  url,
  title,
  isDark,
  playing,
  busy,
  onToggle,
  meterKey,
  meterPos,
  meterDur,
}) {
  const probedDur = useRemoteAudioDuration(url);
  const total = meterKey === attKey && meterDur > 0 ? meterDur : probedDur;
  const pos = meterKey === attKey ? meterPos : 0;
  const prog = total > 0 ? Math.min(1, Math.max(0, pos / total)) : 0;
  const border = isDark ? '#38444d' : '#CFD9DE';
  const bg = isDark ? '#16181C' : '#F8FAFC';

  return (
    <View style={[styles.audioCard, { borderColor: border, backgroundColor: bg }]}>
      <TouchableOpacity
        style={[styles.audioPlayBtn, { backgroundColor: playing ? 'rgba(244,33,46,0.12)' : 'rgba(29,155,240,0.12)' }]}
        onPress={onToggle}
        disabled={busy}
        activeOpacity={0.85}
      >
        <Ionicons name={playing ? 'pause' : 'play'} size={18} color={playing ? '#F4212E' : '#1d9bf0'} />
      </TouchableOpacity>
      <View style={styles.audioCardBody}>
        <Text style={[styles.audioName, { color: isDark ? '#E7E9EA' : '#0F1419' }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={[styles.audioTimelineTrack, { backgroundColor: isDark ? '#0c0f14' : '#E5E7EB' }]}>
          <View style={[styles.audioTimelineFill, { width: `${Math.round(prog * 100)}%` }]} />
        </View>
        <View style={styles.audioTimeRow}>
          <Text style={[styles.audioTimeTxt, { color: isDark ? '#8B98A5' : '#536471' }]}>{formatMediaDurationMs(pos)}</Text>
          <Text style={[styles.audioTimeTxt, { color: isDark ? '#8B98A5' : '#536471' }]}>
            {total > 0 ? formatMediaDurationMs(total) : '—:—'}
          </Text>
        </View>
      </View>
    </View>
  );
}

function useRemoteAudioDuration(uri) {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let snd;
    (async () => {
      try {
        const { sound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: false });
        snd = sound;
        const st = await sound.getStatusAsync();
        if (!cancelled && st.isLoaded && typeof st.durationMillis === 'number' && st.durationMillis > 0) {
          setMs(st.durationMillis);
        }
      } catch {
        /* ignore */
      } finally {
        if (snd) await snd.unloadAsync().catch(() => {});
      }
    })();
    return () => {
      cancelled = true;
      if (snd) snd.unloadAsync().catch(() => {});
    };
  }, [uri]);
  return ms;
}

function parseLegacyContactShare(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const lines = raw.split('\n').map((l) => l.trim());
  if (lines[0] !== '📇 Contact') return null;
  const name = lines[1] || 'Contact';
  let phone = null;
  let email = null;
  for (let i = 2; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith('📞')) phone = line.replace(/^📞\s*/, '').trim() || null;
    if (line.startsWith('✉️')) email = line.replace(/^✉️\s*/, '').trim() || null;
  }
  return { name, phone, email };
}

/** Send time on each bubble — clock only. Calendar day appears once per day in the list divider above that day's messages. */
function formatMessageSentAt(value) {
  if (!value) return '';
  const d = value?.toDate ? value.toDate() : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function toMessageDate(value) {
  if (!value) return null;
  const d = value?.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Calendar day in local TZ — stable string for grouping. */
function calendarDayKey(value) {
  const d = toMessageDate(value);
  if (!d) return null;
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${y}-${mo}-${da}`;
}

/** Heading for date divider row (group + DM). */
function formatChatDateDividerLabel(value) {
  const d = toMessageDate(value);
  if (!d) return '';
  const now = new Date();
  const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOf(now) - startOf(d)) / (24 * 60 * 60 * 1000));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

/** Inserts synthetic date rows before the first message of each calendar day (messages oldest → newest). */
function buildMessagesWithDateDividers(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return messages;
  const out = [];
  let lastDayKey = null;
  for (let i = 0; i < messages.length; i += 1) {
    const msg = messages[i];
    const dayKey = calendarDayKey(msg?.createdAt);
    if (dayKey && dayKey !== lastDayKey) {
      out.push({
        _rowKind: 'dateDivider',
        id: `date-divider-${dayKey}-${i}`,
        dateLabel: formatChatDateDividerLabel(msg.createdAt),
      });
      lastDayKey = dayKey;
    }
    out.push(msg);
  }
  return out;
}

/** Shiny hairline above and below; day label centered (matches chat row separators). */
function ChatDateDividerRow({ label, isDark }) {
  if (!String(label || '').trim()) return null;
  const subtle = isDark ? '#8B98A5' : '#64748b';
  return (
    <View style={styles.dateDividerWrap} accessibilityRole="text" accessibilityLabel={label}>
      <ShinyChatHairline isDark={isDark} />
      <View style={styles.dateDividerMid}>
        <Text style={[styles.dateDividerTxt, { color: subtle }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <ShinyChatHairline isDark={isDark} />
    </View>
  );
}

function ViewOnceWaStrip({ kind, isDark, busy, hint }) {
  const icon = kind === 'image' ? 'image-outline' : kind === 'video' ? 'videocam' : 'mic';
  const label = kind === 'image' ? 'Photo' : kind === 'video' ? 'Video' : 'Voice';
  const border = isDark ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.55)';
  const bg = isDark ? 'rgba(18,20,24,0.98)' : 'rgba(255,255,255,0.96)';
  return (
    <View style={[styles.viewOnceStrip, { borderColor: border, backgroundColor: bg }]}>
      <View style={[styles.viewOnceStripThumb, { backgroundColor: isDark ? '#0c0f14' : '#e8eef5' }]}>
        <Ionicons name={icon} size={20} color="#1d9bf0" />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.viewOnceStripTitle, { color: isDark ? '#F7F9F9' : '#0F1419' }]}>{label}</Text>
        <Text style={[styles.viewOnceStripHint, { color: isDark ? '#8B98A5' : '#536471' }]} numberOfLines={1}>
          {busy ? 'Opening…' : hint || 'View once'}
        </Text>
      </View>
      <View style={styles.viewOnceStripBadge}>
        <Text style={styles.viewOnceStripBadgeTxt}>1</Text>
      </View>
    </View>
  );
}

function ViewOnceExpiredPill({ isDark, label }) {
  const border = isDark ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.55)';
  const bg = isDark ? 'rgba(18,20,24,0.98)' : 'rgba(241,245,249,0.98)';
  const fg = isDark ? '#94a3b8' : '#64748b';
  return (
    <View style={[styles.viewOnceStrip, { borderColor: border, backgroundColor: bg, opacity: 0.92 }]}>
      <Ionicons name="eye-off-outline" size={20} color={fg} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.viewOnceStripTitle, { color: isDark ? '#E7E9EA' : '#0F1419' }]}>Opened</Text>
        <Text style={[styles.viewOnceStripHint, { color: fg }]} numberOfLines={2}>
          {label || 'View once · no longer available'}
        </Text>
      </View>
    </View>
  );
}

/**
 * Full-screen preview on the device surface only (nothing inline in the chat row).
 * Receivers: closing runs `onRequestClose` which records consumption — they cannot reopen from the thread.
 */
function ViewOnceReaderPreviewModal({ visible, onRequestClose, stripKind, url, name, closeBusy, isMine }) {
  const insets = useSafeAreaInsets();
  const soundRef = useRef(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const fg = '#F7F9F9';
  const mediaMaxH = Math.max(220, SCREEN_H - insets.top - insets.bottom - 96);

  useEffect(() => {
    if (!visible) {
      const s = soundRef.current;
      soundRef.current = null;
      if (s) s.unloadAsync().catch(() => {});
      setVoicePlaying(false);
    }
  }, [visible]);

  const toggleVoice = useCallback(async () => {
    if (!url) return;
    try {
      if (soundRef.current) {
        const st = await soundRef.current.getStatusAsync();
        if (st?.isLoaded && st.isPlaying) {
          await soundRef.current.pauseAsync();
          setVoicePlaying(false);
          return;
        }
        if (st?.isLoaded) {
          await soundRef.current.playAsync();
          setVoicePlaying(true);
          return;
        }
      }
      const { sound } = await Audio.Sound.createAsync(
        { uri: url },
        { shouldPlay: true },
        (status) => {
          if (status?.didJustFinish) setVoicePlaying(false);
        }
      );
      soundRef.current = sound;
      setVoicePlaying(true);
    } catch {
      Alert.alert('Voice', 'Could not play this voice note.');
    }
  }, [url]);

  if (!visible) return null;

  const hint = isMine
    ? 'Preview on full screen. Recipients open once, then it is gone for them in chat.'
    : 'Tap Done when finished — it will not show in this chat for you again.';

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="fade"
      statusBarTranslucent
      {...(Platform.OS === 'ios' ? { presentationStyle: 'fullScreen' } : {})}
      onRequestClose={onRequestClose}
    >
      <View style={[styles.viewOnceModalRoot, { paddingBottom: insets.bottom + 8 }]}>
        <View style={[styles.viewOnceModalHeaderPad, { paddingTop: insets.top + 6 }]}>
          <View style={styles.viewOnceModalTopBar}>
            <Text style={[styles.viewOnceModalTitle, { color: fg }]}>View once</Text>
            <TouchableOpacity
              onPress={onRequestClose}
              disabled={closeBusy}
              style={[styles.viewOnceModalDoneBtn, { opacity: closeBusy ? 0.5 : 1 }]}
              hitSlop={12}
            >
              {closeBusy ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.viewOnceModalDoneTxt}>Done</Text>
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.viewOnceModalHint}>{hint}</Text>
        </View>

        <View style={styles.viewOnceModalBody}>
          {stripKind === 'image' ? (
            <ScrollView
              maximumZoomScale={3}
              minimumZoomScale={1}
              contentContainerStyle={[styles.viewOnceModalImageScroll, { minHeight: mediaMaxH }]}
            >
              <Image
                source={{ uri: url }}
                style={[styles.viewOnceModalImage, { width: SCREEN_W, height: mediaMaxH }]}
                resizeMode="contain"
              />
            </ScrollView>
          ) : null}
          {stripKind === 'video' ? (
            <Video
              source={{ uri: url }}
              style={[styles.viewOnceModalVideo, { width: SCREEN_W, height: mediaMaxH }]}
              resizeMode={ResizeMode.CONTAIN}
              useNativeControls
              shouldPlay
              isLooping={false}
            />
          ) : null}
          {stripKind === 'voice' ? (
            <View style={[styles.viewOnceModalVoiceCard, { borderColor: 'rgba(255,255,255,0.2)', marginHorizontal: 16 }]}>
              <TouchableOpacity onPress={toggleVoice} style={styles.viewOnceModalVoicePlay}>
                <Ionicons name={voicePlaying ? 'pause' : 'play'} size={28} color="#1d9bf0" />
              </TouchableOpacity>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.viewOnceModalVoiceTitle, { color: fg }]} numberOfLines={1}>
                  Voice note
                </Text>
                <Text style={{ color: 'rgba(255,255,255,0.55)', fontSize: 12, marginTop: 4 }} numberOfLines={2}>
                  {name || 'Audio'}
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

/**
 * View-once: only a slim strip in the thread — media exists on the full phone surface inside a Modal.
 * Receivers: closing the modal records consumption; they never see the media in the row again.
 */
function ViewOnceMediaGate({
  att,
  attIndex,
  isMine,
  isDark,
  myUid,
  messageId,
  collectionName,
  renderOpenMedia,
  expiredLabel,
}) {
  const eligible = isAttachmentViewOnceEligible(att);
  const stripKind = getViewOnceStripKind(att);
  const url = String(att?.url || '').trim();
  const name = String(att?.name || '');
  const [serverOpened, setServerOpened] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [closeBusy, setCloseBusy] = useState(false);
  const closeBusyRef = useRef(false);

  useEffect(() => {
    setPreviewOpen(false);
  }, [messageId, attIndex]);

  const receiptRef = useMemo(() => {
    if (!eligible || isMine || !messageId || !myUid || !collectionName) return null;
    return doc(db, collectionName, messageId, VIEW_ONCE_RECEIPTS, myUid);
  }, [eligible, isMine, messageId, myUid, collectionName]);

  useEffect(() => {
    if (!receiptRef) {
      setServerOpened(false);
      return undefined;
    }
    const unsub = onSnapshot(
      receiptRef,
      (snap) => {
        const o = snap.data()?.opened || {};
        setServerOpened(!!o[String(attIndex)]);
      },
      () => {}
    );
    return () => unsub();
  }, [receiptRef, attIndex]);

  const finishPreview = useCallback(async () => {
    if (isMine) {
      setPreviewOpen(false);
      return;
    }
    if (!eligible || !collectionName || !messageId || !myUid) return;
    if (closeBusyRef.current) return;
    closeBusyRef.current = true;
    setCloseBusy(true);
    try {
      await markChatAttachmentViewOnceOpened(db, collectionName, messageId, myUid, attIndex);
      setPreviewOpen(false);
    } catch (e) {
      Alert.alert('View once', e?.message || 'Could not save. Try again.');
    } finally {
      closeBusyRef.current = false;
      setCloseBusy(false);
    }
  }, [isMine, eligible, collectionName, messageId, myUid, attIndex]);

  if (!eligible) {
    return <>{renderOpenMedia({ showActions: true, loopVideo: true })}</>;
  }

  // Receiver: opened in Firestore → never show media again for this user (others use their own receipt docs).
  if (!isMine && serverOpened) {
    return <ViewOnceExpiredPill isDark={isDark} label={expiredLabel} />;
  }

  const stripHint = isMine ? 'Tap for full screen' : 'Tap to view · once';
  const a11y = isMine ? 'Open your view once message full screen' : 'Open view once message';

  return (
    <>
      <Pressable onPress={() => setPreviewOpen(true)} accessibilityRole="button" accessibilityLabel={a11y}>
        {isMine ? (
          <>
            <View style={styles.viewOnceSenderBadge}>
              <Ionicons name="eye-off-outline" size={12} color={isDark ? '#94a3b8' : '#64748b'} />
              <Text style={[styles.viewOnceSenderBadgeTxt, { color: isDark ? '#94a3b8' : '#64748b' }]}>View once</Text>
            </View>
            <ViewOnceWaStrip kind={stripKind} isDark={isDark} hint={stripHint} />
          </>
        ) : (
          <ViewOnceWaStrip kind={stripKind} isDark={isDark} hint={stripHint} />
        )}
      </Pressable>
      <ViewOnceReaderPreviewModal
        visible={previewOpen}
        isMine={isMine}
        stripKind={stripKind}
        url={url}
        name={name}
        closeBusy={closeBusy}
        onRequestClose={finishPreview}
      />
    </>
  );
}

function aggregateReactions(reactionsByUser, myUid) {
  const map = {};
  if (!reactionsByUser || typeof reactionsByUser !== 'object') return [];
  Object.entries(reactionsByUser).forEach(([uid, emoji]) => {
    if (!emoji) return;
    if (!map[emoji]) map[emoji] = { count: 0, mine: false };
    map[emoji].count += 1;
    if (uid === myUid) map[emoji].mine = true;
  });
  return Object.entries(map).map(([emoji, v]) => ({ emoji, ...v }));
}

/** Same blue as the "My privates" header control — action icons and counts. */
const PRIVATE_PILL_ACCENT = '#1d9bf0';

function ChatAttachmentFileViewerModal({ visible, url, name, isDarkMode, insets, onClose, onDownload }) {
  const [uiLoading, setUiLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (visible) {
      setUiLoading(true);
      setLoadError(false);
    }
  }, [visible, url]);

  const viewerUri = useMemo(() => {
    const u = String(url || '').trim();
    if (!u.startsWith('http')) return '';
    return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(u)}`;
  }, [url]);

  const bg = isDarkMode ? '#0f1419' : '#ffffff';
  const fg = isDarkMode ? '#F7F9F9' : '#0F1419';
  const sub = isDarkMode ? '#8B98A5' : '#536471';

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
      {...(Platform.OS === 'ios' ? { presentationStyle: 'pageSheet' } : {})}
    >
      <View style={[styles.chatFileViewerRoot, { backgroundColor: bg, paddingBottom: insets.bottom }]}>
        <View
          style={[
            styles.chatFileViewerHeader,
            {
              paddingTop: Math.max(insets.top, 8),
              borderBottomColor: isDarkMode ? '#38444d' : '#e5e7eb',
            },
          ]}
        >
          <TouchableOpacity onPress={onClose} style={styles.chatFileViewerHeaderBtn} hitSlop={12}>
            <Ionicons name="close" size={26} color={fg} />
          </TouchableOpacity>
          <Text style={[styles.chatFileViewerTitle, { color: fg }]} numberOfLines={1}>
            {name || 'File'}
          </Text>
          <TouchableOpacity onPress={onDownload} style={styles.chatFileViewerHeaderBtn} hitSlop={12}>
            <Ionicons name="download-outline" size={24} color="#1d9bf0" />
          </TouchableOpacity>
        </View>

        <View style={styles.chatFileViewerBody}>
          {!viewerUri ? (
            <View style={styles.chatFileViewerCenter}>
              <Text style={{ color: sub }}>This file cannot be opened.</Text>
            </View>
          ) : loadError ? (
            <View style={styles.chatFileViewerCenter}>
              <Ionicons name="document-text-outline" size={48} color="#1d9bf0" />
              <Text style={[styles.chatFileViewerErrorTitle, { color: fg }]}>Preview unavailable</Text>
              <Text style={[styles.chatFileViewerErrorSub, { color: sub }]}>Use the download button above to save or open the file.</Text>
            </View>
          ) : (
            <>
              {uiLoading ? (
                <View style={[StyleSheet.absoluteFillObject, styles.chatFileViewerCenter, styles.chatFileViewerLoader]}>
                  <ActivityIndicator size="large" color="#1d9bf0" />
                </View>
              ) : null}
              <WebView
                source={{ uri: viewerUri }}
                style={styles.chatFileViewerWeb}
                javaScriptEnabled
                domStorageEnabled
                originWhitelist={['*']}
                onLoadStart={() => setUiLoading(true)}
                onLoadEnd={() => setUiLoading(false)}
                onError={() => {
                  setUiLoading(false);
                  setLoadError(true);
                }}
              />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

/** Horizontal swipe past this (dp) starts competing with vertical list scroll. */
const CHAT_SWIPE_REPLY_ACTIVE_X = 24;
/** Commit swipe-to-reply when finger passes this translationX (dp). */
const CHAT_SWIPE_REPLY_COMMIT_X = 56;
const CHAT_SWIPE_REPLY_MAX_DRAG = 80;

function truncateForReshareSnapshot(s, max) {
  const t = String(s || '').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Plain snapshot stored on the new message (Firestore-safe size, one nested quote max). */
function buildReshareEmbedSnapshot(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const mid = String(msg.id || '').trim() || null;
  const base = {
    uid: msg.uid,
    displayName: msg.displayName,
    handle: msg.handle,
    profilePhotoUrl: msg.profilePhotoUrl,
    programLabel: msg.programLabel,
    text: truncateForReshareSnapshot(msg.text, 1400),
    attachments: Array.isArray(msg.attachments) ? msg.attachments.slice(0, 14) : [],
    replyToId: msg.replyToId || null,
    replySnippet: msg.replySnippet ? truncateForReshareSnapshot(msg.replySnippet, 220) : null,
    replyAuthorName: msg.replyAuthorName || null,
    /** Original Firestore message id — used for view-once receipts + poll votes when rendering this embed. */
    sourceMessageId: mid,
  };
  if (msg.reshareEmbed && typeof msg.reshareEmbed === 'object') {
    const inner = msg.reshareEmbed;
    const innerSource = String(inner.sourceMessageId || '').trim() || null;
    return {
      ...base,
      reshareEmbed: {
        uid: inner.uid,
        displayName: inner.displayName,
        handle: inner.handle,
        profilePhotoUrl: inner.profilePhotoUrl,
        programLabel: inner.programLabel,
        text: truncateForReshareSnapshot(inner.text, 900),
        attachments: Array.isArray(inner.attachments) ? inner.attachments.slice(0, 10) : [],
        replyToId: inner.replyToId || null,
        replySnippet: inner.replySnippet ? truncateForReshareSnapshot(inner.replySnippet, 220) : null,
        replyAuthorName: inner.replyAuthorName || null,
        sourceMessageId: innerSource,
      },
    };
  }
  return base;
}

function isChatVideoAttachment(att) {
  if (!att?.url) return false;
  const mime = String(att.mimeType || '');
  return att.type === 'video' || mime.startsWith('video/');
}

/**
 * Renders image / video / voice / poll / file attachments for a chat row or inside a reshare embed.
 * `videoKeyPrefix` + `:${idx}` must match `onChatViewableItemsChanged` keys for autoplay.
 */
function renderChatAttachments({
  attachments,
  rowReactKeyPrefix,
  viewOnceMessageId,
  pollMessageId,
  attachmentOwnerUid,
  myUid,
  isDark,
  videoKeyPrefix,
  activeVideoKeysStr,
  chatMessagesCollection,
  onLightbox,
  onSaveMedia,
  onVotePoll,
  onOpenChatFile,
  playAttachmentAudio,
  audioPlayingKey,
  audioBusy,
  audioMeter,
}) {
  const flat = Array.isArray(attachments) ? attachments : [];
  if (!flat.length) return null;
  const attOwnerIsMe = attachmentOwnerUid === myUid;
  const voMsgId = String(viewOnceMessageId || '').trim() || String(rowReactKeyPrefix || '').trim();
  const pollMid = String(pollMessageId || '').trim() || voMsgId;

  return flat.map((att, idx) => {
    const key = `${rowReactKeyPrefix}-a-${idx}`;

    if (att?.type === 'contact' && att?.contact) {
      const c = att.contact;
      const cn = String(c.name || 'Contact').trim();
      return (
        <View
          key={key}
          style={[
            styles.contactShareCard,
            { borderColor: isDark ? '#38444d' : '#CFD9DE', backgroundColor: isDark ? '#16181C' : '#F8FAFC' },
          ]}
        >
          <View style={styles.contactShareHeader}>
            <Ionicons name="person-circle-outline" size={22} color="#1d9bf0" />
            <Text style={[styles.contactShareTitle, { color: isDark ? '#F7F9F9' : '#0F1419' }]}>Contact</Text>
          </View>
          <Text style={[styles.contactShareName, { color: isDark ? '#E7E9EA' : '#0F1419' }]} numberOfLines={2}>
            {cn}
          </Text>
          {!!c.phone && (
            <View style={styles.contactShareRow}>
              <Ionicons name="call-outline" size={16} color={isDark ? '#8B98A5' : '#536471'} />
              <Text style={[styles.contactShareMeta, { color: isDark ? '#E7E9EA' : '#0F1419' }]}>{c.phone}</Text>
            </View>
          )}
          {!!c.email && (
            <View style={styles.contactShareRow}>
              <Ionicons name="mail-outline" size={16} color={isDark ? '#8B98A5' : '#536471'} />
              <Text style={[styles.contactShareMeta, { color: isDark ? '#E7E9EA' : '#0F1419' }]}>{c.email}</Text>
            </View>
          )}
        </View>
      );
    }

    if (att?.type === 'poll' && att?.poll) {
      const poll = att.poll || {};
      const question = String(poll.question || '').trim();
      const options = Array.isArray(poll.options) ? poll.options : [];
      const counts = Array.isArray(poll.counts) ? poll.counts : options.map(() => 0);
      const votersByUid = poll.votersByUid || {};
      const myVoteRaw = votersByUid?.[myUid];
      const myVote = Number.isFinite(myVoteRaw) ? myVoteRaw : null;
      const total = counts.reduce((a, b) => a + (Number(b) || 0), 0);

      return (
        <View
          key={key}
          style={[
            styles.pollCard,
            { borderColor: isDark ? '#38444d' : '#CFD9DE', backgroundColor: isDark ? '#16181C' : '#F8FAFC' },
          ]}
        >
          <View style={styles.pollHeaderRow}>
            <Ionicons name="bar-chart" size={18} color="#1d9bf0" />
            <Text style={[styles.pollTitle, { color: isDark ? '#F7F9F9' : '#0F1419' }]} numberOfLines={2}>
              {question || 'Poll'}
            </Text>
          </View>
          <View style={styles.pollOptionsWrap}>
            {options.map((opt, oi) => {
              const c = Number(counts[oi]) || 0;
              const pct = total > 0 ? c / total : 0;
              const picked = myVote === oi;
              return (
                <TouchableOpacity
                  key={`${key}-o-${oi}`}
                  style={[
                    styles.pollOptionRow,
                    { borderColor: isDark ? '#2F3336' : '#E5E7EB' },
                    picked && styles.pollOptionPicked,
                  ]}
                  onPress={() => onVotePoll?.(pollMid, oi)}
                  activeOpacity={0.85}
                >
                  <View style={styles.pollOptionTop}>
                    <Text style={[styles.pollOptionText, { color: isDark ? '#E7E9EA' : '#0F1419' }]} numberOfLines={2}>
                      {String(opt || '').trim() || `Option ${oi + 1}`}
                    </Text>
                    <Text style={[styles.pollCountText, { color: isDark ? '#8B98A5' : '#536471' }]}>{c}</Text>
                  </View>
                  <View style={[styles.pollBarTrack, { backgroundColor: isDark ? '#0c0f14' : '#E5E7EB' }]}>
                    <View style={[styles.pollBarFill, { width: `${Math.round(pct * 100)}%`, backgroundColor: '#1d9bf0' }]} />
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={[styles.pollMeta, { color: isDark ? '#71767B' : '#536471' }]}>
            {total} vote{total === 1 ? '' : 's'} {myVote !== null ? '· Tap to change / unvote' : '· Tap to vote'}
          </Text>
        </View>
      );
    }

    const url = att?.url;
    if (!url) return null;
    const mime = att.mimeType || '';
    const isImage = att.type === 'image' || mime.startsWith('image/');
    const isVideo = att.type === 'video' || mime.startsWith('video/');
    const name = att.name || 'attachment';
    const isAudio = mime.startsWith('audio/');

    if (isImage) {
      return (
        <ViewOnceMediaGate
          key={key}
          att={att}
          attIndex={idx}
          isMine={attOwnerIsMe}
          isDark={isDark}
          myUid={myUid}
          messageId={voMsgId}
          collectionName={chatMessagesCollection}
          expiredLabel="This photo was sent as view once."
          renderOpenMedia={({ showActions }) => (
            <InlineFeedImage
              url={url}
              mime={mime}
              name={name}
              storedW={att.width}
              storedH={att.height}
              onLightbox={onLightbox}
              onSaveMedia={onSaveMedia}
              showActions={showActions}
            />
          )}
        />
      );
    }
    if (isVideo) {
      const vKey = `${videoKeyPrefix}:${idx}`;
      const inViewport =
        typeof activeVideoKeysStr === 'string' &&
        activeVideoKeysStr.length > 0 &&
        activeVideoKeysStr.split('|').includes(vKey);
      return (
        <ViewOnceMediaGate
          key={key}
          att={att}
          attIndex={idx}
          isMine={attOwnerIsMe}
          isDark={isDark}
          myUid={myUid}
          messageId={voMsgId}
          collectionName={chatMessagesCollection}
          expiredLabel="This video was sent as view once."
          renderOpenMedia={({ showActions, loopVideo }) => (
            <InlineFeedVideo
              url={url}
              mime={mime}
              name={name}
              storedW={att.width}
              storedH={att.height}
              inViewport={inViewport}
              onLightbox={onLightbox}
              onSaveMedia={onSaveMedia}
              showActions={showActions}
              loopVideo={loopVideo}
            />
          )}
        />
      );
    }
    if (isAudio) {
      const playing = audioPlayingKey === key;
      const isVoiceNote =
        att.kind === 'voiceNote' || /^voice-/i.test(String(name || '')) || String(name || '').toLowerCase() === 'vc.m4a';
      const audioTitle = isVoiceNote ? 'Voice note' : name;
      return (
        <ViewOnceMediaGate
          key={key}
          att={att}
          attIndex={idx}
          isMine={attOwnerIsMe}
          isDark={isDark}
          myUid={myUid}
          messageId={voMsgId}
          collectionName={chatMessagesCollection}
          expiredLabel="This voice note was sent as view once."
          renderOpenMedia={() => (
            <ChatAudioAttachmentRow
              attKey={key}
              url={url}
              title={audioTitle}
              isDark={isDark}
              playing={playing}
              busy={audioBusy}
              onToggle={() => playAttachmentAudio(key, url)}
              meterKey={audioMeter.key}
              meterPos={audioMeter.positionMillis}
              meterDur={audioMeter.durationMillis}
            />
          )}
        />
      );
    }
    return (
      <View key={key} style={styles.chatFilePreviewWrap}>
        <FilePreviewCard
          compact
          showCloudButton={false}
          file={{
            name,
            url,
            previewUrl: url,
            fileType: inferChatFileTypeForPreview(mime, name),
            size: formatChatBytes(att.size),
          }}
          isDarkMode={isDark}
          onPress={() => {
            const u = String(url || '').trim();
            if (!u.startsWith('http')) {
              Alert.alert('Open', 'This file is not available to open.');
              return;
            }
            if (Platform.OS === 'web') {
              Linking.openURL(u).catch(() => Alert.alert('Open', 'Could not open this file.'));
              return;
            }
            onOpenChatFile?.({ url: u, name, mimeType: mime });
          }}
          onDownload={() => onSaveMedia(url, name, mime, 'file')}
        />
      </View>
    );
  });
}

export function ChatMessageRow({
  item,
  isMine,
  isDark,
  myUid,
  onReply,
  onToggleReaction,
  onDelete,
  onOpenReactionPicker,
  onLightbox,
  onSaveMedia,
  onVotePoll,
  parentLookup,
  activeVideoKeysStr = '',
  onInvitePrivate,
  onOpenUserProfile,
  chatMessagesCollection,
  onOpenChatFile,
  onStartEdit,
  onReshare,
}) {
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioPlayingKey, setAudioPlayingKey] = useState(null);
  const [audioMeter, setAudioMeter] = useState({ key: null, positionMillis: 0, durationMillis: 0 });
  const audioSoundRef = useRef(null);

  const replyParent = item.replyToId ? parentLookup.get(item.replyToId) : null;
  const reactions = aggregateReactions(item.reactionsByUser, myUid);
  const replyCount = Number(item.replyCount) || 0;
  const reshareCount = Number(item.reshareCount) || 0;
  const totalReactionCount = reactions.reduce((sum, r) => sum + (r.count || 0), 0);
  const inviteTapCount = Number(item.inviteTapCount) || 0;
  const sentAtLabel = formatMessageSentAt(item.createdAt);
  const legacyContact = parseLegacyContactShare(item.text);
  const photo = String(item.profilePhotoUrl || '').trim();
  const initials = String(item.displayName || '?')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  useEffect(() => {
    return () => {
      const s = audioSoundRef.current;
      audioSoundRef.current = null;
      if (s) s.unloadAsync().catch(() => {});
    };
  }, []);

  const playAttachmentAudio = useCallback(
    async (key, uri) => {
      if (!uri || audioBusy) return;
      setAudioBusy(true);
      try {
        const currentKey = audioPlayingKey;
        const current = audioSoundRef.current;
        if (current && currentKey === key) {
          const st = await current.getStatusAsync();
          if (st?.isLoaded && st.isPlaying) {
            await current.pauseAsync();
            setAudioPlayingKey(null);
            return;
          }
          await current.playAsync();
          setAudioPlayingKey(key);
          return;
        }

        if (current) {
          await current.unloadAsync();
          audioSoundRef.current = null;
        }

        setAudioMeter({ key, positionMillis: 0, durationMillis: 0 });

        const { sound } = await Audio.Sound.createAsync(
          { uri },
          { shouldPlay: true },
          (status) => {
            if (status?.didJustFinish) {
              setAudioPlayingKey(null);
              setAudioMeter({ key: null, positionMillis: 0, durationMillis: 0 });
              return;
            }
            if (status?.isLoaded) {
              setAudioMeter({
                key,
                positionMillis: status.positionMillis ?? 0,
                durationMillis: status.durationMillis ?? 0,
              });
            }
          }
        );
        audioSoundRef.current = sound;
        setAudioPlayingKey(key);
      } catch {
        setAudioPlayingKey(null);
        setAudioMeter({ key: null, positionMillis: 0, durationMillis: 0 });
      } finally {
        setAudioBusy(false);
      }
    },
    [audioBusy, audioPlayingKey]
  );

  const swipeDragX = useRef(new Animated.Value(0)).current;
  const lastSwipeTxRef = useRef(0);

  const springSwipeRowBack = useCallback(() => {
    Animated.spring(swipeDragX, {
      toValue: 0,
      useNativeDriver: false,
      friction: 9,
      tension: 300,
    }).start();
  }, [swipeDragX]);

  const onReplySwipeGesture = useCallback(
    (e) => {
      const dx = e.nativeEvent.translationX;
      lastSwipeTxRef.current = dx;
      if (dx > 0) {
        swipeDragX.setValue(Math.min(dx, CHAT_SWIPE_REPLY_MAX_DRAG));
      } else {
        swipeDragX.setValue(dx * 0.08);
      }
    },
    [swipeDragX]
  );

  const onReplySwipeStateChange = useCallback(
    (e) => {
      const { state, oldState } = e.nativeEvent;
      if (oldState === State.ACTIVE) {
        if (state === State.END || state === State.CANCELLED || state === State.FAILED) {
          if (lastSwipeTxRef.current >= CHAT_SWIPE_REPLY_COMMIT_X) {
            onReply({
              id: item.id,
              displayName: item.displayName,
              text: item.text,
              attachments: item.attachments,
            });
            try {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            } catch {
              /* optional */
            }
          }
          springSwipeRowBack();
        }
      }
    },
    [item, onReply, springSwipeRowBack]
  );

  return (
    <PanGestureHandler
      onGestureEvent={onReplySwipeGesture}
      onHandlerStateChange={onReplySwipeStateChange}
      activeOffsetX={CHAT_SWIPE_REPLY_ACTIVE_X}
      failOffsetY={[-14, 14]}
    >
      <Animated.View style={[styles.chatRowStack, { transform: [{ translateX: swipeDragX }] }]}>
      <View style={[styles.row, isMine && styles.rowMine, { paddingHorizontal: 10 }]}>
      {item.replyToId ? <ShinyVerticalRail isDark={isDark} style={styles.threadRail} /> : <View style={styles.threadRailSpacer} />}

      <View style={styles.avatarCol}>
        <TouchableOpacity
          {...QUICK_TOUCH}
          activeOpacity={onOpenUserProfile && item.uid ? 0.76 : 1}
          disabled={!onOpenUserProfile || !item.uid}
          onPress={() => onOpenUserProfile?.(item.uid)}
          hitSlop={onOpenUserProfile && item.uid ? { top: 6, bottom: 6, left: 4, right: 4 } : undefined}
          accessibilityRole={onOpenUserProfile && item.uid ? 'button' : undefined}
          accessibilityLabel={onOpenUserProfile && item.uid ? `View ${item.displayName || 'member'} in Users` : undefined}
        >
          {photo ? (
            <Image source={{ uri: photo }} style={styles.avatarImg} />
          ) : (
            <View style={[styles.avatarFallback, { backgroundColor: '#1d9bf0' }]}>
              <Text style={styles.avatarFallbackTxt}>{initials}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <View style={[styles.bubbleWrap, isMine && styles.bubbleWrapMine]}>
      <Pressable
        onLongPress={() =>
          onReply({
            id: item.id,
            displayName: item.displayName,
            text: item.text,
            attachments: item.attachments,
          })
        }
        delayLongPress={440}
      >
        <View style={styles.nameRow}>
          <View style={styles.nameRowMain}>
            <Text style={[styles.displayName, { color: isDark ? '#F7F9F9' : '#0F1419' }]} numberOfLines={1}>
              {item.displayName || 'Member'}
            </Text>
            {!!item.programLabel && (
              <Text style={[styles.program, { color: isDark ? '#8B98A5' : '#536471' }]} numberOfLines={1}>
                <Text style={[styles.dot, { color: isDark ? '#71767B' : '#536471' }]}> · </Text>
                {item.programLabel}
              </Text>
            )}
          </View>
          {sentAtLabel || (isMine && item.editedAt) ? (
            <Text
              style={[
                styles.messageSentAtInline,
                { color: isDark ? '#71767B' : '#64748b' },
              ]}
              numberOfLines={1}
            >
              {sentAtLabel ? `${sentAtLabel}${isMine && item.editedAt ? ' · Edited' : ''}` : isMine && item.editedAt ? 'Edited' : ''}
            </Text>
          ) : null}
        </View>

        {(item.replyToId || item.replySnippet) && (
          <ShinyBorderFrame isDark={isDark} borderRadius={10} borderWidth={1} style={styles.replyPreviewFrame}>
            <View style={styles.replyPreviewInner}>
              <ShinyVerticalRail isDark={isDark} style={styles.replyLineRail} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.replyAuthor, { color: '#1d9bf0' }]} numberOfLines={1}>
                  Replying to {item.replyAuthorName || replyParent?.displayName || 'message'}
                </Text>
                <Text style={[styles.replySnippet, { color: isDark ? '#8B98A5' : '#536471' }]} numberOfLines={2}>
                  {item.replySnippet || replyParent?.text || (replyParent?.attachments?.length ? 'Media' : '')}
                </Text>
              </View>
            </View>
          </ShinyBorderFrame>
        )}

        {item.reshareEmbed ? (
          <>
            {!!item.text && (
              <Text style={[styles.body, { color: isDark ? '#E7E9EA' : '#0F1419' }]}>{item.text}</Text>
            )}
            <ReshareEmbedCard
              embed={item.reshareEmbed}
              isDark={isDark}
              renderAttachments={(emb, depth) =>
                renderChatAttachments({
                  attachments: emb?.attachments,
                  rowReactKeyPrefix: `${item.id}-rd${depth}`,
                  viewOnceMessageId: emb?.sourceMessageId || item.id,
                  pollMessageId: emb?.sourceMessageId || item.id,
                  attachmentOwnerUid: emb?.uid,
                  myUid,
                  isDark,
                  videoKeyPrefix: depth === 0 ? `${item.id}:reshare` : `${item.id}:reshare${depth}`,
                  activeVideoKeysStr,
                  chatMessagesCollection,
                  onLightbox,
                  onSaveMedia,
                  onVotePoll,
                  onOpenChatFile,
                  playAttachmentAudio,
                  audioPlayingKey,
                  audioBusy,
                  audioMeter,
                })
              }
            />
          </>
        ) : (
          <>
            {legacyContact ? (
              <View
                style={[
                  styles.contactShareCard,
                  { borderColor: isDark ? '#38444d' : '#CFD9DE', backgroundColor: isDark ? '#16181C' : '#F8FAFC' },
                ]}
              >
                <View style={styles.contactShareHeader}>
                  <Ionicons name="person-circle-outline" size={22} color="#1d9bf0" />
                  <Text style={[styles.contactShareTitle, { color: isDark ? '#F7F9F9' : '#0F1419' }]}>Contact</Text>
                </View>
                <Text style={[styles.contactShareName, { color: isDark ? '#E7E9EA' : '#0F1419' }]} numberOfLines={2}>
                  {legacyContact.name}
                </Text>
                {!!legacyContact.phone && (
                  <View style={styles.contactShareRow}>
                    <Ionicons name="call-outline" size={16} color={isDark ? '#8B98A5' : '#536471'} />
                    <Text style={[styles.contactShareMeta, { color: isDark ? '#E7E9EA' : '#0F1419' }]}>{legacyContact.phone}</Text>
                  </View>
                )}
                {!!legacyContact.email && (
                  <View style={styles.contactShareRow}>
                    <Ionicons name="mail-outline" size={16} color={isDark ? '#8B98A5' : '#536471'} />
                    <Text style={[styles.contactShareMeta, { color: isDark ? '#E7E9EA' : '#0F1419' }]}>{legacyContact.email}</Text>
                  </View>
                )}
              </View>
            ) : null}

            {!!item.text && !legacyContact && (
              <Text style={[styles.body, { color: isDark ? '#E7E9EA' : '#0F1419' }]}>{item.text}</Text>
            )}
          </>
        )}

        {renderChatAttachments({
          attachments: item.attachments,
          rowReactKeyPrefix: item.id,
          viewOnceMessageId: item.id,
          pollMessageId: item.id,
          attachmentOwnerUid: item.uid,
          myUid,
          isDark,
          videoKeyPrefix: item.id,
          activeVideoKeysStr,
          chatMessagesCollection,
          onLightbox,
          onSaveMedia,
          onVotePoll,
          onOpenChatFile,
          playAttachmentAudio,
          audioPlayingKey,
          audioBusy,
          audioMeter,
        })}
      </Pressable>

        <View style={styles.actionRowOuter}>
          <View style={styles.actionRowCluster}>
            <TouchableOpacity
              {...QUICK_TOUCH}
              style={styles.actionChip}
              onPress={() => onReply({ id: item.id, displayName: item.displayName, text: item.text, attachments: item.attachments })}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
              accessibilityLabel={replyCount > 0 ? `Reply to message, ${replyCount} replies` : 'Reply to message'}
            >
              <Ionicons name="chatbubble-outline" size={17} color={PRIVATE_PILL_ACCENT} />
              <Text style={[styles.actionMetricTxt, { color: PRIVATE_PILL_ACCENT }]} allowFontScaling={false}>
                {replyCount}
              </Text>
            </TouchableOpacity>
            {typeof onReshare === 'function' && item.uid !== myUid ? (
              <TouchableOpacity
                {...QUICK_TOUCH}
                style={styles.actionChip}
                onPress={() => onReshare(item)}
                hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                accessibilityLabel={reshareCount > 0 ? `Reshare message, ${reshareCount} reshares` : 'Reshare message'}
              >
                <Ionicons name="repeat-outline" size={18} color={PRIVATE_PILL_ACCENT} />
                <Text style={[styles.actionMetricTxt, { color: PRIVATE_PILL_ACCENT }]} allowFontScaling={false}>
                  {reshareCount}
                </Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              {...QUICK_TOUCH}
              style={styles.actionChip}
              onPress={() => onOpenReactionPicker(item.id)}
              hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
              accessibilityLabel={totalReactionCount > 0 ? `Add reaction, ${totalReactionCount} reactions` : 'Add reaction'}
            >
              <Ionicons name="happy-outline" size={19} color={PRIVATE_PILL_ACCENT} />
              <Text style={[styles.actionMetricTxt, { color: PRIVATE_PILL_ACCENT }]} allowFontScaling={false}>
                {totalReactionCount}
              </Text>
            </TouchableOpacity>
          </View>
          {isMine ? (
            <View style={styles.actionRowTrailing}>
              {onStartEdit ? (
                <TouchableOpacity
                  {...QUICK_TOUCH}
                  style={styles.actionChip}
                  onPress={() => onStartEdit(item)}
                  hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                  accessibilityLabel="Edit message"
                >
                  <Ionicons name="create-outline" size={17} color={PRIVATE_PILL_ACCENT} />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                {...QUICK_TOUCH}
                style={styles.actionChip}
                onPress={() => onDelete(item.id)}
                hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
                accessibilityLabel="Delete message"
              >
                <Ionicons name="trash-outline" size={17} color="#F4212E" />
              </TouchableOpacity>
            </View>
          ) : onInvitePrivate && item.uid ? (
            <TouchableOpacity
              {...QUICK_TOUCH}
              style={styles.actionChipInviteBare}
              onPress={() => onInvitePrivate(item)}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              accessibilityLabel={
                inviteTapCount > 0 ? `Invite to private chat, ${inviteTapCount} invites` : 'Invite to private chat'
              }
            >
              <Ionicons name="git-network-outline" size={18} color={PRIVATE_PILL_ACCENT} />
              <Text style={[styles.actionChipInviteLabel, { color: PRIVATE_PILL_ACCENT }]} numberOfLines={1}>
                Invite
              </Text>
              <Text style={[styles.actionMetricTxt, { color: PRIVATE_PILL_ACCENT }]} allowFontScaling={false}>
                {inviteTapCount}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {reactions.length > 0 ? (
          <View style={styles.reactionPlainRow}>
            {reactions.map((r) => (
              <TouchableOpacity
                key={r.emoji}
                {...QUICK_TOUCH}
                style={styles.reactionBare}
                onPress={() => onToggleReaction(item.id, r.emoji)}
                accessibilityLabel={`${r.emoji} reaction, ${r.count}`}
              >
                <Text style={styles.reactionBareEmoji}>{r.emoji}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
      </View>
      </View>
      <ShinyChatHairline isDark={isDark} />
    </Animated.View>
    </PanGestureHandler>
  );
}

const ChatScreen = React.memo(
  ({ onBackPress, onOpenPrivateChats, onOpenCamChatHub, onOpenUserInDirectory, dmPeer, showCampusChatEntrySplash = true }) => {
  const insets = useSafeAreaInsets();
  const { isDarkMode } = useTheme();
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;
  const { currentUser, userDetails } = useAuth();
  const flatRef = useRef(null);
  /** Avoid jumping to latest when list content relayouts (e.g. view-once strip → opened) unless user is pinned to bottom. */
  const chatStickToBottomRef = useRef(true);
  const chatPrevContentHeightRef = useRef(0);
  /** Last vertical offset — campus + DM (saved on unmount + used for restore). */
  const chatScrollOffsetRef = useRef(0);
  /** Topmost visible real message id — keeps position when message window shifts (limit-100 churn). */
  const chatAnchorMessageIdRef = useRef(null);
  const isDmRef = useRef(false);
  const myUidRef = useRef(null);
  const dmPeerUidRef = useRef(null);
  const chatPendingRestoreYRef = useRef(null);
  const chatPendingRestoreAnchorIdRef = useRef(null);
  const chatPendingRestoreStickToBottomRef = useRef(false);
  const chatScrollToIndexFallbackYRef = useRef(null);
  const scrollPersistTimerRef = useRef(null);
  const chatRestoreAttemptedRef = useRef(false);
  const skipNextAutoScrollToEndRef = useRef(false);
  const prevMessagesLenRef = useRef(0);
  /** Last list message id we used for “incoming message” UI sound (avoid duplicate on re-render). */
  const lastRemoteMessageSoundIdRef = useRef(null);
  const recordingRef = useRef(null);
  const previewSoundRef = useRef(null);
  const stickerToggleAnim = useRef(new Animated.Value(0)).current;
  const lightboxProgress = useRef(new Animated.Value(0)).current;
  const lightboxClosingRef = useRef(false);
  const [input, setInput] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  /** When set, next send quotes this message (X-style reshare) until cleared or sent. */
  const [reshareTo, setReshareTo] = useState(null);
  /** When set, send updates this message (same Firestore doc); text only, attachments unchanged. */
  const [editingMessage, setEditingMessage] = useState(null);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [outgoingViewOnce, setOutgoingViewOnce] = useState(false);
  const [sending, setSending] = useState(false);
  const [reactionPickerForId, setReactionPickerForId] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [chatFileViewer, setChatFileViewer] = useState(null);
  const [showAttachmentSheet, setShowAttachmentSheet] = useState(false);
  const [showStickerPanel, setShowStickerPanel] = useState(false);
  const [stickerTab, setStickerTab] = useState('all');
  const [savedStickers, setSavedStickers] = useState([]);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [previewAudioUri, setPreviewAudioUri] = useState(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  /** Pipe-separated keys `messageId:attachmentIndex` for inline videos that should autoplay in the feed. */
  const [activeVideoKeysStr, setActiveVideoKeysStr] = useState('');
  /** Lifts composer above the keyboard (manual inset; reliable on Android + iOS with tab chrome hidden on chat). */
  const [keyboardBottomInset, setKeyboardBottomInset] = useState(0);
  const [dmMenuVisible, setDmMenuVisible] = useState(false);
  const [dmActionBusy, setDmActionBusy] = useState(false);
  const [inviteMessageModalItem, setInviteMessageModalItem] = useState(null);
  const [inviteMessageBusy, setInviteMessageBusy] = useState(false);
  /** Branded campus entry overlay — suppressed when returning from private flow (see MainApp). */
  const [camEntryDone, setCamEntryDone] = useState(() => !showCampusChatEntrySplash);
  /** False until scroll offset is read from AsyncStorage (campus + DM). */
  const [groupScrollStorageReady, setGroupScrollStorageReady] = useState(false);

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
  const isDm = Boolean(dmPeer?.peerUid);
  myUidRef.current = myUid ?? null;
  isDmRef.current = isDm;
  dmPeerUidRef.current = String(dmPeer?.peerUid || '').trim() || null;

  useEffect(() => {
    chatPrevContentHeightRef.current = 0;
    chatStickToBottomRef.current = true;
    lastRemoteMessageSoundIdRef.current = null;
    prevMessagesLenRef.current = 0;
  }, [isDm, dmPeer?.peerUid, myUid]);

  useEffect(() => {
    if (isDm) {
      const peer = String(dmPeer?.peerUid || '').trim();
      if (!myUid || !peer) {
        setGroupScrollStorageReady(true);
        chatPendingRestoreYRef.current = null;
        return undefined;
      }
      chatRestoreAttemptedRef.current = false;
      setGroupScrollStorageReady(false);
      let cancelled = false;
      (async () => {
        try {
          const raw = await AsyncStorage.getItem(dmChatScrollStorageKey(myUid, peer));
          if (cancelled) return;
          if (raw) {
            const parsed = JSON.parse(raw);
            const y = Number(parsed?.y);
            const stickToBottom = parsed?.stickToBottom === true;
            const anchorId = String(parsed?.anchorId || '').trim() || null;
            chatPendingRestoreStickToBottomRef.current = stickToBottom;
            if (stickToBottom) {
              chatPendingRestoreYRef.current = null;
              chatPendingRestoreAnchorIdRef.current = null;
              chatStickToBottomRef.current = true;
            } else {
              chatPendingRestoreYRef.current = Number.isFinite(y) && y >= 0 ? y : null;
              chatPendingRestoreAnchorIdRef.current = anchorId;
              if (chatPendingRestoreYRef.current != null || chatPendingRestoreAnchorIdRef.current) {
                chatStickToBottomRef.current = false;
              }
            }
          } else {
            chatPendingRestoreStickToBottomRef.current = false;
            chatPendingRestoreYRef.current = null;
            chatPendingRestoreAnchorIdRef.current = null;
          }
        } catch {
          if (!cancelled) {
            chatPendingRestoreStickToBottomRef.current = false;
            chatPendingRestoreYRef.current = null;
            chatPendingRestoreAnchorIdRef.current = null;
          }
        }
        if (!cancelled) setGroupScrollStorageReady(true);
      })();
      return () => {
        cancelled = true;
      };
    }
    if (!myUid) {
      setGroupScrollStorageReady(true);
      return undefined;
    }
    chatRestoreAttemptedRef.current = false;
    setGroupScrollStorageReady(false);
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(groupChatScrollStorageKey(myUid));
        if (cancelled) return;
        if (raw) {
          const parsed = JSON.parse(raw);
          const y = Number(parsed?.y);
          const stickToBottom = parsed?.stickToBottom === true;
          const anchorId = String(parsed?.anchorId || '').trim() || null;
          chatPendingRestoreStickToBottomRef.current = stickToBottom;
          if (stickToBottom) {
            chatPendingRestoreYRef.current = null;
            chatPendingRestoreAnchorIdRef.current = null;
            chatStickToBottomRef.current = true;
          } else {
            chatPendingRestoreYRef.current = Number.isFinite(y) && y >= 0 ? y : null;
            chatPendingRestoreAnchorIdRef.current = anchorId;
            if (chatPendingRestoreYRef.current != null || chatPendingRestoreAnchorIdRef.current) {
              chatStickToBottomRef.current = false;
            }
          }
        } else {
          chatPendingRestoreStickToBottomRef.current = false;
          chatPendingRestoreYRef.current = null;
          chatPendingRestoreAnchorIdRef.current = null;
        }
      } catch {
        if (!cancelled) {
          chatPendingRestoreStickToBottomRef.current = false;
          chatPendingRestoreYRef.current = null;
          chatPendingRestoreAnchorIdRef.current = null;
        }
      }
      if (!cancelled) setGroupScrollStorageReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [isDm, myUid, dmPeer?.peerUid]);

  useEffect(() => {
    return () => {
      if (scrollPersistTimerRef.current) {
        clearTimeout(scrollPersistTimerRef.current);
        scrollPersistTimerRef.current = null;
      }
      const uid = myUidRef.current;
      if (!uid) return;
      const y = chatScrollOffsetRef.current;
      if (!Number.isFinite(y) || y < 0) return;
      const dm = isDmRef.current;
      const peer = dmPeerUidRef.current;
      if (dm && !peer) return;
      const key = dm ? dmChatScrollStorageKey(uid, peer) : groupChatScrollStorageKey(uid);
      const anchor = chatAnchorMessageIdRef.current;
      AsyncStorage.setItem(
        key,
        JSON.stringify({
          y,
          stickToBottom: chatStickToBottomRef.current,
          ...(anchor ? { anchorId: anchor } : {}),
        })
      ).catch(() => {});
    };
  }, []);

  const scheduleChatScrollPersist = useCallback(() => {
    if (!myUid) return;
    if (scrollPersistTimerRef.current) clearTimeout(scrollPersistTimerRef.current);
    scrollPersistTimerRef.current = setTimeout(() => {
      scrollPersistTimerRef.current = null;
      const uid = myUidRef.current;
      if (!uid) return;
      const dm = isDmRef.current;
      const peer = dmPeerUidRef.current;
      if (dm && !peer) return;
      const y = chatScrollOffsetRef.current;
      if (!Number.isFinite(y) || y < 0) return;
      const key = dm ? dmChatScrollStorageKey(uid, peer) : groupChatScrollStorageKey(uid);
      const anchor = chatAnchorMessageIdRef.current;
      AsyncStorage.setItem(
        key,
        JSON.stringify({
          y,
          stickToBottom: chatStickToBottomRef.current,
          ...(anchor ? { anchorId: anchor } : {}),
        })
      ).catch(() => {});
    }, 380);
  }, [myUid]);

  const globalChat = useGlobalChat(isDm ? null : currentUser, isDm ? null : userDetails);
  const dmChat = usePrivateDm(isDm ? dmPeer.peerUid : null, currentUser, userDetails);

  const { messages, loading, error, sendMessage, toggleReaction, deleteOwnMessage, updateOwnMessage, clearMyMessagesInThread, votePoll } = isDm
    ? dmChat
    : globalChat;
  const blockDmPeer = isDm ? dmChat.blockPeer : null;
  const unblockDmPeer = isDm ? dmChat.unblockPeer : null;

  const { addPeer, peers: privateRosterPeers, removePeer } = usePrivateDmRoster(myUid, rosterSelfForMirror);

  const privateUnreadTotal = useMemo(
    () =>
      privateRosterPeers.reduce((sum, p) => {
        const n = Number(p.unreadCount);
        return sum + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
      }, 0),
    [privateRosterPeers]
  );

  const dmPeerRow = useMemo(
    () => (isDm ? privateRosterPeers.find((p) => String(p.peerUid) === String(dmPeer?.peerUid)) : null),
    [isDm, privateRosterPeers, dmPeer?.peerUid]
  );
  const pushMutedForDm = Boolean(dmPeerRow?.pushMuted);

  const toggleDmPushMute = useCallback(async () => {
    if (!isDm || !myUid || !dmPeer?.peerUid) return;
    try {
      await setDoc(
        doc(db, PRIVATE_DM_ROSTER_ROOT, myUid, 'peers', String(dmPeer.peerUid)),
        {
          peerUid: String(dmPeer.peerUid),
          displayName: String(dmPeer.displayName || 'Member').trim() || 'Member',
          handle: String(dmPeer.handle || '').trim(),
          profilePhotoUrl: String(dmPeer.profilePhotoUrl || '').trim(),
          programLabel: String(dmPeer.programLabel || '').trim(),
          pushMuted: !pushMutedForDm,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (e) {
      console.warn('toggleDmPushMute', e);
      Alert.alert('Could not update', 'Please try again.');
    }
  }, [isDm, myUid, dmPeer, pushMutedForDm]);

  const openDmMenu = useCallback(() => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      /* optional */
    }
    setDmMenuVisible(true);
  }, []);

  const closeDmMenu = useCallback(() => setDmMenuVisible(false), []);

  const openCamChatHubMenu = useCallback(() => {
    onOpenCamChatHub?.();
  }, [onOpenCamChatHub]);

  const handleClearMyDmMessages = useCallback(() => {
    closeDmMenu();
    Alert.alert(
      'Clear your messages?',
      'Only messages you sent will be permanently removed from this conversation for everyone in the thread.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            setDmActionBusy(true);
            try {
              const { deleted } = await clearMyMessagesInThread();
              Alert.alert('Done', deleted ? `${deleted} message(s) removed.` : 'No messages to clear.');
            } catch (e) {
              Alert.alert('Could not clear', e?.message || 'Try again.');
            } finally {
              setDmActionBusy(false);
            }
          },
        },
      ]
    );
  }, [closeDmMenu, clearMyMessagesInThread]);

  const handleRemoveDmFromInbox = useCallback(() => {
    closeDmMenu();
    if (!myUid || !dmPeer?.peerUid) return;
    Alert.alert(
      'Remove from private list?',
      'This chat will disappear from My privates. You can open it again from campus chat if you message each other later.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await removePeer(String(dmPeer.peerUid));
              onBackPress?.();
            } catch (e) {
              Alert.alert('Could not remove', e?.message || 'Try again.');
            }
          },
        },
      ]
    );
  }, [closeDmMenu, myUid, dmPeer, removePeer, onBackPress]);

  const handleDmBlockPeer = useCallback(() => {
    closeDmMenu();
    if (!myUid || !dmPeer?.peerUid) return;
    const peerLabel = String(dmPeer?.displayName || 'this person').trim() || 'this person';
    Alert.alert(
      `Block ${peerLabel}?`,
      'They will not be able to send you new messages until you unblock them. You can still send messages and read the thread.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await blockDmPeer?.();
            } catch (e) {
              Alert.alert('Could not block', e?.message || 'Try again.');
            }
          },
        },
      ]
    );
  }, [closeDmMenu, myUid, dmPeer, blockDmPeer]);

  const handleDmUnblockPeer = useCallback(() => {
    closeDmMenu();
    if (!myUid || !dmPeer?.peerUid) return;
    const peerLabel = String(dmPeer?.displayName || 'this person').trim() || 'this person';
    Alert.alert(
      `Unblock ${peerLabel}?`,
      'They will be able to send you messages again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unblock',
          onPress: async () => {
            try {
              await unblockDmPeer?.();
            } catch (e) {
              Alert.alert('Could not unblock', e?.message || 'Try again.');
            }
          },
        },
      ]
    );
  }, [closeDmMenu, myUid, dmPeer, unblockDmPeer]);

  const handleDmConversationInfo = useCallback(() => {
    closeDmMenu();
    const name = String(dmPeer?.displayName || 'Member').trim() || 'Member';
    const handle = dmPeer?.handle ? `@${dmPeer.handle}` : '';
    const program = String(dmPeer?.programLabel || '').trim();
    const bits = [handle, program].filter(Boolean);
    Alert.alert(name, bits.length ? bits.join('\n') : 'Direct message');
  }, [closeDmMenu, dmPeer]);

  const incrementInviteTapCount = !isDm ? globalChat.incrementInviteTapCount : null;
  const canSend = isDm ? dmChat.canChat : globalChat.canChat;
  const groupChatLocked = !isDm && globalChat.groupChatLocked;
  const groupChatLockNotice = !isDm ? globalChat.groupChatLockNotice : '';
  const showChatGate = isDm ? !dmChat.threadReady : !globalChat.profile;
  const dmIBlockPeer = isDm && Boolean(dmChat.iBlockPeer);
  const privateDmIndexUrl = isDm ? dmChat.indexCreateUrl : null;

  useCamChatScheduledProcessor(Boolean(!isDm && currentUser && userDetails && !showChatGate), currentUser, userDetails);

  useEffect(() => {
    setChatSoundsMuted(Boolean(userDetails?.chatSoundsMuted));
  }, [userDetails?.chatSoundsMuted]);

  useEffect(() => {
    if (loading) return;
    if (!messages?.length) return;
    const last = messages[messages.length - 1];
    if (!last?.id) return;
    if (lastRemoteMessageSoundIdRef.current == null) {
      lastRemoteMessageSoundIdRef.current = last.id;
      return;
    }
    if (lastRemoteMessageSoundIdRef.current === last.id) return;
    lastRemoteMessageSoundIdRef.current = last.id;
    if (myUid && last.uid !== myUid) {
      void playChatReceiveSound();
    }
  }, [messages, loading, myUid]);

  useEffect(() => {
    setEditingMessage(null);
    setReshareTo(null);
  }, [isDm, dmPeer?.peerUid]);

  const hasSendable = useMemo(() => {
    if (editingMessage?.id) {
      return Boolean(String(input || '').trim()) || editingMessage.hasAttachments;
    }
    return input.trim().length > 0 || pendingFiles.length > 0 || Boolean(reshareTo?.id);
  }, [input, pendingFiles, editingMessage, reshareTo]);

  useEffect(() => {
    Animated.spring(stickerToggleAnim, {
      toValue: hasSendable ? 1 : 0,
      useNativeDriver: true,
      friction: 9,
      tension: 140,
    }).start();
  }, [hasSendable, stickerToggleAnim]);

  const lbTranslateY = useMemo(
    () =>
      lightboxProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [Math.round(SCREEN_H * 0.13), 0],
      }),
    [lightboxProgress]
  );
  const lbScale = useMemo(
    () =>
      lightboxProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [0.86, 1],
      }),
    [lightboxProgress]
  );
  const lbBackdropOpacity = useMemo(
    () =>
      lightboxProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 1],
      }),
    [lightboxProgress]
  );
  const lbContentOpacity = useMemo(
    () =>
      lightboxProgress.interpolate({
        inputRange: [0, 0.15, 1],
        outputRange: [0, 1, 1],
      }),
    [lightboxProgress]
  );

  const closeLightbox = useCallback(() => {
    if (!lightbox || lightboxClosingRef.current) return;
    lightboxClosingRef.current = true;
    Animated.timing(lightboxProgress, {
      toValue: 0,
      duration: 300,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      lightboxClosingRef.current = false;
      if (finished) setLightbox(null);
    });
  }, [lightbox, lightboxProgress]);

  const lightboxMediaUri = useMemo(() => {
    if (!lightbox) return '';
    return String(lightbox.uri || lightbox.url || '').trim();
  }, [lightbox]);

  const lightboxIsImage = useMemo(() => {
    if (!lightbox || !lightboxMediaUri) return false;
    if (lightbox.kind === 'image') return true;
    if (lightbox.kind === 'video') return false;
    return String(lightbox.mimeType || '').startsWith('image/');
  }, [lightbox, lightboxMediaUri]);

  useEffect(() => {
    if (!lightbox) {
      lightboxProgress.setValue(0);
      lightboxClosingRef.current = false;
      return;
    }
    lightboxClosingRef.current = false;
    lightboxProgress.setValue(0);
    const id = requestAnimationFrame(() => {
      Animated.spring(lightboxProgress, {
        toValue: 1,
        useNativeDriver: true,
        tension: 260,
        friction: 28,
      }).start();
    });
    return () => cancelAnimationFrame(id);
  }, [lightbox, lightboxProgress]);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvt, (e) => {
      const h = e?.endCoordinates?.height ?? 0;
      setKeyboardBottomInset(h);
      setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), Platform.OS === 'ios' ? 60 : 80);
    });
    const onHide = Keyboard.addListener(hideEvt, () => setKeyboardBottomInset(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  useEffect(() => {
    if (!showCampusChatEntrySplash) {
      setCamEntryDone(true);
    }
  }, [showCampusChatEntrySplash]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(SAVED_STICKERS_KEY);
        if (cancelled || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setSavedStickers(parsed.filter((x) => typeof x === 'string' && x.length));
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistSavedStickers = useCallback(async (next) => {
    setSavedStickers(next);
    try {
      await AsyncStorage.setItem(SAVED_STICKERS_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }, []);

  const toggleSavedSticker = useCallback(
    async (emoji) => {
      const exists = savedStickers.includes(emoji);
      const next = exists ? savedStickers.filter((e) => e !== emoji) : [...savedStickers, emoji];
      await persistSavedStickers(next);
    },
    [savedStickers, persistSavedStickers]
  );

  const parentLookup = useMemo(() => {
    const m = new Map();
    messages.forEach((msg) => m.set(msg.id, msg));
    return m;
  }, [messages]);

  const chatListData = useMemo(() => buildMessagesWithDateDividers(messages), [messages]);

  const onChatScroll = useCallback(
    (e) => {
      const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
      if (!layoutMeasurement?.height || !contentSize?.height) return;
      const gap = contentSize.height - layoutMeasurement.height - contentOffset.y;
      chatStickToBottomRef.current = gap < 96;
      chatScrollOffsetRef.current = contentOffset.y;
      scheduleChatScrollPersist();
    },
    [scheduleChatScrollPersist]
  );

  const onChatContentSizeChange = useCallback(
    (_w, h) => {
      if (!groupScrollStorageReady) return;
      const prev = chatPrevContentHeightRef.current;
      chatPrevContentHeightRef.current = h;
      if (chatStickToBottomRef.current && h > prev) {
        flatRef.current?.scrollToEnd({ animated: false });
      }
    },
    [groupScrollStorageReady]
  );

  useEffect(() => {
    if (!groupScrollStorageReady || loading || !messages.length) return;
    if (chatRestoreAttemptedRef.current) return;
    chatRestoreAttemptedRef.current = true;

    const stickToBottom = chatPendingRestoreStickToBottomRef.current;
    const y = chatPendingRestoreYRef.current;
    const anchorId = chatPendingRestoreAnchorIdRef.current;
    chatPendingRestoreStickToBottomRef.current = false;
    chatPendingRestoreYRef.current = null;
    chatPendingRestoreAnchorIdRef.current = null;

    if (stickToBottom) {
      skipNextAutoScrollToEndRef.current = true;
      chatStickToBottomRef.current = true;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          flatRef.current?.scrollToEnd({ animated: false });
        });
      });
      return;
    }

    const hasPosition =
      (typeof y === 'number' && Number.isFinite(y) && y >= 0) || Boolean(String(anchorId || '').length);

    if (!hasPosition) return;

    skipNextAutoScrollToEndRef.current = true;
    chatStickToBottomRef.current = false;

    const runRestore = () => {
      if (anchorId) {
        const idx = chatListData.findIndex((it) => it.id === anchorId && !it._rowKind);
        if (idx >= 0) {
          chatScrollToIndexFallbackYRef.current = typeof y === 'number' && y >= 0 ? y : null;
          try {
            flatRef.current?.scrollToIndex({ index: idx, animated: false, viewPosition: 0 });
          } catch {
            if (typeof y === 'number' && y >= 0) flatRef.current?.scrollToOffset({ offset: y, animated: false });
          }
          return;
        }
      }
      if (typeof y === 'number' && y >= 0) {
        flatRef.current?.scrollToOffset({ offset: y, animated: false });
        return;
      }
      if (anchorId) {
        flatRef.current?.scrollToEnd({ animated: false });
        chatStickToBottomRef.current = true;
      }
    };
    requestAnimationFrame(() => {
      requestAnimationFrame(runRestore);
    });
  }, [groupScrollStorageReady, loading, messages.length, chatListData]);

  const onChatScrollToIndexFailed = useCallback((info) => {
    const fallback = chatScrollToIndexFallbackYRef.current;
    chatScrollToIndexFallbackYRef.current = null;
    const avg = Number(info?.averageItemLength) || 92;
    const idx = Number(info?.index) || 0;
    const approx = Math.max(0, idx * avg);
    const target = typeof fallback === 'number' && fallback >= 0 ? fallback : approx;
    requestAnimationFrame(() => {
      flatRef.current?.scrollToOffset({ offset: target, animated: false });
    });
  }, []);

  useEffect(() => {
    if (!groupScrollStorageReady || loading) return;
    if (skipNextAutoScrollToEndRef.current) {
      skipNextAutoScrollToEndRef.current = false;
      prevMessagesLenRef.current = messages.length;
      return undefined;
    }
    const n = messages.length;
    const prev = prevMessagesLenRef.current;
    const grew = n > prev;
    prevMessagesLenRef.current = n;
    if (!grew || !chatStickToBottomRef.current) return undefined;
    const t = setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 120);
    return () => clearTimeout(t);
  }, [groupScrollStorageReady, loading, messages.length]);

  const headerMeta = useMemo(() => {
    const rawName = String(userDetails?.name || '').trim();
    const first = String(userDetails?.firstName || '').trim();
    const last = String(userDetails?.lastName || '').trim();
    const displayName =
      String(userDetails?.camChatDisplayName || '').trim() ||
      rawName ||
      [first, last].filter(Boolean).join(' ') ||
      first ||
      'You';
    const email = String(currentUser?.email || userDetails?.email || '');
    const handle = email.includes('@') ? email.split('@')[0].toLowerCase() : 'you';
    const program = String(userDetails?.departmentName || userDetails?.level || '').trim();
    const photo = String(userDetails?.profilePhotoUrl || '').trim();
    return { displayName, handle, program, photo };
  }, [userDetails, currentUser]);

  const { othersTyping, pulseTyping, clearTyping } = useChatTyping({
    enabled: Boolean(myUid && canSend && !showChatGate),
    isDm,
    myUid,
    displayName: headerMeta.displayName,
    threadId: isDm ? dmChat.threadId : null,
  });

  const handleComposerTextChange = useCallback(
    (t) => {
      setInput(t);
      if (!String(t || '').trim()) clearTyping();
      else pulseTyping();
    },
    [clearTyping, pulseTyping]
  );

  useEffect(() => {
    if (othersTyping.length === 0) return undefined;
    if (!chatStickToBottomRef.current) return undefined;
    const t = setTimeout(() => flatRef.current?.scrollToEnd({ animated: true }), 100);
    return () => clearTimeout(t);
  }, [othersTyping.length]);

  useEffect(() => {
    if (!isDm || !myUid || !dmPeer?.peerUid) return undefined;
    markPrivateDmThreadRead(myUid, dmPeer.peerUid);
    return undefined;
  }, [isDm, myUid, dmPeer?.peerUid, messages.length]);

  const onSaveMedia = useCallback(async (url, name, mimeType, attachmentType) => {
    try {
      await saveRemoteMedia(url, name, mimeType, attachmentType);
    } catch (e) {
      if (e?.message !== 'permission_denied') {
        Alert.alert('Save failed', e?.message || 'Try again');
      }
    }
  }, []);

  const openChatFileViewer = useCallback((payload) => {
    setChatFileViewer(payload);
  }, []);

  const startEditMessage = useCallback(
    (item) => {
      if (!item?.id || item.uid !== myUid) return;
      Keyboard.dismiss();
      setReplyTo(null);
      setReshareTo(null);
      setEditingMessage({
        id: item.id,
        hasAttachments: Array.isArray(item.attachments) && item.attachments.length > 0,
      });
      setInput(String(item.text || ''));
      setPendingFiles([]);
      setOutgoingViewOnce(false);
      setPreviewAudioUri(null);
      setPreviewPlaying(false);
      const s = previewSoundRef.current;
      previewSoundRef.current = null;
      if (s) s.unloadAsync().catch(() => {});
      requestAnimationFrame(() => flatRef.current?.scrollToEnd({ animated: true }));
    },
    [myUid]
  );

  const cancelEditingMessage = useCallback(() => {
    setEditingMessage(null);
    setInput('');
  }, []);

  const buildReplyMeta = useCallback(() => {
    let replySnippet = null;
    let replyAuthorName = null;
    if (replyTo) {
      replyAuthorName = replyTo.displayName || null;
      const raw = String(replyTo.text || '').trim();
      replySnippet = raw ? (raw.length > 140 ? `${raw.slice(0, 140)}…` : raw) : null;
      if (!replySnippet && replyTo.attachments?.length) replySnippet = 'Media';
    }
    return { replySnippet, replyAuthorName };
  }, [replyTo]);

  const beginReshare = useCallback(
    (msg) => {
      if (!msg?.id || msg.uid === myUid) return;
      Keyboard.dismiss();
      setEditingMessage(null);
      setReplyTo(null);
      const embed = buildReshareEmbedSnapshot(msg);
      if (!embed) return;
      setReshareTo({ id: msg.id, embed });
      requestAnimationFrame(() => flatRef.current?.scrollToEnd({ animated: true }));
    },
    [myUid]
  );

  const pendingViewOnceEligible = useMemo(
    () =>
      pendingFiles.some((p) => {
        const m = String(p.mimeType || '');
        if (m.startsWith('image/') || m.startsWith('video/')) return true;
        if (p.kind === 'voiceNote') return true;
        return false;
      }),
    [pendingFiles]
  );

  useEffect(() => {
    if (!pendingViewOnceEligible) setOutgoingViewOnce(false);
  }, [pendingViewOnceEligible]);

  const uploadPendingAttachments = useCallback(async () => {
    const attachments = [];
    for (const p of pendingFiles) {
      const up = await uploadChatMedia(p.uri, myUid, p.mimeType, p.name);
      let type = 'file';
      if (up.mimeType.startsWith('image/')) type = 'image';
      else if (up.mimeType.startsWith('video/')) type = 'video';
      else if (up.mimeType.startsWith('audio/')) type = 'file';
      const row = { type, url: up.url, mimeType: up.mimeType, name: p.name };
      if (p.kind) row.kind = p.kind;
      if (p.width && p.height) {
        row.width = p.width;
        row.height = p.height;
      }
      const canVo =
        outgoingViewOnce &&
        (type === 'image' ||
          type === 'video' ||
          (type === 'file' && up.mimeType.startsWith('audio/') && p.kind === 'voiceNote'));
      if (canVo) row.viewOnce = true;
      attachments.push(row);
    }
    return attachments;
  }, [pendingFiles, myUid, outgoingViewOnce]);

  const sendWithPayload = useCallback(
    async (text, { clearComposer = true, extraAttachments = [] } = {}) => {
      if (!canSend || sending) return;
      setShowStickerPanel(false);

      if (editingMessage?.id) {
        if (pendingFiles.length > 0) {
          Alert.alert('Editing message', 'Remove drafted attachments or cancel edit first.');
          return;
        }
        if (extraAttachments && extraAttachments.length > 0) {
          Alert.alert('Editing message', 'Cancel edit before sending a poll or contact.');
          return;
        }
        const trimmed = String(text || '').trim();
        if (!trimmed && !editingMessage.hasAttachments) {
          Alert.alert('Message empty', 'Type something or cancel editing.');
          return;
        }
        setSending(true);
        try {
          await updateOwnMessage(editingMessage.id, trimmed);
          await clearTyping();
          if (clearComposer) {
            setInput('');
            setEditingMessage(null);
            setOutgoingViewOnce(false);
            setPreviewAudioUri(null);
            setPreviewPlaying(false);
          }
        } catch (e) {
          if (e?.message === 'empty_message') {
            Alert.alert('Message empty', 'Type something or cancel editing.');
          } else {
            Alert.alert('Could not save', e?.message || 'Try again');
          }
        } finally {
          setSending(false);
        }
        return;
      }

      const trimmed = String(text || '').trim();
      const extra = extraAttachments || [];
      const hasExtra = extra.length > 0;
      const reshareOfId = !hasExtra && reshareTo?.id ? reshareTo.id : null;
      const reshareEmbed = !hasExtra && reshareTo?.embed ? reshareTo.embed : null;
      const hasReshare = Boolean(reshareOfId && reshareEmbed);
      if (!trimmed && pendingFiles.length === 0 && !hasExtra && !hasReshare) return;

      setSending(true);
      try {
        const attachments = await uploadPendingAttachments();
        const { replySnippet, replyAuthorName } = buildReplyMeta();
        await sendMessage({
          text: trimmed,
          replyToId: replyTo?.id || null,
          replySnippet,
          replyAuthorName,
          attachments: [...attachments, ...extra],
          reshareOfId,
          reshareEmbed,
        });
        await clearTyping();
        if (clearComposer) {
          setInput('');
          setPendingFiles([]);
          setOutgoingViewOnce(false);
          setReplyTo(null);
          setReshareTo(null);
          setPreviewAudioUri(null);
          setPreviewPlaying(false);
        }
        void playChatSendSound();
      } catch (e) {
        const { title, message } = getChatMediaUploadUserAlert(e);
        Alert.alert(title, message);
      } finally {
        setSending(false);
      }
    },
    [
      canSend,
      sending,
      editingMessage,
      pendingFiles,
      uploadPendingAttachments,
      buildReplyMeta,
      replyTo,
      reshareTo,
      sendMessage,
      clearTyping,
      updateOwnMessage,
    ]
  );

  const onSend = useCallback(() => {
    sendWithPayload(input, { clearComposer: true });
  }, [sendWithPayload, input]);

  const pickImageVideo = useCallback(async (useCamera) => {
    try {
      // On web, permissions behave differently and "user activation" is strict.
      // Call picker immediately without prior state changes/awaits from the press handler.
      if (Platform.OS !== 'web') {
        const perm = useCamera
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (perm.status !== 'granted') {
          Alert.alert('Permission needed', useCamera ? 'Camera access is required.' : 'Photo library access is required.');
          return;
        }
      }

      const base = {
        mediaTypes: ['images', 'videos'],
        videoMaxDuration: 120,
      };

      const launch = (opts) =>
        useCamera ? ImagePicker.launchCameraAsync(opts) : ImagePicker.launchImageLibraryAsync(opts);

      let result;
      if (Platform.OS === 'web') {
        result = await launch({ ...base, quality: 0.85 });
      } else {
        try {
          result = await launch({ ...base, ...CHAT_IMAGE_NATIVE_EDITOR });
        } catch {
          result = await launch({ ...base, quality: 0.85 });
        }
      }

      if (result.canceled || !result.assets?.[0]) return;
      const a = result.assets[0];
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
          mimeType: a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg'),
          name: a.fileName || (a.type === 'video' ? 'clip.mp4' : 'photo.jpg'),
          width: a.width,
          height: a.height,
        },
      ]);
    } catch (e) {
      const { title, message } = getChatMediaUploadUserAlert(e);
      Alert.alert(title || 'Picker error', message);
    }
  }, []);

  const pickDocument = useCallback(async () => {
    try {
      await runDocumentPickerExclusive(async () => {
        const result = await DocumentPicker.getDocumentAsync({
          copyToCacheDirectory: true,
          type: '*/*',
        });
        if (result.canceled || !result.assets?.[0]) return;
        const f = result.assets[0];
        if (isOverChatMediaLimit(f.size)) {
          const { title, message } = getChatMediaUploadUserAlert(new ChatMediaTooLargeError(f.size));
          Alert.alert(title, message);
          return;
        }
        setPendingFiles((prev) => [
          ...prev,
          { uri: f.uri, mimeType: f.mimeType || 'application/octet-stream', name: f.name || 'file' },
        ]);
      });
    } catch (e) {
      const { title, message } = getChatMediaUploadUserAlert(e);
      Alert.alert(title || 'File error', message);
    }
  }, []);

  const pickAudioFile = useCallback(async () => {
    try {
      await runDocumentPickerExclusive(async () => {
        const result = await DocumentPicker.getDocumentAsync({
          copyToCacheDirectory: true,
          // Broaden MIME list so OEM file pickers still show music (some ignore plain audio/*).
          type: [
            'audio/*',
            'audio/mpeg',
            'audio/mp3',
            'audio/mp4',
            'audio/m4a',
            'audio/x-m4a',
            'audio/aac',
            'audio/wav',
            'audio/x-wav',
            'audio/ogg',
            'audio/flac',
            'audio/x-flac',
          ],
        });
        if (result.canceled || !result.assets?.[0]) return;
        const f = result.assets[0];
        if (isOverChatMediaLimit(f.size)) {
          const { title, message } = getChatMediaUploadUserAlert(new ChatMediaTooLargeError(f.size));
          Alert.alert(title, message);
          return;
        }
        setPendingFiles((prev) => [
          ...prev,
          { uri: f.uri, mimeType: f.mimeType || 'audio/mpeg', name: f.name || 'audio.m4a' },
        ]);
      });
    } catch (e) {
      const { title, message } = getChatMediaUploadUserAlert(e);
      Alert.alert(title || 'Audio error', message);
    }
  }, []);

  const pickContactFromDevice = useCallback(async () => {
    try {
      const { status } = await Contacts.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Contacts access is required to share a contact.');
        return;
      }
      const c = await Contacts.presentContactPickerAsync();
      if (!c) return;
      const name =
        [c.firstName, c.middleName, c.lastName].filter(Boolean).join(' ').trim() ||
        String(c.name || '').trim() ||
        'Contact';
      const phone = (c.phoneNumbers && c.phoneNumbers[0]?.number) || null;
      const email = (c.emails && c.emails[0]?.email) || null;
      setReshareTo(null);
      await sendWithPayload('', {
        clearComposer: true,
        extraAttachments: [{ type: 'contact', contact: { name, phone, email } }],
      });
    } catch (e) {
      Alert.alert('Contacts', e?.message || 'Could not open your contact list');
    }
  }, [sendWithPayload]);

  const submitPoll = useCallback(async () => {
    const q = pollQuestion.trim();
    const opts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!q || opts.length < 2) {
      Alert.alert('Poll', 'Add a question and at least two options.');
      return;
    }
    setReshareTo(null);
    setPollModalOpen(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    await sendWithPayload('', {
      clearComposer: true,
      extraAttachments: [
        {
          type: 'poll',
          poll: {
            question: q,
            options: opts,
            counts: opts.map(() => 0),
            votersByUid: {},
          },
        },
      ],
    });
  }, [pollQuestion, pollOptions, sendWithPayload]);

  const handleAttachmentSelect = useCallback(
    async (id) => {
      if (editingMessage?.id) {
        Alert.alert('Editing message', 'Cancel edit to add photos, files, or other attachments.');
        setShowAttachmentSheet(false);
        return;
      }
      // Important: on web, pickers must be triggered directly from the press event.
      // So we avoid closing the sheet / awaiting state updates before calling pickers.
      switch (id) {
        case 'camera':
          await pickImageVideo(true);
          setShowAttachmentSheet(false);
          Keyboard.dismiss();
          break;
        case 'media':
          await pickImageVideo(false);
          setShowAttachmentSheet(false);
          Keyboard.dismiss();
          break;
        case 'document':
          await pickDocument();
          setShowAttachmentSheet(false);
          Keyboard.dismiss();
          break;
        case 'audio':
          await pickAudioFile();
          setShowAttachmentSheet(false);
          Keyboard.dismiss();
          break;
        case 'poll':
          setReshareTo(null);
          setPollModalOpen(true);
          setShowAttachmentSheet(false);
          break;
        case 'contact':
          await pickContactFromDevice();
          setShowAttachmentSheet(false);
          Keyboard.dismiss();
          break;
        default:
          setShowAttachmentSheet(false);
          break;
      }
    },
    [pickImageVideo, pickDocument, pickAudioFile, pickContactFromDevice, editingMessage]
  );

  const startVoiceRecording = useCallback(async () => {
    if (editingMessage?.id) {
      Alert.alert('Editing message', 'Cancel edit to record a voice note.');
      return;
    }
    if (isRecording || !canSend) return;
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Microphone access is required to record voice notes.');
        return;
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      recordingRef.current = recording;
      setIsRecording(true);
    } catch (e) {
      Alert.alert('Recording', e?.message || 'Could not start recording');
    }
  }, [isRecording, canSend, editingMessage]);

  const stopVoiceRecording = useCallback(async () => {
    if (!isRecording) return;
    const rec = recordingRef.current;
    recordingRef.current = null;
    setIsRecording(false);
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
      });
      if (!rec) return;
      await rec.stopAndUnloadAsync();
      const uri = rec.getURI();
      if (uri) {
        setPreviewAudioUri(uri);
        setPendingFiles((prev) => [
          ...prev,
          { uri, mimeType: 'audio/m4a', name: 'VC.m4a', kind: 'voiceNote' },
        ]);
      }
    } catch (e) {
      Alert.alert('Recording', e?.message || 'Could not save recording');
    }
  }, [isRecording]);

  const togglePreviewPlayback = useCallback(async () => {
    if (!previewAudioUri || previewBusy) return;
    setPreviewBusy(true);
    try {
      const existing = previewSoundRef.current;
      if (existing) {
        const st = await existing.getStatusAsync();
        if (st?.isLoaded && st.isPlaying) {
          await existing.pauseAsync();
          setPreviewPlaying(false);
          return;
        }
        await existing.playAsync();
        setPreviewPlaying(true);
        return;
      }
      const { sound } = await Audio.Sound.createAsync(
        { uri: previewAudioUri },
        { shouldPlay: true },
        (status) => {
          if (status?.didJustFinish) setPreviewPlaying(false);
        }
      );
      previewSoundRef.current = sound;
      setPreviewPlaying(true);
    } catch {
      setPreviewPlaying(false);
    } finally {
      setPreviewBusy(false);
    }
  }, [previewAudioUri, previewBusy]);

  useEffect(() => {
    return () => {
      const s = previewSoundRef.current;
      previewSoundRef.current = null;
      if (s) s.unloadAsync().catch(() => {});
    };
  }, []);

  const cancelVoiceRecording = useCallback(async () => {
    if (!isRecording) return;
    const rec = recordingRef.current;
    recordingRef.current = null;
    setIsRecording(false);
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });
      if (rec) {
        await rec.stopAndUnloadAsync().catch(() => {});
      }
    } catch {
      /* ignore */
    }
  }, [isRecording]);

  const onMicPress = useCallback(() => {
    if (isRecording) {
      stopVoiceRecording();
    } else {
      startVoiceRecording();
    }
  }, [isRecording, startVoiceRecording, stopVoiceRecording]);

  useEffect(() => {
    return () => {
      const r = recordingRef.current;
      if (r) {
        r.stopAndUnloadAsync().catch(() => {});
        recordingRef.current = null;
      }
    };
  }, []);

  const bg = isDarkMode ? '#000000' : '#FFFFFF';
  const border = isDarkMode ? '#2F3336' : '#EFF3F4';
  const subtle = isDarkMode ? '#71767B' : '#536471';
  const composerCircleBg = isDarkMode ? '#2F3336' : '#E8EAED';
  const pillInputBg = isDarkMode ? '#2F3336' : '#F1F5F9';

  const chatViewabilityConfig = useMemo(
    () => ({
      itemVisiblePercentThreshold: 50,
      minimumViewTime: 180,
      waitForInteraction: false,
    }),
    []
  );

  const onChatViewableItemsChanged = useCallback(({ viewableItems }) => {
    let topIdx = Infinity;
    let topId = null;
    viewableItems.forEach((vi) => {
      if (!vi?.isViewable || !vi?.item || vi.item._rowKind === 'dateDivider') return;
      if (vi.item.id && typeof vi.index === 'number' && vi.index < topIdx) {
        topIdx = vi.index;
        topId = vi.item.id;
      }
    });
    if (topId) chatAnchorMessageIdRef.current = topId;

    const next = new Set();
    viewableItems.forEach((vi) => {
      if (!vi?.isViewable || !vi.item) return;
      const msg = vi.item;
      if (msg._rowKind === 'dateDivider') return;
      const atts = msg.attachments;
      if (Array.isArray(atts)) {
        atts.forEach((att, idx) => {
          if (!att?.url) return;
          if (isChatVideoAttachment(att)) next.add(`${msg.id}:${idx}`);
        });
      }
      const emb = msg.reshareEmbed;
      if (emb && Array.isArray(emb.attachments)) {
        emb.attachments.forEach((att, idx) => {
          if (!att?.url) return;
          if (isChatVideoAttachment(att)) next.add(`${msg.id}:reshare:${idx}`);
        });
      }
      const innerEmb = emb?.reshareEmbed;
      if (innerEmb && Array.isArray(innerEmb.attachments)) {
        innerEmb.attachments.forEach((att, idx) => {
          if (!att?.url) return;
          if (isChatVideoAttachment(att)) next.add(`${msg.id}:reshare1:${idx}`);
        });
      }
    });
    const serialized = [...next].sort().join('|');
    setActiveVideoKeysStr((prev) => (prev === serialized ? prev : serialized));
  }, []);

  const stickerFadeStyle = useMemo(
    () => ({
      opacity: stickerToggleAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
      transform: [
        {
          scale: stickerToggleAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.88] }),
        },
        {
          translateY: stickerToggleAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }),
        },
      ],
    }),
    [stickerToggleAnim]
  );

  const sendFadeStyle = useMemo(
    () => ({
      opacity: stickerToggleAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
      transform: [
        {
          scale: stickerToggleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.88, 1] }),
        },
        {
          translateY: stickerToggleAnim.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }),
        },
      ],
    }),
    [stickerToggleAnim]
  );

  const handleInvitePrivate = useCallback(
    (msgItem) => {
      if (!msgItem?.uid || msgItem.uid === myUid) return;
      if (!userDetails) {
        Alert.alert('Profile', 'Complete your profile to send invites.');
        return;
      }
      setInviteMessageModalItem(msgItem);
    },
    [myUid, userDetails]
  );

  const closeInviteMessageModal = useCallback(() => {
    if (inviteMessageBusy) return;
    setInviteMessageModalItem(null);
  }, [inviteMessageBusy]);

  const handleInviteModalSendMessage = useCallback(
    async (text) => {
      const msgItem = inviteMessageModalItem;
      if (!msgItem?.uid || !currentUser || !userDetails) return;
      setInviteMessageBusy(true);
      try {
        await addPeer({
          peerUid: msgItem.uid,
          displayName: msgItem.displayName,
          handle: msgItem.handle,
          profilePhotoUrl: msgItem.profilePhotoUrl,
          programLabel: msgItem.programLabel,
        });
        await sendPrivateDmTextToPeer({
          peerUid: msgItem.uid,
          authUser: currentUser,
          userDetails,
          text,
        });
        const mid = String(msgItem.id || '').trim();
        if (mid && incrementInviteTapCount) {
          incrementInviteTapCount(mid).catch(() => {});
        }
        Alert.alert('Sent');
        setInviteMessageModalItem(null);
      } catch (e) {
        Alert.alert('Invite', e?.message || 'Try again');
      } finally {
        setInviteMessageBusy(false);
      }
    },
    [inviteMessageModalItem, addPeer, currentUser, userDetails, incrementInviteTapCount]
  );

  const renderItem = useCallback(
    ({ item }) =>
      item._rowKind === 'dateDivider' ? (
        <ChatDateDividerRow label={item.dateLabel} isDark={isDarkMode} />
      ) : (
        <ChatMessageRow
          item={item}
          isMine={item.uid === myUid}
          isDark={isDarkMode}
          myUid={myUid}
          onReply={(target) => {
            setEditingMessage(null);
            setReshareTo(null);
            setReplyTo(target);
          }}
          onReshare={beginReshare}
          onToggleReaction={toggleReaction}
          onDelete={(id) => {
            Alert.alert(
              'Delete message?',
              isDm ? 'Removes this message from the chat for both of you.' : 'This removes it for everyone.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => deleteOwnMessage(id) },
              ]
            );
          }}
          onOpenReactionPicker={(id) => setReactionPickerForId(id)}
          onLightbox={(payload) => setLightbox(payload)}
          onSaveMedia={onSaveMedia}
          onVotePoll={votePoll}
          parentLookup={parentLookup}
          activeVideoKeysStr={activeVideoKeysStr}
          onInvitePrivate={isDm ? undefined : handleInvitePrivate}
          onOpenUserProfile={onOpenUserInDirectory}
          chatMessagesCollection={isDm ? PRIVATE_DM_COLLECTION : GLOBAL_CHAT_COLLECTION}
          onOpenChatFile={openChatFileViewer}
          onStartEdit={startEditMessage}
        />
      ),
    [
      myUid,
      isDarkMode,
      isDm,
      toggleReaction,
      deleteOwnMessage,
      parentLookup,
      onSaveMedia,
      votePoll,
      activeVideoKeysStr,
      handleInvitePrivate,
      onOpenUserInDirectory,
      openChatFileViewer,
      startEditMessage,
      beginReshare,
    ]
  );

  if (showChatGate) {
    return (
      <View style={[styles.gate, { paddingTop: insets.top + 12, backgroundColor: bg }]}>
        <TouchableOpacity style={styles.backHit} onPress={onBackPress} {...QUICK_TOUCH}>
          <Ionicons name="arrow-back" size={22} color={isDarkMode ? '#E7E9EA' : '#0F1419'} />
        </TouchableOpacity>
        {isDm ? (
          <Text style={[styles.gateTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>Private chat</Text>
        ) : (
          <View style={styles.gateCamBrandRow} accessibilityLabel="camCHAT">
            <Text
              style={[styles.gateCamPart, { color: isDarkMode ? 'rgba(248,250,252,0.92)' : '#1e293b' }]}
              allowFontScaling={false}
            >
              cam
            </Text>
            <Text
              style={[styles.gateChatPart, { color: isDarkMode ? '#60a5fa' : '#2563eb' }]}
              allowFontScaling={false}
            >
              CHAT
            </Text>
          </View>
        )}
        <Text style={[styles.gateSub, { color: subtle }]}>
          {isDm
            ? 'This conversation could not be opened. Check your connection or try again later.'
            : 'Sign in to read and send messages with everyone on GassHub.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <View style={[styles.keyboardInner, keyboardBottomInset > 0 ? { paddingBottom: keyboardBottomInset } : null]}>
      {/* Compact header — more room for messages */}
      <View
        style={[
          styles.headerMerged,
          { paddingTop: Math.max(insets.top - 12, 8), borderBottomColor: border, backgroundColor: bg },
        ]}
      >
        <TouchableOpacity style={styles.backHit} onPress={onBackPress} hitSlop={12} {...QUICK_TOUCH}>
          <Ionicons name="arrow-back" size={22} color={isDarkMode ? '#E7E9EA' : '#0F1419'} />
        </TouchableOpacity>
        {isDm ? (
          onOpenUserInDirectory && dmPeer?.peerUid ? (
            <TouchableOpacity
              {...QUICK_TOUCH}
              activeOpacity={0.82}
              onPress={() => onOpenUserInDirectory(dmPeer.peerUid)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="View profile in Users"
            >
              {String(dmPeer?.profilePhotoUrl || '').trim() ? (
                <Image source={{ uri: dmPeer.profilePhotoUrl }} style={styles.headerAvatar} />
              ) : (
                <View style={[styles.headerAvatarFallback, { backgroundColor: th.accent }]}>
                  <Ionicons name="person" size={16} color="#fff" />
                </View>
              )}
            </TouchableOpacity>
          ) : String(dmPeer?.profilePhotoUrl || '').trim() ? (
            <Image source={{ uri: dmPeer.profilePhotoUrl }} style={styles.headerAvatar} />
          ) : (
            <View style={[styles.headerAvatarFallback, { backgroundColor: th.accent }]}>
              <Ionicons name="person" size={16} color="#fff" />
            </View>
          )
        ) : headerMeta.photo ? (
          <Image source={{ uri: headerMeta.photo }} style={styles.headerAvatar} />
        ) : (
          <View style={[styles.headerAvatarFallback, { backgroundColor: th.accent }]}>
            <Ionicons name="person" size={16} color="#fff" />
          </View>
        )}
        <View style={styles.headerTextCol}>
          <View style={styles.headerTitleRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              {isDm ? (
                <Text
                  style={[styles.headerTitleLine, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}
                  numberOfLines={1}
                >
                  {String(dmPeer?.displayName || 'Private chat').trim() || 'Private chat'}
                </Text>
              ) : (
                <View style={styles.headerCamBrandRow} accessibilityRole="none">
                  <TouchableOpacity
                    {...QUICK_TOUCH}
                    activeOpacity={0.72}
                    onPress={openCamChatHubMenu}
                    style={styles.headerCamPartHit}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 2 }}
                    accessibilityRole="button"
                    accessibilityLabel="Open CamChat menu, cam"
                  >
                    <Text
                      style={[styles.headerCamPart, { color: isDarkMode ? 'rgba(248,250,252,0.92)' : '#1e293b' }]}
                      allowFontScaling={false}
                    >
                      cam
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    {...QUICK_TOUCH}
                    activeOpacity={0.72}
                    onPress={openCamChatHubMenu}
                    style={styles.headerChatPartHit}
                    hitSlop={{ top: 8, bottom: 8, left: 2, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel="Open CamChat menu, chat"
                  >
                    <Text
                      style={[styles.headerChatPart, { color: isDarkMode ? '#60a5fa' : '#2563eb' }]}
                      allowFontScaling={false}
                    >
                      CHAT
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
              <Text style={[styles.headerMetaLine, { color: subtle }]} numberOfLines={1}>
                {isDm
                  ? [dmPeer?.programLabel, dmPeer?.handle ? `@${dmPeer.handle}` : ''].filter(Boolean).join(' · ') ||
                    'Direct message'
                  : `${headerMeta.displayName}${headerMeta.program ? ` · ${headerMeta.program}` : ''}`}
              </Text>
            </View>
            {!isDm && onOpenPrivateChats ? (
              <View style={styles.privatePillWrap}>
                <ShinyPillBorderFrame isDark={isDarkMode} borderRadius={12} borderWidth={1}>
                  <TouchableOpacity onPress={onOpenPrivateChats} style={styles.privatePill} activeOpacity={0.8} hitSlop={6} {...QUICK_TOUCH}>
                    <Text style={styles.privatePillTxt}>My privates</Text>
                  </TouchableOpacity>
                </ShinyPillBorderFrame>
                {privateUnreadTotal > 0 ? (
                  <View
                    style={[
                      styles.privateHeaderBadge,
                      { borderColor: isDarkMode ? '#000000' : '#FFFFFF' },
                    ]}
                  >
                    <Text style={styles.privateHeaderBadgeTxt}>
                      {privateUnreadTotal > 99 ? '99+' : String(privateUnreadTotal)}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
        {!isDm ? (
          <View style={styles.liveDotWrap}>
            <View style={styles.liveDot} />
          </View>
        ) : (
          <TouchableOpacity
            {...QUICK_TOUCH}
            onPress={openDmMenu}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Open conversation options"
            style={{ paddingHorizontal: 6, paddingVertical: 4 }}
          >
            <Ionicons name="ellipsis-horizontal" size={24} color={isDarkMode ? '#E7E9EA' : '#0F1419'} />
          </TouchableOpacity>
        )}
      </View>

      <Modal
        visible={dmMenuVisible && isDm}
        transparent
        animationType="fade"
        onRequestClose={closeDmMenu}
      >
        <Pressable style={styles.dmMenuBackdrop} onPress={closeDmMenu}>
          <Pressable
            style={[styles.dmMenuSheet, { backgroundColor: isDarkMode ? '#1a1d21' : '#fff', borderColor: border, paddingBottom: insets.bottom + 18 }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.dmMenuHandleWrap}>
              <View style={[styles.dmMenuHandle, { backgroundColor: isDarkMode ? '#38444d' : '#CFD9DE' }]} />
            </View>
            <Text style={[styles.dmMenuTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>Conversation</Text>
            <Text style={[styles.dmMenuSubtitle, { color: subtle }]}>Private direct message</Text>

            <TouchableOpacity
              {...QUICK_TOUCH}
              style={[styles.dmMenuRow, { borderBottomColor: border }]}
              onPress={() => {
                closeDmMenu();
                toggleDmPushMute();
              }}
              activeOpacity={0.7}
            >
              <Ionicons name={pushMutedForDm ? 'notifications-off-outline' : 'notifications-outline'} size={22} color={isDarkMode ? '#94a3b8' : '#64748b'} />
              <View style={styles.dmMenuRowText}>
                <Text style={[styles.dmMenuRowTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>
                  {pushMutedForDm ? 'Unmute notifications' : 'Mute notifications'}
                </Text>
                <Text style={[styles.dmMenuRowHint, { color: subtle }]}>Quiet this thread without leaving</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity {...QUICK_TOUCH} style={[styles.dmMenuRow, { borderBottomColor: border }]} onPress={handleDmConversationInfo} activeOpacity={0.7}>
              <Ionicons name="information-circle-outline" size={22} color={isDarkMode ? '#94a3b8' : '#64748b'} />
              <View style={styles.dmMenuRowText}>
                <Text style={[styles.dmMenuRowTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>Details</Text>
                <Text style={[styles.dmMenuRowHint, { color: subtle }]}>Name, handle, program</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              {...QUICK_TOUCH}
              style={[styles.dmMenuRow, { borderBottomColor: border }]}
              onPress={dmIBlockPeer ? handleDmUnblockPeer : handleDmBlockPeer}
              activeOpacity={0.7}
            >
              <Ionicons
                name={dmIBlockPeer ? 'checkmark-circle-outline' : 'ban-outline'}
                size={22}
                color={dmIBlockPeer ? (isDarkMode ? '#94a3b8' : '#64748b') : '#f87171'}
              />
              <View style={styles.dmMenuRowText}>
                <Text style={[styles.dmMenuRowTitle, { color: dmIBlockPeer ? (isDarkMode ? '#F7F9F9' : '#0F1419') : '#f87171' }]}>
                  {dmIBlockPeer ? 'Unblock' : 'Block'}
                </Text>
                <Text style={[styles.dmMenuRowHint, { color: subtle }]}>
                  {dmIBlockPeer
                    ? 'Allow them to send you messages again'
                    : 'They cannot message you until you unblock'}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              {...QUICK_TOUCH}
              style={[styles.dmMenuRow, { borderBottomColor: border }]}
              onPress={handleClearMyDmMessages}
              activeOpacity={0.7}
              disabled={dmActionBusy}
            >
              <Ionicons name="trash-outline" size={22} color="#f87171" />
              <View style={styles.dmMenuRowText}>
                <Text style={[styles.dmMenuRowTitle, { color: '#f87171' }]}>Clear my messages</Text>
                <Text style={[styles.dmMenuRowHint, { color: subtle }]}>Removes only what you sent</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity {...QUICK_TOUCH} style={styles.dmMenuRowLast} onPress={handleRemoveDmFromInbox} activeOpacity={0.7}>
              <Ionicons name="person-remove-outline" size={22} color="#fb923c" />
              <View style={styles.dmMenuRowText}>
                <Text style={[styles.dmMenuRowTitle, { color: '#fb923c' }]}>Remove from private list</Text>
                <Text style={[styles.dmMenuRowHint, { color: subtle }]}>Hide this chat from My privates</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity {...QUICK_TOUCH} style={[styles.dmMenuCancelBtn, { backgroundColor: isDarkMode ? '#262a30' : '#f1f5f9' }]} onPress={closeDmMenu}>
              <Text style={[styles.dmMenuCancelTxt, { color: isDarkMode ? '#E7E9EA' : '#0F1419' }]}>Close</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <InvitePrivateMessageModal
        visible={Boolean(!isDm && inviteMessageModalItem)}
        isDarkMode={isDarkMode}
        onCancel={closeInviteMessageModal}
        onSendWithMessage={handleInviteModalSendMessage}
        busy={inviteMessageBusy}
      />

      {!isDm && groupChatLocked ? (
        <View
          style={[
            styles.lockBanner,
            {
              backgroundColor: isDarkMode ? 'rgba(234, 179, 8, 0.12)' : '#fffbeb',
              borderBottomColor: isDarkMode ? '#854d0e' : '#fde68a',
            },
          ]}
        >
          <Ionicons name="lock-closed" size={16} color={isDarkMode ? '#fbbf24' : '#b45309'} style={{ marginTop: 2 }} />
          <Text style={[styles.lockBannerText, { color: isDarkMode ? '#fef3c7' : '#78350f' }]}>
            {groupChatLockNotice ||
              'camCHAT is temporarily locked. You can still read messages; sending is disabled.'}
          </Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.banner}>
          <Text style={styles.bannerTxt}>{error}</Text>
          {privateDmIndexUrl ? (
            <TouchableOpacity
              style={styles.bannerBtn}
              onPress={() => Linking.openURL(privateDmIndexUrl)}
              activeOpacity={0.85}
              {...QUICK_TOUCH}
            >
              <Text style={styles.bannerBtnTxt}>Open Firebase to create index</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={th.accent} />
        </View>
      ) : (
        <FlatList
          ref={flatRef}
          style={styles.listFlex}
          data={chatListData}
          keyExtractor={(it) => it.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listPad}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="on-drag"
          scrollEventThrottle={32}
          onScroll={onChatScroll}
          onContentSizeChange={onChatContentSizeChange}
          onScrollToIndexFailed={onChatScrollToIndexFailed}
          ListEmptyComponent={<Text style={[styles.empty, { color: subtle }]}>No messages yet. Say hello.</Text>}
          viewabilityConfig={chatViewabilityConfig}
          onViewableItemsChanged={onChatViewableItemsChanged}
        />
      )}

      <Modal visible={!!reactionPickerForId} transparent animationType="fade" onRequestClose={() => setReactionPickerForId(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setReactionPickerForId(null)}>
          <Pressable style={[styles.reactionModal, { backgroundColor: isDarkMode ? '#16181C' : '#fff', borderColor: border }]} onPress={(e) => e.stopPropagation()}>
            <Text style={[styles.reactionModalTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>Pick a reaction</Text>
            {Object.entries(REACTION_GROUPS).map(([label, emojis]) => (
              <View key={label} style={styles.reactionGroup}>
                <Text style={[styles.reactionGroupLabel, { color: subtle }]}>{label}</Text>
                <View style={styles.reactionGroupRow}>
                  {emojis.map((emoji) => (
                    <TouchableOpacity
                      key={`${label}-${emoji}`}
                      {...QUICK_TOUCH}
                      style={[styles.reactionEmojiCell, { backgroundColor: th.accentSoft }]}
                      onPress={() => {
                        if (reactionPickerForId) toggleReaction(reactionPickerForId, emoji);
                        setReactionPickerForId(null);
                      }}
                    >
                      <Text style={styles.reactionEmojiLarge}>{emoji}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ))}
            <TouchableOpacity style={styles.reactionModalClose} onPress={() => setReactionPickerForId(null)} {...QUICK_TOUCH}>
              <Text style={{ color: th.accent, fontWeight: '800' }}>Close</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={!!lightbox}
        transparent
        animationType="none"
        statusBarTranslucent
        {...(Platform.OS === 'ios' ? { presentationStyle: 'fullScreen' } : {})}
        onRequestClose={closeLightbox}
      >
        <View style={styles.lightboxRoot}>
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFillObject, styles.lightboxDimLayer, { opacity: lbBackdropOpacity }]}
          />
          <Pressable style={[StyleSheet.absoluteFillObject, { zIndex: 1 }]} onPress={closeLightbox} accessibilityLabel="Close preview" />
          <Animated.View
            pointerEvents="box-none"
            style={[
              styles.lightboxMediaStage,
              {
                opacity: lbContentOpacity,
                transform: [{ translateY: lbTranslateY }, { scale: lbScale }],
              },
            ]}
          >
            {lightboxMediaUri ? (
              lightboxIsImage ? (
                <Image
                  source={{ uri: lightboxMediaUri }}
                  style={styles.lightboxMediaFill}
                  resizeMode="contain"
                />
              ) : (
                <View style={styles.lightboxVideoStage}>
                  <Video
                    key={lightboxMediaUri}
                    source={{ uri: lightboxMediaUri }}
                    style={styles.lightboxMediaFill}
                    resizeMode={ResizeMode.CONTAIN}
                    useNativeControls
                    shouldPlay
                    isMuted={false}
                  />
                </View>
              )
            ) : null}
          </Animated.View>
          <TouchableOpacity
            {...QUICK_TOUCH}
            style={[styles.lightboxCloseFAB, { top: insets.top + 6, right: 10 }]}
            onPress={closeLightbox}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={28} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity
            {...QUICK_TOUCH}
            style={[styles.lightboxSaveFAB, { bottom: Math.max(insets.bottom, 10) + 10 }]}
            onPress={() => {
              if (!lightbox || !lightboxMediaUri) return;
              onSaveMedia(
                lightboxMediaUri,
                lightbox.name || 'media',
                lightbox.mimeType || '',
                lightboxIsImage ? 'image' : lightbox.kind || 'video'
              );
            }}
            activeOpacity={0.85}
          >
            <Ionicons name="download-outline" size={20} color="#fff" />
            <Text style={styles.lightboxSaveTxt}>Save</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      <ChatAttachmentFileViewerModal
        visible={!!chatFileViewer}
        url={chatFileViewer?.url}
        name={chatFileViewer?.name}
        isDarkMode={isDarkMode}
        insets={insets}
        onClose={() => setChatFileViewer(null)}
        onDownload={() => {
          if (!chatFileViewer?.url) return;
          onSaveMedia(
            chatFileViewer.url,
            chatFileViewer.name || 'file',
            chatFileViewer.mimeType || '',
            'file'
          );
        }}
      />

      {editingMessage?.id ? (
        <View style={[styles.replyBar, { borderTopColor: border, backgroundColor: isDarkMode ? '#0A0A0A' : '#F7F9F9' }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.replyBarLabel, { color: th.accent }]}>Editing message</Text>
            <Text style={[styles.replyBarTxt, { color: subtle }]} numberOfLines={2}>
              Updates this message for everyone. Only you see Edited next to the time.
            </Text>
          </View>
          <TouchableOpacity onPress={cancelEditingMessage} hitSlop={10} {...QUICK_TOUCH}>
            <Ionicons name="close" size={22} color={subtle} />
          </TouchableOpacity>
        </View>
      ) : replyTo ? (
        <View style={[styles.replyBar, { borderTopColor: border, backgroundColor: isDarkMode ? '#0A0A0A' : '#F7F9F9' }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.replyBarLabel, { color: th.accent }]}>Replying to @{String(replyTo.displayName || '').replace(/\s+/g, '').toLowerCase()}</Text>
            <Text style={[styles.replyBarTxt, { color: subtle }]} numberOfLines={2}>
              {replyTo.text || (replyTo.attachments?.length ? 'Media' : '')}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setReplyTo(null)} hitSlop={10} {...QUICK_TOUCH}>
            <Ionicons name="close" size={22} color={subtle} />
          </TouchableOpacity>
        </View>
      ) : reshareTo ? (
        <View style={[styles.replyBar, { borderTopColor: border, backgroundColor: isDarkMode ? '#0A0A0A' : '#F7F9F9' }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.replyBarLabel, { color: th.accent }]}>Resharing</Text>
            <Text style={[styles.replyBarTxt, { color: subtle }]} numberOfLines={2}>
              {String(reshareTo.embed?.displayName || 'Member').trim()}
              {String(reshareTo.embed?.text || '').trim()
                ? ` · ${String(reshareTo.embed.text).trim().slice(0, 120)}${String(reshareTo.embed.text).trim().length > 120 ? '…' : ''}`
                : Array.isArray(reshareTo.embed?.attachments) && reshareTo.embed.attachments.length
                  ? ' · Media'
                  : ''}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setReshareTo(null)} hitSlop={10} {...QUICK_TOUCH}>
            <Ionicons name="close" size={22} color={subtle} />
          </TouchableOpacity>
        </View>
      ) : null}

      {pendingFiles.length > 0 ? (
        <View style={[styles.pendingToolbarOuter, { borderTopColor: border }]}>
          <View style={styles.pendingToolbarInner}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.pendingScroll}
              contentContainerStyle={styles.pendingScrollContent}
            >
              {pendingFiles.map((p, i) => (
                <View key={`${p.uri}-${i}`} style={[styles.pendingChip, { borderColor: border }]}>
                  <Text style={[styles.pendingTxt, { color: isDarkMode ? '#E7E9EA' : '#0F1419' }]} numberOfLines={1}>
                    {p.kind === 'voiceNote' ? 'Voice' : p.name}
                  </Text>
                  <TouchableOpacity onPress={() => setPendingFiles((prev) => prev.filter((_, j) => j !== i))} {...QUICK_TOUCH}>
                    <Ionicons name="close-circle" size={18} color={subtle} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            {pendingViewOnceEligible ? (
              <View style={styles.pendingViewOnceSlot}>
                <Text style={[styles.pendingViewOnceLabel, { color: subtle }]}>1×</Text>
                <Switch
                  value={outgoingViewOnce}
                  onValueChange={setOutgoingViewOnce}
                  style={styles.pendingViewOnceSwitch}
                  trackColor={{ false: isDarkMode ? '#2F3336' : '#cbd5e1', true: 'rgba(29,155,240,0.38)' }}
                  thumbColor={outgoingViewOnce ? '#1d9bf0' : isDarkMode ? '#64748b' : '#f8fafc'}
                />
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      {previewAudioUri && !isRecording ? (
        <View style={[styles.previewAudioRow, { borderTopColor: border, backgroundColor: isDarkMode ? '#0A0A0A' : '#F8FAFC' }]}>
          <TouchableOpacity
            {...QUICK_TOUCH}
            style={[styles.previewPlayBtn, { backgroundColor: previewPlaying ? 'rgba(244,33,46,0.12)' : 'rgba(29,155,240,0.12)' }]}
            onPress={togglePreviewPlayback}
            activeOpacity={0.85}
          >
            <Ionicons name={previewPlaying ? 'pause' : 'play'} size={18} color={previewPlaying ? '#F4212E' : '#1d9bf0'} />
          </TouchableOpacity>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.previewTitle, { color: isDarkMode ? '#E7E9EA' : '#0F1419' }]} numberOfLines={1}>
              Voice note preview
            </Text>
            <Text style={[styles.previewSub, { color: subtle }]}>Use the send button in the bar below</Text>
          </View>
          <TouchableOpacity
            {...QUICK_TOUCH}
            onPress={() => {
              setPreviewAudioUri(null);
              setPreviewPlaying(false);
              const s = previewSoundRef.current;
              previewSoundRef.current = null;
              if (s) s.unloadAsync().catch(() => {});
              setPendingFiles((prev) => prev.filter((p) => p.uri !== previewAudioUri));
            }}
            style={styles.previewRemoveBtn}
            hitSlop={10}
          >
            <Ionicons name="close" size={22} color={subtle} />
          </TouchableOpacity>
        </View>
      ) : null}

      {othersTyping.length > 0 ? (
        <View
          style={[
            styles.typingAboveComposer,
            {
              borderTopColor: border,
              backgroundColor: isDarkMode ? '#0A0A0A' : '#F1F5F9',
            },
          ]}
        >
          <TypingPresenceFooter peers={othersTyping} isDark={isDarkMode} compact />
        </View>
      ) : null}

      {showStickerPanel ? (
        <View
          style={[
            styles.stickerPanelInline,
            {
              marginHorizontal: 8,
              marginTop: 4,
              backgroundColor: isDarkMode ? '#0d0f12' : '#fff',
              borderColor: border,
            },
          ]}
        >
          <View style={styles.stickerPanelGrab} />
          <View style={styles.stickerTabs}>
            <TouchableOpacity
              {...QUICK_TOUCH}
              onPress={() => setStickerTab('all')}
              style={[
                styles.stickerTab,
                stickerTab === 'all' && { borderBottomColor: th.accent, borderBottomWidth: 2 },
              ]}
            >
              <Text
                style={[
                  styles.stickerTabTxt,
                  { color: stickerTab === 'all' ? th.accent : subtle },
                ]}
              >
                Stickers
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              {...QUICK_TOUCH}
              onPress={() => setStickerTab('saved')}
              style={[
                styles.stickerTab,
                stickerTab === 'saved' && { borderBottomColor: th.accent, borderBottomWidth: 2 },
              ]}
            >
              <Text
                style={[
                  styles.stickerTabTxt,
                  { color: stickerTab === 'saved' ? th.accent : subtle },
                ]}
              >
                Saved
              </Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.stickerHint, { color: subtle }]}>
            Tap to insert · Long-press to save or remove from Saved
          </Text>
          <ScrollView
            style={[styles.stickerScroll, styles.stickerScrollInline]}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
          >
            {stickerTab === 'saved' ? (
              savedStickers.length === 0 ? (
                <Text style={[styles.stickerEmpty, { color: subtle }]}>
                  No saved stickers yet. Open Stickers and long-press any emoji to keep it here.
                </Text>
              ) : (
                <View style={styles.stickerEmojiGrid}>
                  {savedStickers.map((emoji) => (
                    <TouchableOpacity
                      key={emoji}
                      {...QUICK_TOUCH}
                      style={styles.stickerEmojiCell}
                      onPress={() => setInput((t) => t + emoji)}
                      onLongPress={() => toggleSavedSticker(emoji)}
                      delayLongPress={350}
                    >
                      <Text style={styles.stickerEmojiFont}>{emoji}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )
            ) : (
              Object.entries(REACTION_GROUPS).map(([label, emojis]) => (
                <View key={label} style={styles.stickerSection}>
                  <Text style={[styles.stickerSectionTitle, { color: subtle }]}>{label}</Text>
                  <View style={styles.stickerEmojiGrid}>
                    {emojis.map((emoji) => (
                      <TouchableOpacity
                        key={`${label}-${emoji}`}
                        {...QUICK_TOUCH}
                        style={styles.stickerEmojiCell}
                        onPress={() => setInput((t) => t + emoji)}
                        onLongPress={() => toggleSavedSticker(emoji)}
                        delayLongPress={350}
                      >
                        <Text style={styles.stickerEmojiFont}>{emoji}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ))
            )}
          </ScrollView>
          <TouchableOpacity style={styles.stickerDoneBtn} onPress={() => setShowStickerPanel(false)} {...QUICK_TOUCH}>
            <Text style={{ color: th.accent, fontWeight: '800' }}>Done</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Composer — Telegram-style row: + · pill input · mic */}
      <View
        style={[
          styles.composerCard,
          {
            borderColor: border,
            backgroundColor: isRecording
              ? isDarkMode
                ? '#121416'
                : '#E2E4E8'
              : isDarkMode
                ? th.surfaceElevated
                : th.surface,
            paddingBottom: keyboardBottomInset > 0 ? 10 : Math.max(insets.bottom, 8),
            paddingTop: 10,
            marginHorizontal: 8,
            marginTop: 4,
            marginBottom: 2,
          },
        ]}
      >
        {isRecording ? (
          <VoiceRecordingDock
            isDark={isDarkMode}
            onDelete={cancelVoiceRecording}
            onStop={stopVoiceRecording}
          />
        ) : (
          <View style={styles.composerRow}>
          <TouchableOpacity
            {...QUICK_TOUCH}
            style={[styles.composerCircleBtn, { backgroundColor: composerCircleBg, opacity: canSend ? 1 : 0.45 }]}
            onPress={() => {
              if (!canSend) return;
              setShowAttachmentSheet(true);
            }}
            activeOpacity={0.8}
            accessibilityLabel="Attachments"
            disabled={!canSend}
          >
            <Ionicons name="add" size={28} color={isDarkMode ? '#F7F9F9' : '#0F1419'} />
          </TouchableOpacity>

          <View style={[styles.pillFieldWrap, { backgroundColor: pillInputBg }]}>
            <TextInput
              style={[styles.pillInput, { color: isDarkMode ? '#E7E9EA' : '#0F1419' }]}
              placeholder={editingMessage?.id ? 'Edit message' : 'Message'}
              placeholderTextColor={subtle}
              value={input}
              onChangeText={handleComposerTextChange}
              multiline
              maxLength={4000}
              editable={canSend}
              cursorColor={th.accent}
              selectionColor={isDarkMode ? 'rgba(29,155,240,0.35)' : 'rgba(29,155,240,0.25)'}
            />
            <View style={styles.pillTrailingSlot} pointerEvents="box-none">
              <Animated.View
                style={[styles.pillTrailingLayer, stickerFadeStyle]}
                pointerEvents={hasSendable ? 'none' : 'auto'}
              >
                <TouchableOpacity
                  {...QUICK_TOUCH}
                  onPress={() => {
                    if (!canSend) return;
                    setShowStickerPanel((open) => {
                      const next = !open;
                      if (next) {
                        Keyboard.dismiss();
                        setStickerTab('all');
                      }
                      return next;
                    });
                  }}
                  style={[styles.stickerHit, { opacity: canSend ? 1 : 0.45 }]}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel="Stickers"
                  disabled={!canSend}
                >
                  <Ionicons name="happy-outline" size={24} color={isDarkMode ? '#E7E9EA' : '#536471'} />
                </TouchableOpacity>
              </Animated.View>
              <Animated.View
                style={[styles.pillTrailingLayer, sendFadeStyle]}
                pointerEvents={!hasSendable ? 'none' : 'auto'}
              >
                <TouchableOpacity
                  {...QUICK_TOUCH}
                  onPress={onSend}
                  disabled={sending || !hasSendable || !canSend}
                  style={[
                    styles.pillSendOrb,
                    { backgroundColor: th.accent, shadowColor: th.accent },
                    (sending || !hasSendable || !canSend) && styles.pillSendOrbDim,
                  ]}
                  activeOpacity={0.85}
                  accessibilityLabel="Send"
                >
                  {sending ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Ionicons name="arrow-up" size={22} color="#fff" />
                  )}
                </TouchableOpacity>
              </Animated.View>
            </View>
          </View>

          <TouchableOpacity
            {...QUICK_TOUCH}
            style={[
              styles.composerCircleBtn,
              {
                backgroundColor: composerCircleBg,
                opacity: canSend ? 1 : 0.45,
              },
            ]}
            onPress={onMicPress}
            activeOpacity={0.8}
            accessibilityLabel="Record voice"
            disabled={!canSend}
          >
            <Ionicons name="mic" size={22} color={isDarkMode ? '#F7F9F9' : '#0F1419'} />
          </TouchableOpacity>
        </View>
        )}
      </View>
      </View>

      <Modal
        visible={showAttachmentSheet}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAttachmentSheet(false)}
      >
        <Pressable style={styles.attachBackdrop} onPress={() => setShowAttachmentSheet(false)}>
          <Pressable
            style={[styles.attachSheet, { backgroundColor: isDarkMode ? '#16181C' : '#fff', borderColor: border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.attachSheetHandle} />
            <Text style={[styles.attachSheetTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>Share</Text>
            <View style={styles.attachList}>
              {ATTACHMENT_ACTIONS.map((item, idx) => (
                <TouchableOpacity
                  key={item.id}
                  {...QUICK_TOUCH}
                  style={[
                    styles.attachListRow,
                    { borderTopColor: idx === 0 ? 'transparent' : (isDarkMode ? '#2F3336' : '#E5E7EB') },
                  ]}
                  onPress={() => handleAttachmentSelect(item.id)}
                  activeOpacity={0.85}
                >
                  <View style={[styles.attachListIcon, { backgroundColor: th.accentSoft }]}>
                    <Ionicons name={item.icon} size={20} color={th.accent} />
                  </View>
                  <Text style={[styles.attachListLabel, { color: isDarkMode ? '#E7E9EA' : '#0F1419' }]}>{item.label}</Text>
                  <Ionicons name="chevron-forward" size={18} color={isDarkMode ? '#71767B' : '#9CA3AF'} />
                </TouchableOpacity>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={pollModalOpen} transparent animationType="fade" onRequestClose={() => setPollModalOpen(false)}>
        <Pressable style={styles.pollBackdrop} onPress={() => setPollModalOpen(false)}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 18 : 0}
          >
            <Pressable
              style={[styles.pollModal, { backgroundColor: isDarkMode ? '#16181C' : '#fff', borderColor: border }]}
              onPress={(e) => e.stopPropagation()}
            >
              <ScrollView keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false}>
                <Text style={[styles.pollModalTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>New poll</Text>
                <TextInput
                  style={[
                    styles.pollInput,
                    {
                      color: isDarkMode ? '#E7E9EA' : '#0F1419',
                      borderColor: border,
                      backgroundColor: isDarkMode ? '#202327' : '#F8FAFC',
                    },
                  ]}
                  placeholder="Ask a question…"
                  placeholderTextColor={subtle}
                  value={pollQuestion}
                  onChangeText={setPollQuestion}
                />
                {pollOptions.map((opt, idx) => (
                  <TextInput
                    key={`po-${idx}`}
                    style={[
                      styles.pollInput,
                      {
                        color: isDarkMode ? '#E7E9EA' : '#0F1419',
                        borderColor: border,
                        backgroundColor: isDarkMode ? '#202327' : '#F8FAFC',
                      },
                    ]}
                    placeholder={`Option ${idx + 1}`}
                    placeholderTextColor={subtle}
                    value={opt}
                    onChangeText={(t) => setPollOptions((prev) => prev.map((p, i) => (i === idx ? t : p)))}
                  />
                ))}
                <View style={styles.pollActions}>
                  {pollOptions.length < 4 ? (
                    <TouchableOpacity onPress={() => setPollOptions((p) => [...p, ''])} style={styles.pollSecondaryBtn} {...QUICK_TOUCH}>
                      <Text style={{ color: th.accent, fontWeight: '700' }}>Add option</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                  <TouchableOpacity onPress={() => setPollModalOpen(false)} style={styles.pollSecondaryBtn} {...QUICK_TOUCH}>
                    <Text style={{ color: subtle, fontWeight: '700' }}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={submitPoll} style={[styles.pollPrimaryBtn, { backgroundColor: th.accent }]} {...QUICK_TOUCH}>
                    <Text style={styles.pollPrimaryBtnTxt}>Send poll</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </Pressable>
          </KeyboardAvoidingView>
        </Pressable>
      </Modal>

      {!isDm && !camEntryDone ? (
        <CamChatEntrySplash
          dataReady={!loading}
          isDarkMode={isDarkMode}
          onFinished={() => setCamEntryDone(true)}
        />
      ) : null}
    </View>
  );
});

ChatScreen.displayName = 'ChatScreen';

const styles = StyleSheet.create({
  root: { flex: 1 },
  keyboardInner: { flex: 1 },
  listFlex: { flex: 1 },
  headerMerged: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  headerAvatar: { width: 36, height: 36, borderRadius: 18 },
  headerAvatarFallback: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  headerTextCol: { flex: 1, minWidth: 0 },
  headerTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  headerTitleLine: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  /** Matches CamChatEntrySplash lettering — scaled for compact header */
  headerCamBrandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'nowrap',
    alignSelf: 'flex-start',
    minWidth: 0,
  },
  headerCamPartHit: {
    paddingVertical: 2,
    paddingRight: 1,
  },
  headerChatPartHit: {
    paddingVertical: 2,
    paddingLeft: 1,
  },
  headerCamPart: {
    fontSize: 22,
    fontWeight: '200',
    fontStyle: 'italic',
    letterSpacing: 0.8,
  },
  headerChatPart: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -1.2,
    marginLeft: 2,
  },
  headerMetaLine: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  privatePillWrap: { position: 'relative', alignSelf: 'flex-start' },
  privatePill: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 11,
    alignSelf: 'flex-start',
  },
  privatePillTxt: { fontSize: 11, fontWeight: '900', color: '#1d9bf0', letterSpacing: 0.2 },
  privateHeaderBadge: {
    position: 'absolute',
    top: -6,
    right: -8,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: '#22c55e',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  privateHeaderBadgeTxt: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  liveDotWrap: { paddingRight: 4 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22c55e' },
  backHit: { padding: 6 },
  banner: { padding: 10, backgroundColor: 'rgba(244,33,46,0.12)' },
  bannerTxt: { color: '#F4212E', textAlign: 'center', fontWeight: '600', fontSize: 13, lineHeight: 18 },
  bannerBtn: {
    marginTop: 10,
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(244,33,46,0.22)',
  },
  bannerBtnTxt: { color: '#F4212E', fontWeight: '700', fontSize: 13 },
  lockBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  lockBannerText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listPad: { paddingHorizontal: 10, paddingVertical: 10, paddingBottom: 6 },
  empty: { textAlign: 'center', marginTop: 36, fontSize: 15 },
  gate: { flex: 1, paddingHorizontal: 24 },
  gateTitle: { fontSize: 22, fontWeight: '800', marginTop: 20 },
  chatRowStack: { marginHorizontal: -10, marginBottom: 16 },
  dateDividerWrap: {
    marginHorizontal: 0,
    marginTop: 4,
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  dateDividerMid: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateDividerTxt: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
    textAlign: 'center',
    maxWidth: '92%',
  },
  gateCamBrandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 20,
    flexWrap: 'wrap',
  },
  gateCamPart: {
    fontSize: 36,
    fontWeight: '200',
    fontStyle: 'italic',
    letterSpacing: 1,
  },
  gateChatPart: {
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: -1.5,
    marginLeft: 2,
  },
  gateSub: { fontSize: 15, marginTop: 10, lineHeight: 22 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingRight: 2,
  },
  rowMine: {},
  threadRail: { width: 3, borderRadius: 2, marginRight: 6, marginTop: 4, minHeight: 44, alignSelf: 'stretch' },
  threadRailSpacer: { width: 3, marginRight: 6 },
  avatarCol: { marginRight: 8 },
  avatarImg: { width: 40, height: 40, borderRadius: 20 },
  avatarFallback: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarFallbackTxt: { color: '#fff', fontWeight: '800', fontSize: 13 },
  bubbleWrap: { flex: 1, minWidth: 0 },
  bubbleWrapMine: {},
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6, marginBottom: 4 },
  nameRowMain: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', minWidth: 0 },
  displayName: { fontWeight: '800', fontSize: 14, marginRight: 4, flexShrink: 1 },
  dot: { marginHorizontal: 4, fontWeight: '700' },
  time: { fontSize: 12, fontWeight: '600' },
  program: { fontSize: 11, fontWeight: '600', flexShrink: 1 },
  messageSentAtInline: { fontSize: 11, fontWeight: '600', maxWidth: '36%', flexShrink: 0, textAlign: 'right', marginTop: 1 },
  replyPreviewFrame: {
    marginBottom: 8,
    alignSelf: 'stretch',
  },
  replyPreviewInner: {
    flexDirection: 'row',
    padding: 8,
    alignItems: 'stretch',
  },
  replyLineRail: {
    marginRight: 8,
    alignSelf: 'stretch',
    minHeight: 28,
  },
  replyAuthor: { fontSize: 11, fontWeight: '800', marginBottom: 2 },
  replySnippet: { fontSize: 12, lineHeight: 17 },
  body: { fontSize: 15, lineHeight: 21, marginBottom: 6 },
  mediaBlock: { position: 'relative', marginBottom: 8, alignSelf: 'stretch', width: '100%' },
  attImage: { borderRadius: 14, backgroundColor: '#111' },
  attVideoWrap: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#000',
    position: 'relative',
  },
  attVideo: { width: '100%', height: '100%' },
  mediaOverlayRow: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    gap: 6,
    zIndex: 4,
  },
  videoDurationOverlay: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 52,
    alignItems: 'center',
    zIndex: 2,
  },
  videoDurationText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: 'hidden',
  },
  videoSpeakerBtn: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  mediaIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatFilePreviewWrap: {
    marginBottom: 8,
    alignSelf: 'stretch',
    width: '100%',
    minWidth: 0,
  },
  chatFileViewerRoot: { flex: 1 },
  chatFileViewerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  chatFileViewerHeaderBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  chatFileViewerTitle: { flex: 1, fontSize: 16, fontWeight: '800', minWidth: 0 },
  chatFileViewerBody: { flex: 1 },
  chatFileViewerWeb: { flex: 1, backgroundColor: 'transparent' },
  chatFileViewerCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  chatFileViewerLoader: { backgroundColor: 'rgba(255,255,255,0.06)' },
  chatFileViewerErrorTitle: { marginTop: 12, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  chatFileViewerErrorSub: { marginTop: 8, fontSize: 14, fontWeight: '600', textAlign: 'center', lineHeight: 20 },
  actionRowOuter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    width: '100%',
    flexWrap: 'nowrap',
  },
  actionRowCluster: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    minWidth: 0,
    gap: 12,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingRight: 2,
  },
  actionMetricTxt: {
    fontSize: 12,
    fontWeight: '800',
    minWidth: 10,
    letterSpacing: 0.1,
  },
  actionRowTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    marginLeft: 8,
    gap: 14,
  },
  actionChipInviteBare: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    flexShrink: 0,
    marginLeft: 8,
  },
  actionChipInviteLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
    maxWidth: 120,
  },
  reactionPlainRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 6 },
  reactionBare: { paddingVertical: 2, paddingHorizontal: 2 },
  reactionBareEmoji: { fontSize: 17, lineHeight: 22 },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  replyBarLabel: { fontSize: 11, fontWeight: '800' },
  replyBarTxt: { fontSize: 12, marginTop: 2 },
  pendingToolbarOuter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  pendingToolbarInner: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pendingScroll: { flex: 1, minWidth: 0, maxWidth: SCREEN_W * 0.76 },
  pendingScrollContent: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 2 },
  pendingViewOnceSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingLeft: 2,
    paddingVertical: 0,
  },
  pendingViewOnceLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 0.8, marginRight: 2 },
  pendingViewOnceSwitch: { transform: [{ scaleX: 0.58 }, { scaleY: 0.58 }], marginRight: -6 },
  pendingChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    maxWidth: 200,
  },
  pendingTxt: { fontSize: 11, fontWeight: '600', maxWidth: 140 },
  typingAboveComposer: {
    marginHorizontal: 8,
    marginBottom: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    overflow: 'hidden',
  },
  previewAudioRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  previewPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewTitle: { fontSize: 13, fontWeight: '800' },
  previewSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  previewRemoveBtn: { padding: 6 },
  composerCard: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
  },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  composerCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillFieldWrap: {
    flex: 1,
    borderRadius: 22,
    minHeight: 44,
    position: 'relative',
    justifyContent: 'center',
  },
  pillInput: {
    minHeight: 44,
    maxHeight: 120,
    paddingLeft: 16,
    paddingRight: 52,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    fontSize: 15,
    borderWidth: 0,
    backgroundColor: 'transparent',
  },
  pillTrailingSlot: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 48,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillTrailingLayer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stickerHit: { padding: 4, justifyContent: 'center', alignItems: 'center' },
  pillSendOrb: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  pillSendOrbDim: { opacity: 0.4 },
  attachBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  attachSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 20,
  },
  attachSheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(113,118,123,0.5)',
    marginBottom: 12,
  },
  attachSheetTitle: { fontSize: 18, fontWeight: '800', marginBottom: 14 },
  attachList: { marginBottom: 6 },
  attachListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  attachListIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachListLabel: { flex: 1, fontSize: 14, fontWeight: '700' },
  pollBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  pollModal: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    maxHeight: SCREEN_H * 0.72,
  },
  pollModalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 12 },
  pollInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 15,
    marginBottom: 10,
  },
  pollActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginTop: 8 },
  pollSecondaryBtn: { paddingVertical: 10, paddingHorizontal: 6 },
  pollPrimaryBtn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, marginLeft: 'auto' },
  pollPrimaryBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  pollCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  pollHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  pollTitle: { flex: 1, fontSize: 14, fontWeight: '900' },
  pollOptionsWrap: { gap: 10 },
  pollOptionRow: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  pollOptionPicked: { borderColor: '#1d9bf0' },
  pollOptionTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  pollOptionText: { flex: 1, fontSize: 13, fontWeight: '700' },
  pollCountText: { fontSize: 12, fontWeight: '800' },
  pollBarTrack: { height: 6, borderRadius: 4, overflow: 'hidden' },
  pollBarFill: { height: 6, borderRadius: 4 },
  pollMeta: { marginTop: 10, fontSize: 12, fontWeight: '600' },
  audioCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  audioCardBody: { flex: 1, minWidth: 0, gap: 6 },
  audioTimelineTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 2,
  },
  audioTimelineFill: {
    height: 5,
    borderRadius: 3,
    backgroundColor: '#1d9bf0',
  },
  audioTimeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  audioTimeTxt: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  audioPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioName: { fontSize: 13, fontWeight: '800' },
  audioHint: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  contactShareCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  contactShareHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  contactShareTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  contactShareName: { fontSize: 16, fontWeight: '900', marginBottom: 10 },
  contactShareRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  contactShareMeta: { flex: 1, fontSize: 14, fontWeight: '600' },
  stickerPanelInline: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 4,
    maxHeight: SCREEN_H * 0.4,
    overflow: 'hidden',
  },
  stickerPanelGrab: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(113,118,123,0.45)',
    marginBottom: 8,
  },
  stickerTabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(113,118,123,0.25)' },
  stickerTab: { paddingVertical: 12, paddingHorizontal: 16, marginRight: 8 },
  stickerTabTxt: { fontSize: 15, fontWeight: '800' },
  stickerHint: { fontSize: 11, fontWeight: '600', marginTop: 8, marginBottom: 6 },
  stickerScroll: {},
  stickerScrollInline: {
    maxHeight: Math.min(240, Math.round(SCREEN_H * 0.28)),
  },
  stickerSection: { marginBottom: 14 },
  stickerSectionTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6, marginBottom: 8, textTransform: 'uppercase' },
  stickerEmojiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stickerEmojiCell: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerEmojiFont: { fontSize: 28 },
  stickerEmpty: { textAlign: 'center', paddingVertical: 28, fontSize: 14, lineHeight: 20, paddingHorizontal: 12 },
  stickerDoneBtn: { alignSelf: 'center', paddingVertical: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  reactionModal: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    maxHeight: SCREEN_H * 0.55,
  },
  reactionModalTitle: { fontSize: 17, fontWeight: '800', marginBottom: 10 },
  reactionGroup: { marginBottom: 12 },
  reactionGroupLabel: { fontSize: 11, fontWeight: '800', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  reactionGroupRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  reactionEmojiCell: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionEmojiLarge: { fontSize: 24 },
  reactionModalClose: { alignSelf: 'center', marginTop: 8, padding: 10 },
  lightboxRoot: {
    flex: 1,
    backgroundColor: '#000',
    width: SCREEN_W,
    height: SCREEN_H,
  },
  lightboxDimLayer: {
    backgroundColor: '#000',
  },
  lightboxMediaStage: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 4,
    elevation: 6,
  },
  lightboxMediaFill: {
    width: SCREEN_W,
    height: SCREEN_H,
  },
  lightboxVideoStage: {
    width: SCREEN_W,
    height: SCREEN_H,
    backgroundColor: '#000',
    justifyContent: 'center',
  },
  lightboxCloseFAB: {
    position: 'absolute',
    zIndex: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxSaveFAB: {
    position: 'absolute',
    zIndex: 20,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  lightboxSaveTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  dmMenuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 20, 25, 0.52)',
    justifyContent: 'flex-end',
  },
  dmMenuSheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 20,
    maxHeight: SCREEN_H * 0.72,
  },
  dmMenuHandleWrap: { alignItems: 'center', paddingVertical: 8 },
  dmMenuHandle: { width: 40, height: 4, borderRadius: 2 },
  dmMenuTitle: { fontSize: 18, fontWeight: '800', paddingHorizontal: 12, marginBottom: 2 },
  dmMenuSubtitle: { fontSize: 12, fontWeight: '600', paddingHorizontal: 12, marginBottom: 10 },
  dmMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dmMenuRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  dmMenuRowText: { flex: 1, minWidth: 0 },
  dmMenuRowTitle: { fontSize: 16, fontWeight: '700' },
  dmMenuRowHint: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  dmMenuCancelBtn: {
    marginTop: 10,
    marginHorizontal: 12,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  dmMenuCancelTxt: { fontSize: 16, fontWeight: '800' },
  viewOnceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 10,
    minHeight: 52,
    maxWidth: 260,
    alignSelf: 'flex-start',
  },
  viewOnceStripThumb: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewOnceStripTitle: { fontSize: 14, fontWeight: '800' },
  viewOnceStripHint: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  viewOnceStripBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(29,155,240,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewOnceStripBadgeTxt: { fontSize: 13, fontWeight: '900', color: '#1d9bf0' },
  viewOnceSenderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  viewOnceSenderBadgeTxt: { fontSize: 10, fontWeight: '800', letterSpacing: 0.35 },
  viewOnceModalRoot: {
    flex: 1,
    width: '100%',
    backgroundColor: '#000',
  },
  viewOnceModalHeaderPad: {
    paddingHorizontal: 16,
  },
  viewOnceModalTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewOnceModalTitle: { fontSize: 17, fontWeight: '800' },
  viewOnceModalDoneBtn: {
    minWidth: 72,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewOnceModalDoneTxt: { color: '#fff', fontSize: 15, fontWeight: '800' },
  viewOnceModalHint: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
    marginBottom: 10,
    color: 'rgba(255,255,255,0.72)',
  },
  viewOnceModalBody: { flex: 1, justifyContent: 'center', width: '100%' },
  viewOnceModalImageScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  viewOnceModalImage: {
    backgroundColor: 'transparent',
  },
  viewOnceModalVideo: {
    alignSelf: 'center',
    backgroundColor: '#000',
    overflow: 'hidden',
  },
  viewOnceModalVoiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  viewOnceModalVoicePlay: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewOnceModalVoiceTitle: { fontSize: 16, fontWeight: '800' },
});

export default ChatScreen;
