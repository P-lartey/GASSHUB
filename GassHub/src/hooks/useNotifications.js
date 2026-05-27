import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notificationService from '../services/notificationService';
import { parseNotificationNavigationData } from '../utils/notificationHelpers';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../services/FirebaseConfig';

const PREFS_DOC = 'prefs';

/**
 * Registers for Expo push, syncs token to Firestore, wires listeners, optional cold-start navigation.
 */
export function usePushNotificationBootstrap({
  uid,
  onOpenPrivateDm,
  onOpenMainTabFromPush,
  tabChatUnread = 0,
  privateDmUnread = 0,
}) {
  const tokenRef = useRef(null);
  const lastUidRef = useRef(null);
  const [foregroundNotif, setForegroundNotif] = useState(null);
  const [permissionStatus, setPermissionStatus] = useState(null);
  const bannerTimerRef = useRef(null);
  const handledNavKeysRef = useRef(new Set());

  const consumeNavFromData = useCallback(
    (data) => {
      const nav = parseNotificationNavigationData(data);
      if (!nav || nav.kind !== 'privateDm' || !nav.peerUid) return;
      const dedupe = String(nav.messageId || nav.peerUid || '');
      if (dedupe && handledNavKeysRef.current.has(dedupe)) return;
      if (dedupe) handledNavKeysRef.current.add(dedupe);
      onOpenPrivateDm?.(nav.peerUid);
    },
    [onOpenPrivateDm]
  );

  const consumeAdminFeedNav = useCallback(
    (data) => {
      const d = data && typeof data === 'object' ? data : {};
      if (String(d.type || '') !== 'admin_feed') return;
      const tab = String(d.targetTab || '').trim();
      if (!tab) return;
      onOpenMainTabFromPush?.(tab);
    },
    [onOpenMainTabFromPush]
  );

  useEffect(() => {
    notificationService.configureNotificationHandler();
    notificationService.configureNotificationChannels();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const st = await notificationService.getPermissionStatus();
      if (!cancelled) setPermissionStatus(st);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!uid) {
        const prev = lastUidRef.current;
        if (prev && tokenRef.current) {
          await notificationService.removeExpoPushTokenForUser(prev, tokenRef.current);
        }
        tokenRef.current = null;
        lastUidRef.current = null;
        return;
      }

      lastUidRef.current = uid;
      const { token, status } = await notificationService.registerForPushNotificationsAsync();
      if (cancelled) return;
      setPermissionStatus(status);
      if (!token) return;
      tokenRef.current = token;
      await notificationService.saveExpoPushTokenForUser(uid, token);
    })();
    return () => {
      cancelled = true;
    };
  }, [uid]);

  useEffect(() => {
    handledNavKeysRef.current.clear();
  }, [uid]);

  useEffect(() => {
    const total = Math.max(0, Math.floor(Number(tabChatUnread) || 0) + Math.floor(Number(privateDmUnread) || 0));
    notificationService.setAppIconBadgeCount(total);
  }, [tabChatUnread, privateDmUnread]);

  useEffect(() => {
    const unsub = notificationService.subscribeToPushEvents({
      onNotification: (n) => {
        setForegroundNotif(n);
        if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = setTimeout(() => setForegroundNotif(null), 5200);
      },
      onResponse: (response) => {
        const data = response?.notification?.request?.content?.data || {};
        consumeNavFromData(data);
        consumeAdminFeedNav(data);
      },
    });

    (async () => {
      const last = await Notifications.getLastNotificationResponseAsync();
      if (!last) return;
      const data = last.notification?.request?.content?.data || {};
      consumeNavFromData(data);
      consumeAdminFeedNav(data);
    })();

    return () => {
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      unsub();
    };
  }, [consumeNavFromData, consumeAdminFeedNav]);

  const dismissForegroundBanner = useCallback(() => setForegroundNotif(null), []);

  return useMemo(
    () => ({
      permissionStatus,
      foregroundNotif,
      dismissForegroundBanner,
    }),
    [permissionStatus, foregroundNotif, dismissForegroundBanner]
  );
}

/**
 * Persist server-readable prefs (Firestore) so the push API can respect DM / group toggles.
 */
export async function syncNotificationPrefsToFirestore(uid, partial) {
  const u = String(uid || '').trim();
  if (!u) return;
  await setDoc(
    doc(db, 'users', u, 'notificationSettings', PREFS_DOC),
    {
      ...partial,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

/**
 * Custom hook for local notification helpers + preference checks (AsyncStorage).
 */
export const useNotifications = () => {
  const isNotificationEnabled = async (type) => {
    try {
      const settingsString = await AsyncStorage.getItem('notificationSettings');
      if (!settingsString) return true;

      const settings = JSON.parse(settingsString);

      if (settings.notificationsEnabled === false) return false;

      switch (type) {
        case 'course_material':
          return settings.courseMaterialsEnabled !== false;
        case 'internship':
          return settings.internshipsEnabled !== false;
        case 'job':
          return settings.jobsEnabled !== false;
        case 'announcement':
          return settings.announcementsEnabled !== false;
        case 'learning_reminder':
          return settings.learningReminderEnabled !== false;
        case 'dm_push':
          return settings.dmPushEnabled !== false;
        case 'group_push':
          return settings.groupPushEnabled !== false;
        default:
          return true;
      }
    } catch (error) {
      console.error('Error checking notification settings:', error);
      return true;
    }
  };

  const sendCourseMaterialNotification = async (courseName, materialTitle) => {
    const enabled = await isNotificationEnabled('course_material');
    if (enabled) {
      await notificationService.notifyCourseMaterialUpload(courseName, materialTitle);
    }
  };

  const sendInternshipNotification = async (companyName, position) => {
    const enabled = await isNotificationEnabled('internship');
    if (enabled) {
      await notificationService.notifyInternshipUpdate(companyName, position);
    }
  };

  const sendJobNotification = async (companyName, position) => {
    const enabled = await isNotificationEnabled('job');
    if (enabled) {
      await notificationService.notifyJobUpdate(companyName, position);
    }
  };

  const sendAnnouncementNotification = async (title, message) => {
    const enabled = await isNotificationEnabled('announcement');
    if (enabled) {
      await notificationService.notifyAnnouncement(title, message);
    }
  };

  const sendCustomNotification = async (title, body, data = {}) => {
    await notificationService.sendImmediateNotification(title, body, data);
  };

  return {
    sendCourseMaterialNotification,
    sendInternshipNotification,
    sendJobNotification,
    sendAnnouncementNotification,
    sendCustomNotification,
    isNotificationEnabled,
  };
};

export default useNotifications;
