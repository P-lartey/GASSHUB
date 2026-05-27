import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';

/** Subcollection under each chat message doc. */
export const VIEW_ONCE_RECEIPTS = 'viewOnceReceipts';

export function viewOnceReceiptDocRef(db, parentCollection, messageId, viewerUid) {
  return doc(db, parentCollection, messageId, VIEW_ONCE_RECEIPTS, String(viewerUid || '').trim());
}

/**
 * Marks one attachment index as opened for this viewer (`opened.{index}` merge via updateDoc).
 */
export async function markChatAttachmentViewOnceOpened(db, parentCollection, messageId, viewerUid, attIndex) {
  const uid = String(viewerUid || '').trim();
  const mid = String(messageId || '').trim();
  if (!uid || !mid) throw new Error('missing_ids');
  const ref = viewOnceReceiptDocRef(db, parentCollection, mid, uid);
  const k = String(attIndex);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, { opened: { [k]: true }, updatedAt: serverTimestamp() });
    return;
  }
  await updateDoc(ref, {
    [`opened.${k}`]: true,
    updatedAt: serverTimestamp(),
  });
}

export function isAttachmentViewOnceEligible(att) {
  if (!att || att.viewOnce !== true) return false;
  const mime = String(att.mimeType || '');
  if (att.type === 'image' || mime.startsWith('image/')) return true;
  if (att.type === 'video' || mime.startsWith('video/')) return true;
  const name = String(att.name || '');
  const isVoice =
    att.kind === 'voiceNote' || /^voice-/i.test(name) || name.toLowerCase() === 'vc.m4a';
  if (mime.startsWith('audio/') && isVoice) return true;
  return false;
}

/** For compact WhatsApp-style strip UI. */
export function getViewOnceStripKind(att) {
  const mime = String(att?.mimeType || '');
  if (att?.type === 'image' || mime.startsWith('image/')) return 'image';
  if (att?.type === 'video' || mime.startsWith('video/')) return 'video';
  return 'voice';
}
