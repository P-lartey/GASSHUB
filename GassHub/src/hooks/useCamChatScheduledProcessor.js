import { useEffect, useRef } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';
import { CAM_CHAT_SCHEDULED_POSTS } from '../constants/camChatCollections';
import { deliverCamChatScheduledJob } from '../services/camChatScheduledDelivery';

/**
 * While campus chat is active, periodically sends due scheduled posts for the signed-in user.
 * (Requires app to be running near send time — server cron is stronger for production.)
 */
export function useCamChatScheduledProcessor(enabled, authUser, userDetails) {
  const busyRef = useRef(false);

  useEffect(() => {
    if (!enabled || !authUser?.uid || !userDetails) return undefined;

    const tick = async () => {
      if (busyRef.current) return;
      busyRef.current = true;
      try {
        const uid = authUser.uid;
        const q = query(collection(db, CAM_CHAT_SCHEDULED_POSTS), where('uid', '==', uid), limit(40));
        const snap = await getDocs(q);
        const now = Date.now();
        const jobs = [];
        snap.forEach((d) => {
          const data = d.data() || {};
          if (String(data.status || '') !== 'pending') return;
          const ts = data.scheduledAt;
          const t = ts && typeof ts.toDate === 'function' ? ts.toDate().getTime() : null;
          if (t == null || !Number.isFinite(t) || t > now) return;
          jobs.push({ id: d.id, ...data });
        });
        for (const job of jobs) {
          await deliverCamChatScheduledJob(job, authUser, userDetails);
        }
      } catch (e) {
        console.warn('camChat scheduled processor', e);
      } finally {
        busyRef.current = false;
      }
    };

    const id = setInterval(tick, 22000);
    void tick();
    return () => clearInterval(id);
  }, [enabled, authUser, userDetails]);
}
