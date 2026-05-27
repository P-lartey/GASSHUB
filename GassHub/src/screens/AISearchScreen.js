import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
  Keyboard,
  Dimensions,
  Modal,
  Pressable,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import AppScreenHeader from '../components/AppScreenHeader';
import { uploadChatMedia, getChatMediaUploadUserAlert } from '../hooks/useGlobalChat';
import { APP_SHELL } from '../theme/appShellTheme';

const { width: SCREEN_W } = Dimensions.get('window');

const VELLI_ATTACHMENT_ACTIONS = [
  { id: 'camera', label: 'Camera', icon: 'camera' },
  { id: 'media', label: 'Photos', icon: 'images' },
  { id: 'document', label: 'Documents', icon: 'document-text' },
];

/** Native square crop / zoom — same as profile & chat image picks */
const IMAGE_PICK_EDITOR = {
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.88,
};

const SUGGESTIONS = [
  'Summarize my last topic',
  'Explain a concept simply',
  'Quiz me on key terms',
];

/**
 * Velli — AI learning assistant.
 * Keyboard lifts the composer on iOS + Android; images upload to Firebase Storage (chatMedia/{uid}).
 */
const AISearchScreen = ({ onClose }) => {
  const { colors, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const { currentUser } = useAuth();
  const uid = currentUser?.uid;

  const [inputMessage, setInputMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversation, setConversation] = useState([]);
  const [keyboardBottomInset, setKeyboardBottomInset] = useState(0);
  const [showAttachmentMenu, setShowAttachmentMenu] = useState(false);
  /** Pending upload: image (camera/gallery) or document — Firebase Storage under chatMedia/{uid} */
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const scrollViewRef = useRef(null);

  const scrollToEnd = useCallback(() => {
    setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 80);
  }, []);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvt, (e) => {
      setKeyboardBottomInset(e?.endCoordinates?.height ?? 0);
      scrollToEnd();
    });
    const onHide = Keyboard.addListener(hideEvt, () => setKeyboardBottomInset(0));
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, [scrollToEnd]);

  useEffect(() => {
    scrollToEnd();
  }, [conversation.length, isLoading, scrollToEnd]);

  const uploadLocalToFirebase = useCallback(
    async ({ uri, mimeType, name }) => {
      if (!uid) {
        Alert.alert('Sign in required', 'Sign in to attach files to Velli.');
        return null;
      }
      try {
        const { url } = await uploadChatMedia(uri, uid, mimeType || 'application/octet-stream', name || 'file');
        return url;
      } catch (e) {
        const { title, message } = getChatMediaUploadUserAlert(e);
        Alert.alert(title, message);
        return null;
      }
    },
    [uid]
  );

  const pickFromCamera = useCallback(async () => {
    if (!uid) {
      Alert.alert('Sign in required', 'Sign in to attach images.');
      return;
    }
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Camera access is required.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        ...IMAGE_PICK_EDITOR,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setPendingAttachment({ kind: 'image', localUri: asset.uri, remoteUrl: null, mimeType: asset.mimeType, uploading: true });
      const url = await uploadLocalToFirebase({
        uri: asset.uri,
        mimeType: asset.mimeType || 'image/jpeg',
        name: asset.fileName || 'velli-camera.jpg',
      });
      if (!url) {
        setPendingAttachment(null);
        return;
      }
      setPendingAttachment((p) => (p && p.kind === 'image' ? { ...p, remoteUrl: url, uploading: false } : p));
    } catch (e) {
      setPendingAttachment(null);
      const { title, message } = getChatMediaUploadUserAlert(e);
      Alert.alert(title || 'Camera', message);
    }
  }, [uid, uploadLocalToFirebase]);

  const pickFromLibrary = useCallback(async () => {
    if (!uid) {
      Alert.alert('Sign in required', 'Sign in to attach images.');
      return;
    }
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Photo library access is required.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        ...IMAGE_PICK_EDITOR,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setPendingAttachment({ kind: 'image', localUri: asset.uri, remoteUrl: null, mimeType: asset.mimeType, uploading: true });
      const url = await uploadLocalToFirebase({
        uri: asset.uri,
        mimeType: asset.mimeType || 'image/jpeg',
        name: asset.fileName || 'velli-photo.jpg',
      });
      if (!url) {
        setPendingAttachment(null);
        return;
      }
      setPendingAttachment((p) => (p && p.kind === 'image' ? { ...p, remoteUrl: url, uploading: false } : p));
    } catch (e) {
      setPendingAttachment(null);
      const { title, message } = getChatMediaUploadUserAlert(e);
      Alert.alert(title || 'Photos', message);
    }
  }, [uid, uploadLocalToFirebase]);

  const pickDocument = useCallback(async () => {
    if (!uid) {
      Alert.alert('Sign in required', 'Sign in to attach documents.');
      return;
    }
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: '*/*',
      });
      if (result.canceled || !result.assets?.[0]) return;
      const f = result.assets[0];
      setPendingAttachment({
        kind: 'document',
        localUri: f.uri,
        remoteUrl: null,
        mimeType: f.mimeType || 'application/octet-stream',
        name: f.name || 'file',
        uploading: true,
      });
      const url = await uploadLocalToFirebase({
        uri: f.uri,
        mimeType: f.mimeType || 'application/octet-stream',
        name: f.name || 'file',
      });
      if (!url) {
        setPendingAttachment(null);
        return;
      }
      setPendingAttachment((p) =>
        p && p.kind === 'document' ? { ...p, remoteUrl: url, uploading: false } : p
      );
    } catch (e) {
      setPendingAttachment(null);
      const { title, message } = getChatMediaUploadUserAlert(e);
      Alert.alert(title || 'Document', message);
    }
  }, [uid, uploadLocalToFirebase]);

  const handleVelliAttachmentSelect = useCallback(
    async (id) => {
      setShowAttachmentMenu(false);
      Keyboard.dismiss();
      switch (id) {
        case 'camera':
          await pickFromCamera();
          break;
        case 'media':
          await pickFromLibrary();
          break;
        case 'document':
          await pickDocument();
          break;
        default:
          break;
      }
    },
    [pickFromCamera, pickFromLibrary, pickDocument]
  );

  const clearPendingAttachment = useCallback(() => setPendingAttachment(null), []);

  const sendMessage = async () => {
    const text = inputMessage.trim();
    const hasAttach = Boolean(pendingAttachment?.localUri);
    if (!text && !hasAttach) return;
    if (pendingAttachment?.uploading) {
      Alert.alert('Please wait', 'Your file is still uploading.');
      return;
    }

    let imageUrl = null;
    let documentUrl = null;
    let documentName = null;

    if (pendingAttachment?.kind === 'image') {
      imageUrl = pendingAttachment.remoteUrl || null;
      if (hasAttach && !imageUrl && uid) {
        imageUrl = await uploadLocalToFirebase({
          uri: pendingAttachment.localUri,
          mimeType: pendingAttachment.mimeType || 'image/jpeg',
          name: 'velli.jpg',
        });
        if (!imageUrl) return;
      }
    } else if (pendingAttachment?.kind === 'document') {
      documentUrl = pendingAttachment.remoteUrl || null;
      documentName = pendingAttachment.name || 'file';
      if (hasAttach && !documentUrl && uid) {
        documentUrl = await uploadLocalToFirebase({
          uri: pendingAttachment.localUri,
          mimeType: pendingAttachment.mimeType || 'application/octet-stream',
          name: documentName,
        });
        if (!documentUrl) return;
      }
    }

    if (hasAttach && !imageUrl && !documentUrl) {
      Alert.alert('Upload failed', 'Could not upload your attachment. Try again.');
      return;
    }

    const displayText =
      text ||
      (pendingAttachment?.kind === 'image'
        ? 'What can you tell me about this image?'
        : pendingAttachment?.kind === 'document'
          ? `I've attached a document: ${documentName}`
          : '');
    const userMessage = {
      role: 'user',
      content: displayText,
      ...(imageUrl ? { imageUrl } : {}),
      ...(documentUrl ? { documentUrl, documentName } : {}),
    };
    const updatedConversation = [...conversation, userMessage];

    setConversation(updatedConversation);
    setInputMessage('');
    setPendingAttachment(null);
    setIsLoading(true);
    scrollToEnd();

    const lower = displayText.toLowerCase();
    if (lower.includes('velli') || lower.includes('assistant')) {
      setTimeout(() => {
        setConversation((prev) => [
          ...prev,
          {
            role: 'assistant',
            content:
              'For help with Velli, contact your programme admin or the GassHub support team.',
          },
        ]);
        setIsLoading(false);
        scrollToEnd();
      }, 600);
      return;
    }

    const serverUrl = __DEV__
      ? Platform.OS === 'android'
        ? 'http://10.0.2.2:3000/api/chat-simple'
        : 'http://localhost:3000/api/chat-simple'
      : 'https://your-production-url.com/api/chat-simple';

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(serverUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: displayText,
          imageUrls: imageUrl ? [imageUrl] : [],
          ...(documentUrl ? { documentUrl, documentName } : {}),
          history: updatedConversation.slice(0, -1).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      const data = await response.json().catch(() => ({}));

      if (response.ok && data.reply != null) {
        setConversation((prev) => [...prev, { role: 'assistant', content: String(data.reply) }]);
      } else {
        throw new Error(data.error || `Server error: ${response.status}`);
      }
    } catch (error) {
      if (error.name === 'AbortError' || String(error.message || '').includes('Network')) {
        setConversation((prev) => [
          ...prev,
          {
            role: 'assistant',
            content:
              "I'm having trouble reaching the server. Check your connection or try again in a moment.",
          },
        ]);
      } else {
        Alert.alert('Error', error.message || 'Could not send message.');
      }
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
      scrollToEnd();
    }
  };

  const clearConversation = useCallback(() => {
    Alert.alert('New chat', 'Clear this conversation?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => setConversation([]) },
    ]);
  }, []);

  const canSend =
    (inputMessage.trim().length > 0 || Boolean(pendingAttachment?.localUri)) &&
    !pendingAttachment?.uploading &&
    !isLoading;

  const bg = colors.background;
  const surface = colors.card;
  const border = colors.border;
  const subtle = colors.textMuted;
  const text = colors.text;
  const textSec = colors.textSecondary;

  const composerPadBottom = keyboardBottomInset > 0 ? keyboardBottomInset : Math.max(insets.bottom, 10);
  const th = isDarkMode ? APP_SHELL.dark : APP_SHELL.light;

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      <AppScreenHeader
        title="Velli"
        subtitle="Learning assistant"
        onBack={onClose}
        showUtilities={false}
        trailing={
          conversation.length > 0 ? (
            <TouchableOpacity onPress={clearConversation} hitSlop={12} style={styles.headerTrailingBtn}>
              <Ionicons name="create-outline" size={22} color={colors.primary} />
            </TouchableOpacity>
          ) : null
        }
      />

      <View style={styles.flex}>
        <ScrollView
          ref={scrollViewRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          {conversation.length === 0 ? (
            <View style={styles.hero}>
              <LinearGradient
                colors={isDarkMode ? ['#1a2744', '#0c0f14', '#111827'] : ['#e0f2fe', '#f8fafc', '#ffffff']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroGradient}
              >
                <View style={[styles.orbit, { borderColor: isDarkMode ? 'rgba(29,155,240,0.35)' : 'rgba(29,155,240,0.25)' }]}>
                  <LinearGradient
                    colors={['#1d9bf0', '#7c3aed']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.orbitInner}
                  >
                    <Ionicons name="sparkles" size={36} color="#fff" />
                  </LinearGradient>
                </View>
                <Text style={[styles.heroTitle, { color: text }]}>Ask Velli anything</Text>
                <Text style={[styles.heroSub, { color: textSec }]}>
                  Course concepts, materials, study tips — with optional images for context.
                </Text>
                <View style={styles.chipRow}>
                  {SUGGESTIONS.map((s) => (
                    <TouchableOpacity
                      key={s}
                      style={[styles.chip, { borderColor: border, backgroundColor: surface }]}
                      onPress={() => setInputMessage(s)}
                      activeOpacity={0.85}
                    >
                      <Text style={[styles.chipTxt, { color: textSec }]}>{s}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </LinearGradient>
            </View>
          ) : (
            conversation.map((message, index) => (
              <View
                key={`${index}-${message.role}`}
                style={[styles.msgRow, message.role === 'user' ? styles.msgRowUser : styles.msgRowAi]}
              >
                <View
                  style={[
                    styles.bubble,
                    message.role === 'user' ? styles.bubbleUser : styles.bubbleAi,
                    {
                      backgroundColor: message.role === 'user' ? colors.primary : surface,
                      borderColor: message.role === 'user' ? 'transparent' : border,
                    },
                  ]}
                >
                  {message.imageUrl ? (
                    <Image source={{ uri: message.imageUrl }} style={styles.bubbleImage} resizeMode="cover" />
                  ) : null}
                  {message.documentUrl ? (
                    <View style={styles.bubbleDocRow}>
                      <Ionicons name="document-text" size={20} color={message.role === 'user' ? '#fff' : colors.primary} />
                      <Text
                        style={[styles.bubbleDocName, { color: message.role === 'user' ? '#fff' : text }]}
                        numberOfLines={2}
                      >
                        {message.documentName || 'Document'}
                      </Text>
                    </View>
                  ) : null}
                  <Text
                    style={[
                      styles.bubbleText,
                      { color: message.role === 'user' ? '#fff' : text },
                    ]}
                  >
                    {message.content}
                  </Text>
                </View>
              </View>
            ))
          )}

          {isLoading ? (
            <View style={[styles.msgRow, styles.msgRowAi]}>
              <View style={[styles.bubble, styles.bubbleAi, { backgroundColor: surface, borderColor: border }]}>
                <View style={styles.thinkingRow}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={[styles.thinkingTxt, { color: textSec }]}>Velli is thinking…</Text>
                </View>
              </View>
            </View>
          ) : null}
        </ScrollView>

        {/* Composer pinned above keyboard via paddingBottom = keyboard height */}
        <View style={[styles.composerWrap, { backgroundColor: bg, borderTopColor: border, paddingBottom: composerPadBottom }]}>
          {pendingAttachment ? (
            <View style={[styles.previewStrip, { backgroundColor: surface, borderColor: border }]}>
              {pendingAttachment.kind === 'image' ? (
                <Image source={{ uri: pendingAttachment.localUri }} style={styles.previewThumb} />
              ) : (
                <View style={[styles.previewDocIcon, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#f1f5f9' }]}>
                  <Ionicons name="document-text" size={26} color={colors.primary} />
                </View>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.previewLabel, { color: text }]} numberOfLines={1}>
                  {pendingAttachment.uploading
                    ? 'Uploading…'
                    : pendingAttachment.kind === 'image'
                      ? 'Image attached'
                      : 'Document attached'}
                </Text>
                <Text style={[styles.previewSub, { color: subtle }]} numberOfLines={1}>
                  {pendingAttachment.uploading
                    ? 'Firebase Storage'
                    : pendingAttachment.kind === 'document'
                      ? pendingAttachment.name || 'File'
                      : 'Ready to send'}
                </Text>
              </View>
              <TouchableOpacity onPress={clearPendingAttachment} hitSlop={10} style={styles.previewRemove}>
                <Ionicons name="close-circle" size={26} color={subtle} />
              </TouchableOpacity>
            </View>
          ) : null}

          <View style={[styles.composerCard, { backgroundColor: surface, borderColor: border }]}>
            <TouchableOpacity
              style={[styles.iconCircle, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.06)' : '#f1f5f9' }]}
              onPress={() => setShowAttachmentMenu(true)}
              accessibilityLabel="Add attachment"
            >
              <Ionicons name="add" size={26} color={text} />
            </TouchableOpacity>

            <TextInput
              style={[styles.input, { color: text }]}
              value={inputMessage}
              onChangeText={setInputMessage}
              placeholder="Message Velli…"
              placeholderTextColor={subtle}
              multiline
              maxLength={4000}
              editable={!isLoading}
              textAlignVertical="top"
            />

            <TouchableOpacity
              style={[
                styles.sendOrb,
                {
                  backgroundColor: canSend ? (isDarkMode ? '#f7f9f9' : '#0f1419') : isDarkMode ? '#38444d' : '#e5e7eb',
                },
              ]}
              onPress={sendMessage}
              disabled={!canSend}
              accessibilityLabel="Send message"
            >
              {isLoading ? (
                <ActivityIndicator size="small" color={isDarkMode ? '#0f1419' : '#fff'} />
              ) : (
                <Ionicons name="arrow-up" size={22} color={canSend ? (isDarkMode ? '#0f1419' : '#fff') : subtle} />
              )}
            </TouchableOpacity>
          </View>

          <Text style={[styles.disclaimer, { color: subtle }]}>
            Velli can make mistakes. Verify important information.
          </Text>
        </View>
      </View>

      <Modal visible={showAttachmentMenu} transparent animationType="fade" onRequestClose={() => setShowAttachmentMenu(false)}>
        <Pressable style={styles.attachBackdrop} onPress={() => setShowAttachmentMenu(false)}>
          <Pressable
            style={[
              styles.attachSheet,
              {
                backgroundColor: isDarkMode ? '#16181C' : '#fff',
                borderColor: border,
                paddingBottom: Math.max(insets.bottom, 20),
              },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.attachSheetHandle} />
            <Text style={[styles.attachSheetTitle, { color: isDarkMode ? '#F7F9F9' : '#0F1419' }]}>Share</Text>
            <View style={styles.attachList}>
              {VELLI_ATTACHMENT_ACTIONS.map((item, idx) => (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.attachListRow,
                    { borderTopColor: idx === 0 ? 'transparent' : isDarkMode ? '#2F3336' : '#E5E7EB' },
                  ]}
                  onPress={() => handleVelliAttachmentSelect(item.id)}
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
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  headerTrailingBtn: { padding: 4 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, flexGrow: 1 },
  hero: { minHeight: 280, marginBottom: 8 },
  heroGradient: {
    borderRadius: 20,
    paddingVertical: 28,
    paddingHorizontal: 20,
    overflow: 'hidden',
  },
  orbit: {
    alignSelf: 'center',
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    padding: 4,
    marginBottom: 20,
  },
  orbitInner: {
    flex: 1,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 24, fontWeight: '800', textAlign: 'center', letterSpacing: -0.5 },
  heroSub: { fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 10, maxWidth: SCREEN_W - 64, alignSelf: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 22 },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipTxt: { fontSize: 13, fontWeight: '600' },
  msgRow: { marginBottom: 14, width: '100%' },
  msgRowUser: { alignItems: 'flex-end' },
  msgRowAi: { alignItems: 'flex-start' },
  bubble: {
    maxWidth: '88%',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bubbleUser: { borderBottomRightRadius: 4 },
  bubbleAi: { borderBottomLeftRadius: 4 },
  bubbleImage: { width: 220, height: 160, borderRadius: 12, marginBottom: 10, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.06)' },
  bubbleDocRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, maxWidth: '100%' },
  bubbleDocName: { flex: 1, fontSize: 14, fontWeight: '600' },
  bubbleText: { fontSize: 16, lineHeight: 22 },
  thinkingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thinkingTxt: { fontSize: 15 },
  composerWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  previewStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 8,
    marginBottom: 10,
    gap: 10,
  },
  previewThumb: { width: 52, height: 52, borderRadius: 10, backgroundColor: '#00000014' },
  previewDocIcon: {
    width: 52,
    height: 52,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewLabel: { fontSize: 15, fontWeight: '700' },
  previewSub: { fontSize: 12, marginTop: 2 },
  previewRemove: { padding: 4 },
  composerCard: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 6,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 6,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    maxHeight: 120,
    paddingVertical: 10,
    paddingHorizontal: 8,
    minHeight: 44,
  },
  sendOrb: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  disclaimer: { fontSize: 11, textAlign: 'center', marginTop: 10, paddingHorizontal: 8 },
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
});

export default AISearchScreen;
