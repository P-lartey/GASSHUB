/**
 * Expo Push delivery with token validation, batching, and light retry.
 * Swap this module later for direct FCM / OneSignal while keeping the same exports.
 */
import admin from 'firebase-admin';
import { Expo } from 'expo-server-sdk';

const expo = new Expo();

const ANDROID_CHANNELS = {
  messages: 'messages',
  groups: 'groups',
  announcements: 'announcements',
  calls: 'calls',
};

/** Simple in-process throttle: avoid duplicate bursts for the same DM within a short window. */
const recentDmSends = new Map();
const DM_THROTTLE_MS = Number(process.env.DM_PUSH_THROTTLE_MS || 1200);

function dmThrottleKey(senderUid, receiverUid, messageId) {
  return `${senderUid}|${receiverUid}|${messageId || 'na'}`;
}

function shouldThrottleDm(senderUid, receiverUid, messageId) {
  const key = dmThrottleKey(senderUid, receiverUid, messageId);
  const now = Date.now();
  const prev = recentDmSends.get(key) || 0;
  if (now - prev < DM_THROTTLE_MS) return true;
  recentDmSends.set(key, now);
  if (recentDmSends.size > 5000) {
    const cutoff = now - DM_THROTTLE_MS * 4;
    for (const [k, t] of recentDmSends) {
      if (t < cutoff) recentDmSends.delete(k);
    }
  }
  return false;
}

function getDb() {
  return admin.firestore();
}

export function isValidExpoPushToken(token) {
  return typeof token === 'string' && Expo.isExpoPushToken(token.trim());
}

/**
 * @param {Array<{ to: string, title?: string, body?: string, data?: object, sound?: string, priority?: string, channelId?: string }>} messages
 * @returns {Promise<{ sent: number, errors: string[] }>}
 */
