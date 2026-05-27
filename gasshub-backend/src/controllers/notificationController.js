import admin from 'firebase-admin';
import {
  sendMessageNotification,
  sendGroupNotification,
  sendAdminFeedBroadcast,
  isValidAdminFeedRegion,
} from '../services/pushNotificationService.js';

async function verifyIdToken(req) {
  const h = String(req.headers.authorization || '');
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return { error: 'missing_bearer' };
  try {
    const decoded = await admin.auth().verifyIdToken(m[1]);
    return { decoded };
  } catch (e) {
    return { error: 'invalid_token', detail: String(e?.message || e) };
  }
}

function isAdminUser(decoded) {
  const email = String(decoded?.email || '').trim().toLowerCase();
  const allowed = String(process.env.ADMIN_FIREBASE_EMAIL || '').trim().toLowerCase();
  if (!email || !allowed) return false;
  return email === allowed;
}

export async function postPrivateDmNotification(req, res) {
  const auth = await verifyIdToken(req);
  if (auth.error) {
    return res.status(401).json({ ok: false, error: auth.error, detail: auth.detail });
  }

  const senderUid = auth.decoded.uid;
  const {
    receiverUid,
    senderUid: bodySender,
    senderName,
    threadId,
    messagePreview,
    messageId,
  } = req.body || {};

  if (String(bodySender || '') !== String(senderUid)) {
    return res.status(403).json({ ok: false, error: 'sender_mismatch' });
  }

  const rid = String(receiverUid || '').trim();
  if (!rid) {
    return res.status(400).json({ ok: false, error: 'receiver_required' });
  }

  try {
    const out = await sendMessageNotification({
      receiverUid: rid,
      senderUid,
      senderName,
      threadId,
      messagePreview,
      messageId,
    });
    return res.json({ ok: true, result: out });
  } catch (e) {
    console.error('[notifications] private-dm', e);
    return res.status(500).json({ ok: false, error: 'send_failed', detail: String(e?.message || e) });
  }
}

/**
 * Authenticated fan-out for small recipient lists (admin / future campus highlights).
 * Body: { tokens: string[], title, body, data?, channelKey? }
 */
export async function postGroupNotification(req, res) {
  const auth = await verifyIdToken(req);
  if (auth.error) {
    return res.status(401).json({ ok: false, error: auth.error, detail: auth.detail });
  }

  const { tokens, title, body, data, channelKey } = req.body || {};
  if (!Array.isArray(tokens) || tokens.length > 500) {
    return res.status(400).json({ ok: false, error: 'tokens_invalid' });
  }

  try {
    const out = await sendGroupNotification({ tokens, title, body, data, channelKey });
    return res.json({ ok: true, result: out });
  } catch (e) {
    console.error('[notifications] group', e);
    return res.status(500).json({ ok: false, error: 'send_failed', detail: String(e?.message || e) });
  }
}

/**
 * Admin site: after Firestore content updates, fan-out push to all opted-in devices.
 * Body: { region: string, title?: string, body?: string }
 */
export async function postAdminFeedNotification(req, res) {
  const auth = await verifyIdToken(req);
  if (auth.error) {
    return res.status(401).json({ ok: false, error: auth.error, detail: auth.detail });
  }

  const adminOk = isAdminUser(auth.decoded);
  if (!adminOk) {
    return res.status(403).json({ ok: false, error: 'forbidden_admin' });
  }

  const { region, title, body } = req.body || {};
  const r = String(region || '').trim();
  if (!isValidAdminFeedRegion(r)) {
    return res.status(400).json({ ok: false, error: 'invalid_region' });
  }

  try {
    const result = await sendAdminFeedBroadcast({ region: r, title, body });
    return res.json({ ok: true, result });
  } catch (e) {
    console.error('[notifications] admin-feed', e);
    return res.status(500).json({ ok: false, error: 'send_failed', detail: String(e?.message || e) });
  }
}
