import { doc, getDoc, serverTimestamp, setDoc, increment } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { db } from './FirebaseConfig';
import { CAM_CHAT_PUBLIC_PROFILES } from '../constants/camChatCollections';

const GLOBAL_CHAT_MESSAGES = 'globalChatMessages';
/** Subcollection under `users/{uid}` — readable by all signed-in users for the CamChat directory. */
export const CAM_CHAT_USER_MIRROR_COLLECTION = 'mirrorRow';
export const CAM_CHAT_USER_MIRROR_DOC_ID = 'self';

async function syncMirrorFromPublicDoc(uid) {
  const u = String(uid || '').trim();
  if (!u) return;
  try {
    const snap = await getDoc(doc(db, CAM_CHAT_PUBLIC_PROFILES, u));
    if (!snap.exists()) return;
    const d = snap.data() || {};
    await setDoc(
      doc(db, 'users', u, CAM_CHAT_USER_MIRROR_COLLECTION, CAM_CHAT_USER_MIRROR_DOC_ID),
      {
        uid: u,
        displayName: String(d.displayName || '').trim() || 'Member',
        handle: String(d.handle || '').trim(),
        programLabel: String(d.programLabel || '').trim(),
        profilePhotoUrl: String(d.profilePhotoUrl || '').trim(),
        camChatBannerUrl: String(d.camChatBannerUrl || '').trim(),
        stats: d.stats && typeof d.stats === 'object' ? d.stats : {},
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (e) {
    console.warn('syncMirrorFromPublicDoc', e);
  }
}

/**
 * Upsert the signed-in user's public directory row (for Users list + stats).
 * Safe to call on login and after profile / cam fields change.
 */
export async function syncCamChatPublicProfile(uid, payload) {
  const u = String(uid || '').trim();
  if (!u) return;
  const displayName =
    String(payload?.camChatDisplayName || '').trim() ||
    String(payload?.displayName || payload?.name || '').trim() ||
    'Member';
  await setDoc(
    doc(db, CAM_CHAT_PUBLIC_PROFILES, u),
    {
      uid: u,
      displayName,
      handle: String(payload?.handle || '').trim(),
      programLabel: String(payload?.programLabel || payload?.programName || '').trim(),
      profilePhotoUrl: String(payload?.profilePhotoUrl || '').trim(),
      camChatBannerUrl: String(payload?.camChatBannerUrl || '').trim(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  try {
    const pubSnap = await getDoc(doc(db, CAM_CHAT_PUBLIC_PROFILES, u));
    const st = pubSnap.exists() ? pubSnap.data()?.stats || {} : {};
    await setDoc(
      doc(db, 'users', u, CAM_CHAT_USER_MIRROR_COLLECTION, CAM_CHAT_USER_MIRROR_DOC_ID),
      {
        uid: u,
        displayName,
        handle: String(payload?.handle || '').trim(),
        programLabel: String(payload?.programLabel || payload?.programName || '').trim(),
        profilePhotoUrl: String(payload?.profilePhotoUrl || '').trim(),
        camChatBannerUrl: String(payload?.camChatBannerUrl || '').trim(),
        stats: st,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (e) {
    console.warn('syncCamChat directory mirror', e);
  }
}

/** Increment a numeric field under `stats` on a user's public profile. */
export async function bumpCamChatPublicStat(uid, statKey, delta = 1) {
  const u = String(uid || '').trim();
  if (!u || !statKey || !Number.isFinite(delta) || delta === 0) return;
  const me = getAuth().currentUser?.uid;
  let existing;
  try {
    existing = await getDoc(doc(db, CAM_CHAT_PUBLIC_PROFILES, u));
  } catch {
    return;
  }
  if (!existing.exists() && me !== u) {
    return;
  }

  if (!existing.exists()) {
    await setDoc(
      doc(db, CAM_CHAT_PUBLIC_PROFILES, u),
      {
        uid: u,
        stats: { [statKey]: increment(delta) },
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    if (me === u) {
      void syncMirrorFromPublicDoc(u);
    }
    return;
  }

  await setDoc(
    doc(db, CAM_CHAT_PUBLIC_PROFILES, u),
    {
      stats: { [statKey]: increment(delta) },
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  if (me === u) {
    void syncMirrorFromPublicDoc(u);
  }
}

/** When replying in campus chat, bump repliesReceived (parent author) and repliesSent (replier). */
export async function bumpReplyStatsIfGlobalParent(parentMessageId, senderUid) {
  const pid = String(parentMessageId || '').trim();
  const sid = String(senderUid || '').trim();
  if (!pid || !sid) return;
  try {
    const snap = await getDoc(doc(db, GLOBAL_CHAT_MESSAGES, pid));
    if (!snap.exists()) return;
    const authorUid = String(snap.data()?.uid || '').trim();
    if (authorUid && authorUid !== sid) await bumpCamChatPublicStat(authorUid, 'repliesReceived', 1);
    await bumpCamChatPublicStat(sid, 'repliesSent', 1);
  } catch (e) {
    console.warn('bumpReplyStatsIfGlobalParent', e);
  }
}

const PRIVATE_DM_MESSAGES = 'privateDMMessages';

export async function bumpReplyStatsIfDmParent(parentMessageId, senderUid) {
  const pid = String(parentMessageId || '').trim();
  const sid = String(senderUid || '').trim();
  if (!pid || !sid) return;
  try {
    const snap = await getDoc(doc(db, PRIVATE_DM_MESSAGES, pid));
    if (!snap.exists()) return;
    const authorUid = String(snap.data()?.uid || '').trim();
    if (authorUid && authorUid !== sid) await bumpCamChatPublicStat(authorUid, 'repliesReceived', 1);
    await bumpCamChatPublicStat(sid, 'repliesSent', 1);
  } catch (e) {
    console.warn('bumpReplyStatsIfDmParent', e);
  }
}
