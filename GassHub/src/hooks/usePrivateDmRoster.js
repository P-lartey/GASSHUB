import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';

export const PRIVATE_DM_ROSTER_ROOT = 'privateDMRoster';

/**
 * Current user's private chat list (people invited from campus or added from campus directory).
 *
 * @param {string|null} ownerUid
 * @param {null|{ displayName?: string, handle?: string, profilePhotoUrl?: string, programLabel?: string }} selfProfile
 *        When set, addPeer also writes privateDMRoster/{peerUid}/peers/{ownerUid} so the peer sees you without adding you back.
 *        Requires Firestore rules that allow create/update when request.auth.uid == peerId (document id under peers/).
 */
export function usePrivateDmRoster(ownerUid, selfProfile = null) {
  const [peers, setPeers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const canUse = Boolean(ownerUid);

  useEffect(() => {
    if (!ownerUid) {
      setPeers([]);
      setLoading(false);
      return undefined;
    }

    const q = query(collection(db, PRIVATE_DM_ROSTER_ROOT, ownerUid, 'peers'));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = [];
        snap.forEach((d) => rows.push({ id: d.id, ...d.data() }));
        const ts = (v) => {
          if (!v) return 0;
          if (typeof v.toMillis === 'function') return v.toMillis();
          if (typeof v === 'number' && Number.isFinite(v)) return v;
          if (typeof v === 'object' && typeof v.seconds === 'number') {
            return v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
          }
          return 0;
        };
        rows.sort((a, b) => {
          const la = ts(a.lastMessageAt);
          const lb = ts(b.lastMessageAt);
          if (lb !== la) return lb - la;
          const ua = ts(a.updatedAt);
          const ub = ts(b.updatedAt);
          return ub - ua;
        });
        setPeers(rows);
        setLoading(false);
        setError(null);
      },
      (e) => {
        console.warn('private roster', e);
        setError(e?.message || 'Private list unavailable');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [ownerUid]);

  const addPeer = useCallback(
    async (peer) => {
      if (!ownerUid) throw new Error('Not signed in');
      const peerUid = String(peer?.peerUid || peer?.uid || '').trim();
      if (!peerUid || peerUid === ownerUid) throw new Error('Invalid contact');

      const displayName = String(peer.displayName || 'Member').trim() || 'Member';
      const handle = String(peer.handle || '').trim();
      const profilePhotoUrl = String(peer.profilePhotoUrl || '').trim();
      const programLabel = String(peer.programLabel || '').trim();

      await setDoc(
        doc(db, PRIVATE_DM_ROSTER_ROOT, ownerUid, 'peers', peerUid),
        {
          peerUid,
          displayName,
          handle,
          profilePhotoUrl,
          programLabel,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      // Mirror inviter onto invitee's roster (same path shape as usePrivateDm sendMessage).
      try {
        if (selfProfile && peerUid !== ownerUid) {
          const sd = String(selfProfile.displayName || 'Member').trim() || 'Member';
          const sh = String(selfProfile.handle || '').trim();
          const sp = String(selfProfile.profilePhotoUrl || '').trim();
          const sl = String(selfProfile.programLabel || '').trim();
          await setDoc(
            doc(db, PRIVATE_DM_ROSTER_ROOT, peerUid, 'peers', ownerUid),
            {
              peerUid: ownerUid,
              displayName: sd,
              handle: sh,
              profilePhotoUrl: sp,
              programLabel: sl,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
      } catch (e) {
        console.warn('private roster mirror peer', e);
      }
    },
    [ownerUid, selfProfile]
  );

  const removePeer = useCallback(
    async (peerUid) => {
      if (!ownerUid || !peerUid) return;
      await deleteDoc(doc(db, PRIVATE_DM_ROSTER_ROOT, ownerUid, 'peers', String(peerUid)));
    },
    [ownerUid]
  );

  return useMemo(
    () => ({
      peers,
      loading,
      error,
      addPeer,
      removePeer,
      canUse,
    }),
    [peers, loading, error, addPeer, removePeer, canUse]
  );
}
