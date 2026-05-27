import Constants from 'expo-constants';

function getPushApiBaseUrl() {
  const fromExtra = Constants.expoConfig?.extra?.pushApiUrl ?? Constants.expoConfig?.extra?.PUSH_API_URL;
  const fromEnv = process.env.EXPO_PUBLIC_PUSH_API_URL;
  const base = String(fromExtra || fromEnv || '').trim();
  return base.replace(/\/$/, '');
}

/**
 * Ask backend to deliver a private DM Expo push to the receiver's registered devices.
 * No-op when PUSH_API_URL is not configured (development without server).
 */
export async function requestPrivateDmPush({
  idToken,
  receiverUid,
  senderUid,
  senderName,
  threadId,
  messagePreview,
  messageId,
}) {
  const base = getPushApiBaseUrl();
  if (!base) {
    return { ok: false, skipped: true, reason: 'missing_push_api_url' };
  }
  if (!idToken || !receiverUid || !senderUid) {
    return { ok: false, skipped: true, reason: 'missing_args' };
  }

  try {
    const res = await fetch(`${base}/api/notifications/private-dm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        receiverUid: String(receiverUid),
        senderUid: String(senderUid),
        senderName: String(senderName || 'Someone'),
        threadId: String(threadId || ''),
        messagePreview: String(messagePreview || '').slice(0, 180),
        messageId: String(messageId || ''),
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.warn('[pushApi] private-dm failed', res.status, json);
      return { ok: false, skipped: false, status: res.status, body: json };
    }
    return { ok: true, body: json };
  } catch (e) {
    console.warn('[pushApi] private-dm network error', e);
    return { ok: false, skipped: false, error: String(e?.message || e) };
  }
}
