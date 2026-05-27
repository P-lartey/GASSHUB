import { addDoc, collection, doc, increment, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from './FirebaseConfig';
import { buildDmThreadId, buildProfilePayload, buildPrivateDmSnippet, PRIVATE_DM_COLLECTION } from '../hooks/usePrivateDm';
import { PRIVATE_DM_ROSTER_ROOT } from '../hooks/usePrivateDmRoster';
import { requestPrivateDmPush } from '../api/pushNotificationsApi';
import { bumpCamChatPublicStat } from './camChatPublicProfile';
import { CAM_CHAT_SCHEDULED_POSTS } from '../constants/camChatCollections';

/**
 * Sends one scheduled job (already validated due). Updates job doc to `sent` or `failed`.
 */
export async function deliverCamChatScheduledJob(job, authUser, userDetails) {
  const myUid = authUser?.uid;
  if (!myUid || !userDetails || job.uid !== myUid) throw new Error('Unauthorized schedule delivery');

  const profile = buildProfilePayload(userDetails, authUser);
  const trimmed = String(job.text || '').trim();
  const attachments = Array.isArray(job.attachments) ? job.attachments : [];
  const hasReshare = Boolean(String(job.reshareOfId || '').trim() && job.reshareEmbed);
  if (!trimmed && attachments.length === 0 && !hasReshare) {
    await updateDoc(doc(db, CAM_CHAT_SCHEDULED_POSTS, job.id), { status: 'failed', error: 'empty', processedAt: serverTimestamp() });
    return;
  }

  const sendToGroup = Boolean(job.sendToGroup);
  const dmPeerUids = Array.isArray(job.dmPeerUids) ? job.dmPeerUids.map((x) => String(x || '').trim()).filter(Boolean) : [];

  try {
    if (sendToGroup) {
      await addDoc(collection(db, 'globalChatMessages'), {
        ...profile,
        text: trimmed,
        replyToId: null,
        replySnippet: null,
        replyAuthorName: null,
        reshareOfId: hasReshare ? String(job.reshareOfId).trim() : null,
        reshareEmbed: hasReshare ? job.reshareEmbed : null,
        attachments,
        reactionsByUser: {},
        createdAt: serverTimestamp(),
        scheduledFromId: job.id,
      });
      await bumpCamChatPublicStat(myUid, 'postsCount', 1);
    }

    for (const peerUid of dmPeerUids) {
      if (!peerUid || peerUid === myUid) continue;
      const threadId = buildDmThreadId(myUid, peerUid);
      if (!threadId) continue;

      const msgRef = await addDoc(collection(db, PRIVATE_DM_COLLECTION), {
        threadId,
        ...profile,
        text: trimmed,
        replyToId: null,
        replySnippet: null,
        replyAuthorName: null,
        reshareOfId: hasReshare ? String(job.reshareOfId).trim() : null,
        reshareEmbed: hasReshare ? job.reshareEmbed : null,
        attachments,
        reactionsByUser: {},
        createdAt: serverTimestamp(),
        scheduledFromId: job.id,
      });

      const lastSnippet = buildPrivateDmSnippet({
        text: trimmed,
        attachments,
        reshareOfId: hasReshare ? String(job.reshareOfId).trim() : null,
        reshareEmbed: hasReshare ? job.reshareEmbed : null,
      });
      const previewPatch = {
        lastSnippet,
        lastMessageFromUid: myUid,
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await Promise.all([
          setDoc(
            doc(db, PRIVATE_DM_ROSTER_ROOT, peerUid, 'peers', myUid),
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
          setDoc(doc(db, PRIVATE_DM_ROSTER_ROOT, myUid, 'peers', peerUid), previewPatch, { merge: true }),
        ]);
      } catch (e) {
        console.warn('scheduled dm roster', e);
      }

      try {
        const user = auth.currentUser;
        if (user) {
          const idToken = await user.getIdToken();
          await requestPrivateDmPush({
            idToken,
            receiverUid: peerUid,
            senderUid: myUid,
            senderName: profile.displayName,
            threadId,
            messagePreview: lastSnippet,
            messageId: msgRef.id,
          });
        }
      } catch (e) {
        console.warn('scheduled dm push', e);
      }
    }

    await updateDoc(doc(db, CAM_CHAT_SCHEDULED_POSTS, job.id), { status: 'sent', processedAt: serverTimestamp() });
  } catch (e) {
    console.warn('deliverCamChatScheduledJob', e);
    await updateDoc(doc(db, CAM_CHAT_SCHEDULED_POSTS, job.id), {
      status: 'failed',
      error: String(e?.message || e || 'error'),
      processedAt: serverTimestamp(),
    });
  }
}
