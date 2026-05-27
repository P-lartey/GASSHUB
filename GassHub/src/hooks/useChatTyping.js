import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteField,
} from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';

export const CAMPUS_TYPING_COLLECTION = 'campusChatTyping';
export const DM_TYPING_COLLECTION = 'privateDmTyping';

/**
 * Lightweight typing presence for campus (per-uid doc) or DM (single doc per thread, typers map).
 * Requires matching Firestore rules for these paths.
 */
export function useChatTyping({ enabled, isDm, myUid, displayName, threadId }) {
  const [othersTyping, setOthersTyping] = useState([]);
  const debounceRef = useRef(null);
  const idleClearRef = useRef(null);
  const clearTypingRef = useRef(async () => {});

  useEffect(() => {
    if (!enabled || !myUid) {
      setOthersTyping([]);
      return undefined;
    }

    if (isDm && threadId) {
      const dref = doc(db, DM_TYPING_COLLECTION, threadId);
      const unsub = onSnapshot(dref, (snap) => {
        const data = snap.data() || {};
        const typers = data.typers || {};
        const now = Date.now();
        const out = [];
        Object.entries(typers).forEach(([uid, meta]) => {
          if (uid === myUid) return;
          const at = meta?.at?.toMillis ? meta.at.toMillis() : 0;
          if (now - at < 4500) {
            out.push({ uid, displayName: String(meta?.displayName || 'Someone') });
          }
        });
        setOthersTyping(out);
      });
      return () => unsub();
    }

    if (isDm) {
      setOthersTyping([]);
      return undefined;
    }

    const unsub = onSnapshot(collection(db, CAMPUS_TYPING_COLLECTION), (snap) => {
      const now = Date.now();
      const out = [];
      snap.forEach((d) => {
        if (d.id === myUid) return;
        const data = d.data() || {};
        const at = data.updatedAt?.toMillis ? data.updatedAt.toMillis() : 0;
        if (now - at < 4500) {
          out.push({ uid: d.id, displayName: String(data.displayName || 'Someone') });
        }
      });
      setOthersTyping(out);
    });
    return () => unsub();
  }, [enabled, isDm, myUid, threadId]);

  const clearTyping = useCallback(async () => {
    if (!enabled || !myUid) return;
    try {
      if (isDm && threadId) {
        const ref = doc(db, DM_TYPING_COLLECTION, threadId);
        const s = await getDoc(ref);
        if (s.exists()) {
          await updateDoc(ref, { [`typers.${myUid}`]: deleteField() });
        }
      } else if (!isDm) {
        await deleteDoc(doc(db, CAMPUS_TYPING_COLLECTION, myUid)).catch(() => {});
      }
    } catch (e) {
      console.warn('typing clear', e);
    }
  }, [enabled, isDm, myUid, threadId]);

  clearTypingRef.current = clearTyping;

  const pulseTyping = useCallback(() => {
    if (!enabled || !myUid || !displayName) return;
    const name = String(displayName).slice(0, 80);
    const fire = async () => {
      try {
        if (isDm && threadId) {
          await setDoc(
            doc(db, DM_TYPING_COLLECTION, threadId),
            {
              typers: {
                [myUid]: {
                  displayName: name,
                  at: serverTimestamp(),
                },
              },
            },
            { merge: true }
          );
        } else if (!isDm) {
          await setDoc(
            doc(db, CAMPUS_TYPING_COLLECTION, myUid),
            { displayName: name, updatedAt: serverTimestamp() },
            { merge: true }
          );
        }
      } catch (e) {
        console.warn('typing pulse', e);
      }
    };

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(fire, 260);

    if (idleClearRef.current) clearTimeout(idleClearRef.current);
    idleClearRef.current = setTimeout(() => {
      clearTypingRef.current?.();
    }, 2400);
  }, [enabled, isDm, myUid, threadId, displayName]);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (idleClearRef.current) clearTimeout(idleClearRef.current);
      clearTypingRef.current?.();
    },
    []
  );

  return { othersTyping, pulseTyping, clearTyping };
}