export async function sendPushNotification(messages, { retries = 1 } = {}) {
  const clean = (Array.isArray(messages) ? messages : []).filter((m) => m && isValidExpoPushToken(m.to));
  if (!clean.length) {
    return { sent: 0, errors: ['no_valid_tokens'] };
  }

  const chunks = expo.chunkPushNotifications(clean);
  const errors = [];
  let sent = 0;

  for (const chunk of chunks) {
    let attempt = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      try {
        const receipts = await expo.sendPushNotificationsAsync(chunk);
        receipts.forEach((r, i) => {
          if (r.status === 'ok') {
            sent += 1;
            return;
          }
          const msg = chunk[i];
          errors.push(`${msg?.to?.slice?.(0, 24) || '?'}:${r.message || r.details?.error || 'error'}`);
        });
        break;
      } catch (e) {
        attempt += 1;
        if (attempt > retries) {
          errors.push(String(e?.message || e));
          break;
        }
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }

  return { sent, errors };
}

async function loadUserPushTokens(uid) {
  const snap = await getDb().collection('users').doc(uid).collection('pushDevices').get();
  const tokens = [];
  snap.forEach((d) => {
    const t = String(d.data()?.pushToken || '').trim();
    if (isValidExpoPushToken(t)) tokens.push(t);
  });
  return [...new Set(tokens)];
}

async function isDmMuted(receiverUid, senderUid) {
  try {
    const ref = getDb().doc(`privateDMRoster/${receiverUid}/peers/${senderUid}`);
    const snap = await ref.get();
    if (!snap.exists) return false;
    return Boolean(snap.data()?.pushMuted);
  } catch {
    return false;
  }
}

async function areDmPushesEnabled(receiverUid) {
  try {
    const snap = await getDb().doc(`users/${receiverUid}/notificationSettings/prefs`).get();
    if (!snap.exists) return true;
    const v = snap.data()?.dmMessagesEnabled;
    return v !== false;
  } catch {
    return true;
  }
}

/**
 * Deliver a private DM style notification to every registered Expo device for `receiverUid`.
 */
export async function sendMessageNotification({
  receiverUid,
  senderUid,
  senderName,
  threadId,
  messagePreview,
  messageId,
}) {
  if (!receiverUid || !senderUid || receiverUid === senderUid) {
    return { ok: false, reason: 'invalid_uids' };
  }

  if (shouldThrottleDm(senderUid, receiverUid, messageId)) {
    return { ok: true, throttled: true };
  }

  const [muted, prefsOk, tokens] = await Promise.all([
    isDmMuted(receiverUid, senderUid),
    areDmPushesEnabled(receiverUid),
    loadUserPushTokens(receiverUid),
  ]);

  if (muted) return { ok: true, skipped: 'muted_thread' };
  if (!prefsOk) return { ok: true, skipped: 'user_prefs' };
  if (!tokens.length) return { ok: true, skipped: 'no_tokens' };

  const title = String(senderName || 'New message').slice(0, 80);
  const body = String(messagePreview || 'Open to read').slice(0, 160);
  const channelId = ANDROID_CHANNELS.messages;

  const data = {
    type: 'private_dm',
    screen: 'privateDm',
    chatId: String(threadId || ''),
    threadId: String(threadId || ''),
    senderId: String(senderUid),
    receiverId: String(receiverUid),
    messageId: String(messageId || ''),
    channelId,
    route: '/(tabs)/chat',
  };

  const messages = tokens.map((to) => ({
    to,
    title,
    body,
    sound: 'default',
    priority: 'high',
    data,
    channelId,
  }));

  const result = await sendPushNotification(messages, { retries: 2 });
  return { ok: true, ...result };
}

/**
 * Group / campus style — fan-out to explicit token list (caller supplies tokens to avoid loading entire user base).
 */
export async function sendGroupNotification({ tokens, title, body, data = {}, channelKey = 'groups' }) {
  const channelId = ANDROID_CHANNELS[channelKey] || ANDROID_CHANNELS.groups;
  const list = (Array.isArray(tokens) ? tokens : []).filter((t) => isValidExpoPushToken(t));
  if (!list.length) return { ok: true, skipped: 'no_tokens' };

  const messages = list.map((to) => ({
    to,
    title: String(title || 'Campus chat').slice(0, 80),
    body: String(body || '').slice(0, 160),
    sound: 'default',
    priority: 'high',
    data: {
      type: 'campus_chat',
      screen: 'campusChat',
      channelId,
      ...data,
    },
    channelId,
  }));

  return { ok: true, ...(await sendPushNotification(messages, { retries: 2 })) };
}

/** Admin-triggered campus / careers broadcasts (Expo → FCM/APNs). */
const REGION_META = {
  internship_board: {
    targetTab: 'careers',
    defaultTitle: 'Internships',
    defaultBody: 'An internship listing was added or updated.',
    pref: 'internships',
  },
  job_opportunities: {
    targetTab: 'careers',
    defaultTitle: 'Jobs',
    defaultBody: 'A job posting was added or updated.',
    pref: 'jobs',
  },
  announcements: {
    targetTab: 'announcements',
    defaultTitle: 'Announcement',
    defaultBody: 'A new announcement was posted.',
    pref: 'announcements',
  },
  course_materials: {
    targetTab: 'learning',
    defaultTitle: 'Learning materials',
    defaultBody: 'Course materials were updated.',
    pref: 'courseMaterials',
  },
  skill_development: {
    targetTab: 'careers',
    defaultTitle: 'Skill development',
    defaultBody: 'Career skills content was updated.',
    pref: 'announcements',
  },
  resume_building: {
    targetTab: 'careers',
    defaultTitle: 'Resume building',
    defaultBody: 'Resume resources were updated.',
    pref: 'announcements',
  },
  dashboard: {
    targetTab: 'dashboard',
    defaultTitle: 'Dashboard',
    defaultBody: 'The home dashboard was updated.',
    pref: 'announcements',
  },
  slideshow: {
    targetTab: 'dashboard',
    defaultTitle: 'Campus highlights',
    defaultBody: 'Slideshow or highlights were updated.',
    pref: 'announcements',
  },
  about_campus: {
    targetTab: 'dashboard',
    defaultTitle: 'About GassHub',
    defaultBody: 'About or team information was updated.',
    pref: 'announcements',
  },
  image_branding: {
    targetTab: 'dashboard',
    defaultTitle: 'GassHub',
    defaultBody: 'Visual assets were updated.',
    pref: 'announcements',
  },
  departments: {
    targetTab: 'learning',
    defaultTitle: 'Programs',
    defaultBody: 'Departments or programs were updated.',
    pref: 'courseMaterials',
  },
  learning_paths: {
    targetTab: 'learning',
    defaultTitle: 'Courses',
    defaultBody: 'Levels or courses were updated.',
    pref: 'courseMaterials',
  },
  cam_chat_settings: {
    targetTab: 'chat',
    defaultTitle: 'Campus chat',
    defaultBody: 'Campus chat settings were updated.',
    pref: 'group',
  },
};

function uidFromPushDeviceRef(ref) {
  const parts = String(ref?.path || '').split('/');
  if (parts.length >= 4 && parts[0] === 'users' && parts[2] === 'pushDevices') return parts[1];
  return null;
}

function userAcceptsAdminFeed(prefs, prefKey) {
  const p = prefs && typeof prefs === 'object' ? prefs : {};
  if (p.notificationsEnabled === false) return false;
  if (prefKey === 'internships') return p.internshipsEnabled !== false;
  if (prefKey === 'jobs') return p.jobsEnabled !== false;
  if (prefKey === 'announcements') return p.announcementsEnabled !== false;
  if (prefKey === 'courseMaterials') return p.courseMaterialsEnabled !== false;
  if (prefKey === 'group') return p.groupMessagesEnabled !== false;
  return true;
}

async function fetchPrefsForUids(uids) {
  const map = new Map();
  const unique = [...new Set(uids.filter(Boolean))];
  const chunkSize = 10;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const refs = chunk.map((uid) => getDb().doc(`users/${uid}/notificationSettings/prefs`));
    const snaps = await getDb().getAll(...refs);
    snaps.forEach((s, idx) => {
      map.set(chunk[idx], s.exists ? s.data() || {} : {});
    });
  }
  return map;
}

