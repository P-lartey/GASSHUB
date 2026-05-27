import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../services/FirebaseConfig';
import { bumpCamChatPublicStat, bumpReplyStatsIfDmParent } from '../services/camChatPublicProfile';
import { requestPrivateDmPush } from '../api/pushNotificationsApi';
import { PRIVATE_DM_ROSTER_ROOT } from './usePrivateDmRoster';

export const PRIVATE_DM_COLLECTION = 'privateDMMessages';

const PAGE_SIZE = 100;

/** Firebase returns a long URL in the message when a composite index is missing. */
function parsePrivateDmSnapshotError(err) {
  const raw = String(err?.message || err || '');
  const code = String(err?.code || '');
  const needsIndex =
    code === 'failed-precondition' ||
    /requires an index|The query requires an index/i.test(raw);

  const urlMatch = raw.match(/https:\/\/console\.firebase\.google\.com[^\s`'"]+/);
  const indexUrl = urlMatch ? urlMatch[0].replace(/[`'"]+$/, '') : null;

  if (needsIndex) {
    return {
      message:
        'One-time setup: Firestore needs an index for private messages. Tap the button below, click Create index, wait until it finishes building, then return here.',
      indexUrl,
    };
  }
  return { message: raw || 'Private chat unavailable', indexUrl: null };
}

export function buildDmThreadId(uidA, uidB) {
  const a = String(uidA || '').trim();
  const b = String(uidB || '').trim();
  if (!a || !b || a === b) return null;
  return [a, b].sort().join('_');
}

/** Clears unread badge for a 1:1 thread when the owner opens the conversation. */
export async function markPrivateDmThreadRead(ownerUid, peerUid) {
  const o = String(ownerUid || '').trim();
  const p = String(peerUid || '').trim();
  if (!o || !p || o === p) return;
  try {
    await setDoc(
      doc(db, PRIVATE_DM_ROSTER_ROOT, o, 'peers', p),
      {
        unreadCount: 0,
        lastReadAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (e) {
    console.warn('markPrivateDmThreadRead', e);
  }
}

/** Short line for inbox / roster preview (WhatsApp-style). */
export function buildPrivateDmSnippet({ text, attachments, reshareOfId, reshareEmbed }) {
  const src = String(reshareOfId || '').trim();
  if (src && reshareEmbed && typeof reshareEmbed === 'object') {
    const inner = buildPrivateDmSnippet({
      text: reshareEmbed.text,
      attachments: reshareEmbed.attachments,
    });
    const line = inner ? `Reshared · ${inner}` : 'Reshared';
    return line.length > 72 ? `${line.slice(0, 69)}…` : line;
  }

  const t = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t) return t.length > 72 ? `${t.slice(0, 69)}…` : t;
  const atts = Array.isArray(attachments) ? attachments : [];
  for (const a of atts) {
    if (a?.type === 'poll') return 'Poll';
    if (a?.type === 'contact') return 'Contact';
    if (a?.type === 'sticker') return 'Sticker';
  }
  for (const a of atts) {
    const mime = String(a?.mimeType || '');
    if (a?.type === 'image' || mime.startsWith('image/')) return a?.viewOnce ? 'View-once photo' : 'Photo';
  }
  for (const a of atts) {
    const mime = String(a?.mimeType || '');
    if (a?.type === 'video' || mime.startsWith('video/')) return a?.viewOnce ? 'View-once video' : 'Video';
  }
  for (const a of atts) {
    if (a?.kind === 'voiceNote' || String(a?.mimeType || '').startsWith('audio/'))
      return a?.viewOnce ? 'View-once voice' : 'Voice message';
  }
  if (atts.length) return 'Attachment';
  return '';
}

export function buildProfilePayload(userDetails, authUser) {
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
    programLabel:
      String(userDetails?.departmentName || userDetails?.programName || userDetails?.level || '').trim() ||
      'Program',
    profilePhotoUrl: String(userDetails?.profilePhotoUrl || '').trim(),
  };
}

/** Send opening DM text from campus/directory invite (no hook). Caller should run addPeer first. */
export async function sendPrivateDmTextToPeer({ peerUid, authUser, userDetails, text }) {
  const myUid = authUser?.uid;
  const p = String(peerUid || '').trim();
  if (!myUid || !p || p === myUid) throw new Error('Not signed in');
  const profile = buildProfilePayload(userDetails, authUser);
  if (!profile?.uid) throw new Error('Not signed in');
  const threadId = buildDmThreadId(myUid, p);
  if (!threadId) throw new Error('Invalid chat');
  const trimmed = String(text || '').trim();
  if (!trimmed) return null;

  const blockSnap = await getDoc(doc(db, 'users', p, 'dmBlocks', myUid));
  if (blockSnap.exists()) {
    throw new Error('Your message could not be sent.');
  }

  const msgRef = await addDoc(collection(db, PRIVATE_DM_COLLECTION), {
    threadId,
    ...profile,
    text: trimmed,
    replyToId: null,
    replySnippet: null,
    replyAuthorName: null,
    reshareOfId: null,
    reshareEmbed: null,
    attachments: [],
    reactionsByUser: {},
    createdAt: serverTimestamp(),
  });

  try {
    await bumpCamChatPublicStat(myUid, 'postsCount', 1);
  } catch (e) {
    console.warn('camChat dm postsCount', e);
  }

  const lastSnippet = buildPrivateDmSnippet({ text: trimmed, attachments: [] });
  const previewPatch = {
    lastSnippet,
    lastMessageFromUid: myUid,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await Promise.all([
      setDoc(
        doc(db, PRIVATE_DM_ROSTER_ROOT, p, 'peers', myUid),
        {
          peerUid: myUid,
          displayName: profile.displayName,
          handle: profile.handle,
          profilePhotoUrl: profile.profilePhotoUrl,
          programLabel: profile.programLabel,
          ...previewPatch,
          unreadCount: increment(1),
        },
        { merge: true }
      ),
      setDoc(doc(db, PRIVATE_DM_ROSTER_ROOT, myUid, 'peers', p), previewPatch, { merge: true }),
    ]);
  } catch (e) {
    console.warn('privateDm roster mirror', e);
  }

  try {
    const user = auth.currentUser;
    if (user) {
      const idToken = await user.getIdToken();
      await requestPrivateDmPush({
        idToken,
        receiverUid: p,
        senderUid: myUid,
        senderName: profile.displayName,
        threadId,
        messagePreview: lastSnippet,
        messageId: msgRef.id,
      });
    }
  } catch (e) {
    console.warn('privateDm push delivery', e);
  }

  return msgRef.id;
}

/**
 * 1:1 private thread between current user and peerUid (same message shape as campus chat).
 */
export function usePrivateDm(peerUid, authUser, userDetails) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [indexCreateUrl, setIndexCreateUrl] = useState(null);

  const myUid = authUser?.uid || null;
  const threadId = useMemo(() => {
    if (!myUid || !peerUid) return null;
    return buildDmThreadId(myUid, peerUid);
  }, [myUid, peerUid]);

  const profile = useMemo(() => {
    if (!authUser || !userDetails) return null;
    return buildProfilePayload(userDetails, authUser);
  }, [authUser, userDetails]);

  const [peerBlocksMySend, setPeerBlocksMySend] = useState(false);
  const [iBlockPeer, setIBlockPeer] = useState(false);

  useEffect(() => {
    const p = String(peerUid || '').trim();
    if (!myUid || !p || p === myUid) {
      setPeerBlocksMySend(false);
      setIBlockPeer(false);
      return undefined;
    }
    const theyBlockedMeRef = doc(db, 'users', p, 'dmBlocks', myUid);
    const iBlockedThemRef = doc(db, 'users', myUid, 'dmBlocks', p);
    const unsubA = onSnapshot(theyBlockedMeRef, (snap) => setPeerBlocksMySend(snap.exists()));
    const unsubB = onSnapshot(iBlockedThemRef, (snap) => setIBlockPeer(snap.exists()));
    return () => {
      unsubA();
      unsubB();
    };
  }, [myUid, peerUid]);

  useEffect(() => {
    if (!threadId) {
      setMessages([]);
      setLoading(false);
      setError(null);
      setIndexCreateUrl(null);
      return undefined;
    }

    const q = query(
      collection(db, PRIVATE_DM_COLLECTION),
      where('threadId', '==', threadId),
      orderBy('createdAt', 'desc'),
      limit(PAGE_SIZE)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
        rows.reverse();
        setMessages(rows);
        setLoading(false);
        setError(null);
        setIndexCreateUrl(null);
      },
      (e) => {
        console.warn('privateDm snapshot', e);
        const { message, indexUrl } = parsePrivateDmSnapshotError(e);
        setError(message);
        setIndexCreateUrl(indexUrl);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [threadId]);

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
      if (!threadId || !myUid || !profile) throw new Error('Not signed in');
      const trimmed = String(text || '').trim();
      const srcReshare = String(reshareOfId || '').trim();
      const hasReshare = Boolean(srcReshare && reshareEmbed && typeof reshareEmbed === 'object');
      if (!trimmed && (!attachments || attachments.length === 0) && !hasReshare) {
        return;
      }

      const otherUidForBlock = String(peerUid || '').trim();
      if (otherUidForBlock && otherUidForBlock !== myUid) {
        const blockSnap = await getDoc(doc(db, 'users', otherUidForBlock, 'dmBlocks', myUid));
        if (blockSnap.exists()) {
          throw new Error('Your message could not be sent.');
        }
      }

      const msgRef = await addDoc(collection(db, PRIVATE_DM_COLLECTION), {
        threadId,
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
        await bumpCamChatPublicStat(myUid, 'postsCount', 1);
      } catch (e) {
        console.warn('camChat dm postsCount', e);
      }

      const parentId = String(replyToId || '').trim();
      if (parentId) {
        try {
          await bumpReplyStatsIfDmParent(parentId, myUid);
        } catch (e) {
          console.warn('camChat dm reply stats', e);
        }
        try {
          await updateDoc(doc(db, PRIVATE_DM_COLLECTION, parentId), {
            replyCount: increment(1),
          });
        } catch (e) {
          console.warn('privateDm replyCount increment', e);
        }
      }

      if (hasReshare) {
        try {
          await updateDoc(doc(db, PRIVATE_DM_COLLECTION, srcReshare), {
            reshareCount: increment(1),
          });
        } catch (e) {
          console.warn('privateDm reshareCount increment', e);
        }
      }

      const otherUid = String(peerUid || '').trim();
      const lastSnippet = buildPrivateDmSnippet({
        text: trimmed,
        attachments,
        reshareOfId: hasReshare ? srcReshare : null,
        reshareEmbed: hasReshare ? reshareEmbed : null,
      });
      const previewPatch = {
        lastSnippet,
        lastMessageFromUid: myUid,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      // Mirror sender into peer's list + inbox preview on both rosters (WhatsApp-style list subtitle).
      try {
        if (otherUid && otherUid !== myUid) {
          await Promise.all([
            setDoc(
              doc(db, PRIVATE_DM_ROSTER_ROOT, otherUid, 'peers', myUid),
              {
                peerUid: myUid,
                displayName: profile.displayName,
                handle: profile.handle,
                profilePhotoUrl: profile.profilePhotoUrl,
                programLabel: profile.programLabel,
                ...previewPatch,
                unreadCount: increment(1),
              },
              { merge: true }
            ),
            setDoc(doc(db, PRIVATE_DM_ROSTER_ROOT, myUid, 'peers', otherUid), previewPatch, { merge: true }),
          ]);
        }
      } catch (e) {
        console.warn('privateDm roster mirror', e);
      }

      if (otherUid && otherUid !== myUid) {
        try {
          const user = auth.currentUser;
          if (user) {
            const idToken = await user.getIdToken();
            await requestPrivateDmPush({
              idToken,
              receiverUid: otherUid,
              senderUid: myUid,
              senderName: profile.displayName,
              threadId,
              messagePreview: lastSnippet,
              messageId: msgRef.id,
            });
          }
        } catch (e) {
          console.warn('privateDm push delivery', e);
        }
      }
    },
    [threadId, myUid, profile, peerUid]
  );

  const toggleReaction = useCallback(
    async (messageId, emoji) => {
      if (!myUid) return;
      const refDoc = doc(db, PRIVATE_DM_COLLECTION, messageId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(refDoc);
        if (!snap.exists()) return;
        const data = snap.data() || {};
        if (data.threadId !== threadId) return;
        const reactionsByUser = { ...(data.reactionsByUser || {}) };
        const prev = reactionsByUser[myUid];
        if (prev === emoji) {
          delete reactionsByUser[myUid];
        } else {
          reactionsByUser[myUid] = emoji;
        }
        tx.update(refDoc, { reactionsByUser });
      });
    },
    [myUid, threadId]
  );

  const deleteOwnMessage = useCallback(
    async (messageId) => {
      if (!myUid) return;
      const refDoc = doc(db, PRIVATE_DM_COLLECTION, messageId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(refDoc);
        if (!snap.exists()) return;
        const data = snap.data() || {};
        if (data.threadId !== threadId) return;
        if (data.uid !== myUid) return;
        tx.delete(refDoc);
      });
    },
    [myUid, threadId]
  );

  const updateOwnMessage = useCallback(
    async (messageId, text) => {
      if (!myUid) return;
      const trimmed = String(text || '').trim();
      const refDoc = doc(db, PRIVATE_DM_COLLECTION, messageId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(refDoc);
        if (!snap.exists()) return;
        const data = snap.data() || {};
        if (data.threadId !== threadId) return;
        if (data.uid !== myUid) return;
        const attachments = Array.isArray(data.attachments) ? data.attachments : [];
        if (!trimmed && attachments.length === 0) {
          throw new Error('empty_message');
        }
        tx.update(refDoc, {
          text: trimmed,
          editedAt: serverTimestamp(),
        });
      });

      const otherUid = String(peerUid || '').trim();
      if (!otherUid || otherUid === myUid) return;
      try {
        const qLast = query(
          collection(db, PRIVATE_DM_COLLECTION),
          where('threadId', '==', threadId),
          orderBy('createdAt', 'desc'),
          limit(1)
        );
        const lastSnap = await getDocs(qLast);
        if (lastSnap.empty || lastSnap.docs[0].id !== messageId) return;
        const lastData = lastSnap.docs[0].data() || {};
        const lastSnippet = buildPrivateDmSnippet({
          text: trimmed,
          attachments: lastData.attachments,
        });
        const previewPatch = {
          lastSnippet,
          lastMessageFromUid: myUid,
          lastMessageAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await Promise.all([
          setDoc(doc(db, PRIVATE_DM_ROSTER_ROOT, otherUid, 'peers', myUid), previewPatch, { merge: true }),
          setDoc(doc(db, PRIVATE_DM_ROSTER_ROOT, myUid, 'peers', otherUid), previewPatch, { merge: true }),
        ]);
      } catch (e) {
        console.warn('privateDm edit roster', e);
      }
    },
    [myUid, threadId, peerUid]
  );

  /** Deletes all messages you sent in this thread (Firestore allows only your own deletes). */
  const clearMyMessagesInThread = useCallback(async () => {
    if (!threadId || !myUid) return { ok: false, deleted: 0 };
    const q = query(collection(db, PRIVATE_DM_COLLECTION), where('threadId', '==', threadId));
    const snap = await getDocs(q);
    const mine = snap.docs.filter((d) => (d.data()?.uid || '') === myUid);
    let deleted = 0;
    for (let i = 0; i < mine.length; i += 450) {
      const chunk = mine.slice(i, i + 450);
      const batch = writeBatch(db);
      chunk.forEach((docSnap) => batch.delete(docSnap.ref));
      await batch.commit();
      deleted += chunk.length;
    }
    const otherUid = String(peerUid || '').trim();
    if (otherUid && otherUid !== myUid && deleted > 0) {
      try {
        const qLast = query(
          collection(db, PRIVATE_DM_COLLECTION),
          where('threadId', '==', threadId),
          orderBy('createdAt', 'desc'),
          limit(1)
        );
        const lastSnap = await getDocs(qLast);
        let lastSnippet = '';
        let lastMessageFromUid = null;
        if (!lastSnap.empty) {
          const ld = lastSnap.docs[0].data() || {};
          lastSnippet = buildPrivateDmSnippet({ text: ld.text, attachments: ld.attachments });
          const u = String(ld.uid || '').trim();
          lastMessageFromUid = u || null;
        }
        await setDoc(
          doc(db, PRIVATE_DM_ROSTER_ROOT, myUid, 'peers', otherUid),
          {
            lastSnippet,
            lastMessageFromUid,
            lastMessageAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (e) {
        console.warn('clearMyMessages roster', e);
      }
    }
    return { ok: true, deleted };
  }, [threadId, myUid, peerUid]);

  const votePoll = useCallback(
    async (messageId, optionIndex) => {
      if (!myUid) return;
      const idx = Number(optionIndex);
      if (!Number.isFinite(idx) || idx < 0) return;
      const refDoc = doc(db, PRIVATE_DM_COLLECTION, messageId);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(refDoc);
        if (!snap.exists()) return;
        const data = snap.data() || {};
        if (data.threadId !== threadId) return;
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

        const prev = votersByUid[myUid];
        if (prev === idx) {
          votersByUid[myUid] = null;
          counts[idx] = Math.max(0, (counts[idx] || 0) - 1);
        } else {
          if (Number.isFinite(prev) && prev >= 0 && prev < counts.length) {
            counts[prev] = Math.max(0, (counts[prev] || 0) - 1);
          }
          votersByUid[myUid] = idx;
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
    [myUid, threadId]
  );

  const blockPeer = useCallback(async () => {
    const p = String(peerUid || '').trim();
    if (!myUid || !p || p === myUid) return;
    await setDoc(
      doc(db, 'users', myUid, 'dmBlocks', p),
      { updatedAt: serverTimestamp() },
      { merge: true }
    );
  }, [myUid, peerUid]);

  const unblockPeer = useCallback(async () => {
    const p = String(peerUid || '').trim();
    if (!myUid || !p || p === myUid) return;
    await deleteDoc(doc(db, 'users', myUid, 'dmBlocks', p));
  }, [myUid, peerUid]);

  return {
    messages,
    loading,
    error,
    indexCreateUrl,
    sendMessage,
    toggleReaction,
    deleteOwnMessage,
    updateOwnMessage,
    clearMyMessagesInThread,
    votePoll,
    profile,
    threadReady: Boolean(threadId && myUid && profile),
    canChat: Boolean(threadId && myUid && profile && !peerBlocksMySend),
    threadId,
    peerBlocksMySend,
    iBlockPeer,
    blockPeer,
    unblockPeer,
  };
}
