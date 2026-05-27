import { auth } from '../config/firebase';

function getPushApiBaseUrl() {
  return String(import.meta.env?.VITE_PUSH_API_URL || '').trim().replace(/\/$/, '');
}

/**
 * Region keys must match `gasshub-backend` `REGION_META` in `pushNotificationService.js`.
 */
export const ADMIN_PUSH_REGION = {
  internship_board: 'internship_board',
  job_opportunities: 'job_opportunities',
  announcements: 'announcements',
  course_materials: 'course_materials',
  skill_development: 'skill_development',
  resume_building: 'resume_building',
  dashboard: 'dashboard',
  slideshow: 'slideshow',
  about_campus: 'about_campus',
  image_branding: 'image_branding',
  departments: 'departments',
  learning_paths: 'learning_paths',
  cam_chat_settings: 'cam_chat_settings',
};

/**
 * After a successful Firestore write, ask the push API to fan out to all opted-in devices.
 * Fails soft if `VITE_PUSH_API_URL` is unset or the user has no Firebase session.
 */
export async function requestAdminFeedPush({ region, title, body }) {
  const base = getPushApiBaseUrl();
  if (!base) {
    console.warn('[adminPush] Set VITE_PUSH_API_URL in .env to enable mobile push broadcasts.');
    return { ok: false, skipped: true, reason: 'missing_push_api_url' };
  }

  const user = auth.currentUser;
  if (!user) {
    console.warn('[adminPush] No Firebase Auth session — sign in to the admin site to send pushes.');
    return { ok: false, skipped: true, reason: 'not_signed_in' };
  }

  const idToken = await user.getIdToken();
  const res = await fetch(`${base}/api/notifications/admin-feed`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      region: String(region || '').trim(),
      title: title != null ? String(title).slice(0, 80) : undefined,
      body: body != null ? String(body).slice(0, 160) : undefined,
    }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.warn('[adminPush] admin-feed failed', res.status, json);
    return { ok: false, skipped: false, status: res.status, body: json };
  }
  return { ok: true, body: json };
}

/** Fire-and-forget helper — does not block the admin UI on network errors. */
export function notifyAdminFeedPush({ region, title, body }) {
  void requestAdminFeedPush({ region, title, body }).catch((e) => {
    console.warn('[adminPush] request failed', e);
  });
}