/**
 * Collect Expo push tokens for users who opted in for this feed type.
 * @returns {Promise<string[]>}
 */
export async function collectExpoTokensForAdminFeed(region) {
  const meta = REGION_META[region];
  if (!meta) return [];

  const snap = await getDb().collectionGroup('pushDevices').get();
  const uidToTokens = new Map();
  snap.forEach((d) => {
    const uid = uidFromPushDeviceRef(d.ref);
    const token = String(d.data()?.pushToken || '').trim();
    if (!uid || !isValidExpoPushToken(token)) return;
    if (!uidToTokens.has(uid)) uidToTokens.set(uid, new Set());
    uidToTokens.get(uid).add(token);
  });

  const uids = [...uidToTokens.keys()];
  if (!uids.length) return [];

  const prefsMap = await fetchPrefsForUids(uids);
  const out = [];
  for (const uid of uids) {
    const prefs = prefsMap.get(uid) || {};
    if (!userAcceptsAdminFeed(prefs, meta.pref)) continue;
    for (const t of uidToTokens.get(uid) || []) out.push(t);
  }
  return [...new Set(out)];
}

export function isValidAdminFeedRegion(region) {
  return Boolean(region && REGION_META[String(region)]);
}

/**
 * Fan-out an admin content update to all opted-in devices.
 */
export async function sendAdminFeedBroadcast({ region, title, body }) {
  const r = String(region || '').trim();
  const meta = REGION_META[r];
  if (!meta) {
    return { ok: false, reason: 'invalid_region' };
  }

  const tokens = await collectExpoTokensForAdminFeed(r);
  if (!tokens.length) {
    return { ok: true, skipped: 'no_tokens', recipients: 0, sent: 0, errors: [] };
  }

  const t = String(title || meta.defaultTitle || 'GassHub').slice(0, 80);
  const b = String(body || meta.defaultBody || 'Open the app for details.').slice(0, 160);
  const channelId = ANDROID_CHANNELS.announcements;
  const targetTab = meta.targetTab;

  const data = {
    type: 'admin_feed',
    screen: 'adminFeed',
    targetTab: String(targetTab || 'dashboard'),
    region: r,
    channelId,
  };

  const messages = tokens.map((to) => ({
    to,
    title: t,
    body: b,
    sound: 'default',
    priority: 'high',
    channelId,
    data: { ...data },
  }));

  const { sent, errors } = await sendPushNotification(messages, { retries: 2 });
  return { ok: true, recipients: tokens.length, sent, errors };
}
