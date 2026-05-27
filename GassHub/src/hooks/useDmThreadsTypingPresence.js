import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';
import { buildDmThreadId } from './usePrivateDm';
import { DM_TYPING_COLLECTION } from './useChatTyping';

const TYPING_TTL_MS = 4500;

/**
 * For each peer UID (comma-sorted key string from parent), listens to privateDmTyping/{threadId}
 * and reports whether that peer is actively typing.
 * @param {string|null} myUid
 * @param {string} peerUidsKey sorted comma-separated peer UIDs (stable string avoids listener churn)
 */
export function useDmThreadsTypingPresence(myUid, peerUidsKey) {
  const [typingByPeerUid, setTypingByPeerUid] = useState({});
  const sortedKey = String(peerUidsKey || '').trim();

  useEffect(() => {
    if (!myUid || !sortedKey) {
      setTypingByPeerUid({});
      return undefined;
    }

    const uids = sortedKey.split(',').map((s) => s.trim()).filter(Boolean);
    if (!uids.length) {
      setTypingByPeerUid({});
      return undefined;
    }

    setTypingByPeerUid({});

    const unsubs = uids.map((peerUid) => {
      const threadId = buildDmThreadId(myUid, peerUid);
      if (!threadId) return () => {};
      const ref = doc(db, DM_TYPING_COLLECTION, threadId);
      return onSnapshot(
        ref,
        (snap) => {
          const data = snap.data() || {};
          const typers = data.typers || {};
          const meta = typers[peerUid];
          const at = meta?.at?.toMillis ? meta.at.toMillis() : 0;
          const active = Boolean(meta) && Date.now() - at < TYPING_TTL_MS;
          setTypingByPeerUid((prev) => {
            if (!!prev[peerUid] === active) return prev;
            return { ...prev, [peerUid]: active };
          });
        },
        (e) => console.warn('dm typing listener', peerUid, e?.message || e)
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [myUid, sortedKey]);

  return typingByPeerUid;
}
