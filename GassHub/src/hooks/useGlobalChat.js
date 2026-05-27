import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '../services/FirebaseConfig';
import { bumpCamChatPublicStat, bumpReplyStatsIfGlobalParent } from '../services/camChatPublicProfile';

export const GLOBAL_CHAT_COLLECTION = 'globalChatMessages';

/** Single-doc settings for campus (group) chat — read by app, written from admin CamChat. */
export const CAM_CHAT_SETTINGS_COLLECTION = 'camChatSettings';
export const CAM_CHAT_SETTINGS_DOC_ID = 'settings';

const PAGE_SIZE = 100;

/** Must match `withinLimit(...)` on `match /chatMedia/...` in `storage.rules` (strictly less than this value). */
export const CHAT_MEDIA_MAX_BYTES = 52 * 1024 * 1024;

function formatChatAttachmentSize(bytes) {
  const n = Number(bytes) || 0;
  const mb = n / (1024 * 1024);
  if (mb >= 1) return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1)} MB`;
  const kb = n / 1024;
  if (kb >= 1) return `${kb >= 10 ? Math.round(kb) : kb.toFixed(1)} KB`;
  return `${Math.round(n)} B`;
}

export class ChatMediaTooLargeError extends Error {
  constructor(actualBytes) {
    super(
      `This file is about ${formatChatAttachmentSize(actualBytes)}. Chat uploads must be smaller than ${formatChatAttachmentSize(CHAT_MEDIA_MAX_BYTES)} each (about 52 MB). Try a shorter clip, lower quality, or compress the video.`
    );
    this.name = 'ChatMediaTooLargeError';
    this.code = 'CHAT_MEDIA_TOO_LARGE';
    this.actualBytes = actualBytes;
    this.maxBytes = CHAT_MEDIA_MAX_BYTES;
  }
}

export function isOverChatMediaLimit(sizeBytes) {
  const n = Number(sizeBytes);
  if (!Number.isFinite(n) || n <= 0) return false;
  return n >= CHAT_MEDIA_MAX_BYTES;
}

/**
 * Use with Alert.alert(title, message) so users see a clear reason instead of raw Firebase errors.
 */
export function getChatMediaUploadUserAlert(error) {
  const e = error;
  if (e && (e.code === 'CHAT_MEDIA_TOO_LARGE' || e.name === 'ChatMediaTooLargeError')) {
    return { title: 'File too large', message: String(e.message || '') };
  }
  const code = String(e?.code || '');
  const msg = String(e?.message || '');
  if (
    code === 'storage/unauthorized' ||
    /does not have permission|not authorized|PERMISSION_DENIED|permission denied/i.test(msg)
  ) {
    return {
      title: 'Upload not allowed',
      message: `Often this means the file is over the ${formatChatAttachmentSize(CHAT_MEDIA_MAX_BYTES)} chat limit (long or high-quality videos hit this first). Try a smaller file. If it is small, sign out and sign back in and try again.`,
    };
  }
  return {
    title: 'Could not upload',
    message: msg || 'Something went wrong. Please try again.',
  };
}

/**
 * Upload a local file (image/video/document) to Storage for chat.
 * Path is scoped by uid so rules can restrict writes to own folder.
 */
export async function uploadChatMedia(localUri, uid, mimeType, filename) {
  const safe = String(filename || 'file').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const path = `chatMedia/${uid}/${Date.now()}_${safe}`;
  const response = await fetch(localUri);
  const blob = await response.blob();
  const contentType = mimeType || blob.type || 'application/octet-stream';
  if (blob.size >= CHAT_MEDIA_MAX_BYTES) {
    throw new ChatMediaTooLargeError(blob.size);
  }
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, blob, { contentType });
  const url = await getDownloadURL(storageRef);
  return { url, mimeType: contentType };
}

function buildProfilePayload(userDetails, authUser) {
  const rawName = String(userDetails?.name || '').trim();
  const first = String(userDetails?.firstName || '').trim();
  const last = String(userDetails?.lastName || '').trim();
  const displayName =
    String(userDetails?.camChatDisplayName || '').trim() ||
    rawName ||
    [first, last].filter(Boolean).join(' ') ||
    first ||
    'Member';
  const email = String(authUser?.email || userDetails?.email || '').trim();
  const handle = email.includes('@') ? email.split('@')[0].toLowerCase() : 'member';
  return {
    uid: authUser?.uid || userDetails?.uid || '',
    displayName,
    handle,
    programLabel: String(userDetails?.departmentName || userDetails?.level || '').trim() || 'Program',
    profilePhotoUrl: String(userDetails?.profilePhotoUrl || '').trim(),
  };
}

export function useGlobalChat(authUser, userDetails) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [groupChatLocked, setGroupChatLocked] = useState(false);
  const [groupChatLockNotice, setGroupChatLockNotice] = useState('');

  const uid = authUser?.uid || null;

  const profile = useMemo(() => {
    if (!authUser || !userDetails) return null;
    return buildProfilePayload(userDetails, authUser);
  }, [authUser, userDetails]);

  useEffect(() => {
    if (!uid) {
      setMessages([]);
      setLoading(false);
      return undefined;
    }

    const q = query(
      collection(db, GLOBAL_CHAT_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(PAGE_SIZE)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = [];
        snap.forEach((d) => {
          rows.push({ id: d.id, ...d.data() });
        });
        rows.reverse();
        setMessages(rows);
        setLoading(false);
        setError(null);
      },
      (e) => {
        console.warn('globalChat snapshot', e);
        setError(e?.message || 'Chat unavailable');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [uid]);

  useEffect(() => {
    if (!uid) {
      setGroupChatLocked(false);
      setGroupChatLockNotice('');
      return undefined;
    }
    const dref = doc(db, CAM_CHAT_SETTINGS_COLLECTION, CAM_CHAT_SETTINGS_DOC_ID);
    const unsub = onSnapshot(
      dref,
      (snap) => {
        const d = snap.data() || {};
        setGroupChatLocked(Boolean(d.groupLocked));
        setGroupChatLockNotice(String(d.lockNotice || '').trim());
      },
      () => {
        setGroupChatLocked(false);
        setGroupChatLockNotice('');
      }
    );
    return () => unsub();
  }, [uid]);

  const sendMessage = useCallback(
    async ({
      text,
      replyToId,
      replySnippet,
      replyAuthorName,
      attachments = [],
      reshareOfId,
      reshareEmbed,
    }) => {
      if (!uid || !profile) throw new Error('Not signed in');
      if (groupChatLocked) throw new Error('Campus chat is temporarily locked.');
      const trimmed = String(text || '').trim();
      const srcReshare = String(reshareOfId || '').trim();
      const hasReshare = Boolean(srcReshare && reshareEmbed && typeof reshareEmbed === 'object');
      if (!trimmed && (!attachments || attachments.length === 0) && !hasReshare) {
        return;
      }

      await addDoc(collection(db, GLOBAL_CHAT_COLLECTION), {
        ...profile,
        text: trimmed,
        replyToId: replyToId || null,
        replySnippet: replySnippet || null,
        replyAuthorName: replyAuthorName || null,
        reshareOfId: hasReshare ? srcReshare : null,
        reshareEmbed: hasReshare ? reshareEmbed : null,
        attachments,
        reactionsByUser: {},
        createdAt: serverTimestamp(),
      });

      try {
        await bumpCamChatPublicStat(uid, 'postsCount', 1);
      } catch (e) {
        console.warn('camChat postsCount', e);
      }

      const parentId = String(replyToId || '').trim();
      if (parentId) {
        try {
          await bumpReplyStatsIfGlobalParent(parentId, uid);
        } catch (e) {
          console.warn('camChat reply stats', e);
        }
        try {
          await updateDoc(doc(db, GLOBAL_CHAT_COLLECTION, parentId), {
            replyCount: increment(1),
          });
        } catch (e) {
          console.warn('globalChat replyCount increment', e);
        }
      }

      if (hasReshare) {
        try {
          await updateDoc(doc(db, GLOBAL_CHAT_COLLECTION, srcReshare), {
            reshareCount: increment(1),
          });
        } catch (e) {
          console.warn('globalChat reshareCount increment', e);
        }
      }
    },
    [uid, profile, groupChatLocked]
  );

  const incrementInviteTapCount = useCallback(async (messageId) => {
    const mid = String(messageId || '').trim();
    if (!uid || !mid) return;
    try {
      const snap = await getDoc(doc(db, GLOBAL_CHAT_COLLECTION, mid));
      const owner = String(snap.data()?.uid || '').trim();
      await updateDoc(doc(db, GLOBAL_CHAT_COLLECTION, mid), {
        inviteTapCount: increment(1),
      });
      if (owner) {
        try {
          await bumpCamChatPublicStat(owner, 'inviteTapsReceived', 1);
        } catch (e) {
          console.warn('camChat invite stat', e);
        }
      }
    } catch (e) {
      console.warn('globalChat inviteTapCount', e);
    }
  }, [uid]);

  const toggleReaction = useCallback(
    async (messageId, emoji) => {
      if (!uid) return;
      const refDoc = doc(db, GLOBAL_CHAT_COLLECTION, messageId);
      let authorUid = '';
      let prevEmoji = null;
      try {
        const before = await getDoc(refDoc);
        const d = before.data() || {};
        authorUid = String(d.uid || '').trim();
        prevEmoji = d.reactionsByUser?.[uid] ?? null;
      } catch {
        /* ignore */
      }
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(refDoc);
        if (!snap.exists()) return;
        const data = snap.data() || {};
        const reactionsByUser = { ...(data.reactionsByUser || {}) };
        const prev = reactionsByUser[uid];
        if (prev === emoji) {
          delete reactionsByUser[uid];
        } else {
          reactionsByUser[uid] = emoji;
        }
        tx.update(refDoc, { reactionsByUser });
      });
      try {
        const after = await getDoc(refDoc);
        const nextEmoji = after.data()?.reactionsByUser?.[uid] ?? null;
        if (authorUid && authorUid !== uid && nextEmoji && nextEmoji !== prevEmoji) {
          await bumpCamChatPublicStat(authorUid, 'likesReceived', 1);
        }
      } catch (e) {
        console.warn('camChat like stat', e);
      }
    },
    [uid]
  );

  const deleteOwnMessage = useCallback(
    async (messageId) => {
      if (!uid) return;
      const refDoc = doc(db, GLOBAL_CHAT_COLLECTION, messageId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(refDoc);
        if (!snap.exists()) return;
        if (snap.data()?.uid !== uid) return;
        tx.delete(refDoc);
      });
    },
    [uid]
  );

  const updateOwnMessage = useCallback(
    async (messageId, text) => {
      if (!uid) return;
      const trimmed = String(text || '').trim();
      const refDoc = doc(db, GLOBAL_CHAT_COLLECTION, messageId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(refDoc);
        if (!snap.exists()) return;
        const data = snap.data() || {};
        if (data.uid !== uid) return;
        const attachments = Array.isArray(data.attachments) ? data.attachments : [];
        if (!trimmed && attachments.length === 0) {
          throw new Error('empty_message');
        }
        tx.update(refDoc, {
          text: trimmed,
          editedAt: serverTimestamp(),
        });
      });
    },
    [uid]
  );

  const votePoll = useCallback(
    async (messageId, optionIndex) => {
      if (!uid) return;
      const idx = Number(optionIndex);
      if (!Number.isFinite(idx) || idx < 0) return;
      const refDoc = doc(db, GLOBAL_CHAT_COLLECTION, messageId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(refDoc);
        if (!snap.exists()) return;
        const data = snap.data() || {};
        const attachments = Array.isArray(data.attachments) ? [...data.attachments] : [];
        const pollIdx = attachments.findIndex((a) => a?.type === 'poll' && a?.poll);
        if (pollIdx < 0) return;
        const pollAtt = attachments[pollIdx];
        const poll = pollAtt.poll || {};
        const options = Array.isArray(poll.options) ? poll.options : [];
        if (idx >= options.length) return;

        const votersByUid = { ...(poll.votersByUid || {}) };
        const counts = Array.isArray(poll.counts) ? [...poll.counts] : options.map(() => 0);
        while (counts.length < options.length) counts.push(0);

        const prev = votersByUid[uid];
        if (prev === idx) {
          // unvote
          votersByUid[uid] = null;
          counts[idx] = Math.max(0, (counts[idx] || 0) - 1);
        } else {
          if (Number.isFinite(prev) && prev >= 0 && prev < counts.length) {
            counts[prev] = Math.max(0, (counts[prev] || 0) - 1);
          }
          votersByUid[uid] = idx;
          counts[idx] = (counts[idx] || 0) + 1;
        }

        attachments[pollIdx] = {
          ...pollAtt,
          poll: {
            ...poll,
            counts,
            votersByUid,
          },
        };
        tx.update(refDoc, { attachments });
      });
    },
    [uid]
  );

  return {
    messages,
    loading,
    error,
    sendMessage,
    toggleReaction,
    deleteOwnMessage,
    updateOwnMessage,
    incrementInviteTapCount,
    votePoll,
    profile,
    groupChatLocked,
    groupChatLockNotice,
    canChat: Boolean(uid && profile && !groupChatLocked),
  };
}
