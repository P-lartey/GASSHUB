/**
 * Notification implementation module (import via `notificationService.js`, not here directly).
 * Push + local notification infrastructure (Expo Notifications + FCM via Expo push).
 * Designed so delivery can later move to direct FCM / OneSignal by swapping the HTTP sender.
 */
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import { Platform, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { doc, deleteDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './FirebaseConfig';

/** Android channels — must match server `android.channelId` where applicable. */
export const NOTIFICATION_CHANNELS = {
  messages: 'messages',
  groups: 'groups',
  announcements: 'announcements',
  calls: 'calls',
  default: 'default',
};

const LEARNING_REMINDER_STORAGE_KEY = 'learning_reminder_id';
let lastForegroundDedupeKey = '';
let responseSub = null;
let receiveSub = null;

/**
 * Global presentation rules (foreground). OS handles background/killed.
 * Dedupes rapid duplicate deliveries sharing the same logical message id.
 */
export function configureNotificationHandler() {
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const data = notification?.request?.content?.data || {};
      const dedupeKey = String(data.messageId || data.collapseId || notification.request.identifier || '');
      if (dedupeKey && dedupeKey === lastForegroundDedupeKey && AppState.currentState === 'active') {
        return {
          shouldShowAlert: false,
          shouldPlaySound: false,
          shouldSetBadge: true,
          shouldShowBanner: false,
          shouldShowList: false,
        };
      }
      if (dedupeKey) lastForegroundDedupeKey = dedupeKey;

      return {
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      };
    },
  });
}

/**
 * Android notification channels (high importance, sound + vibration).
 */
export async function configureNotificationChannels() {
  if (Platform.OS !== 'android') return;

  const high = {
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    sound: 'default',
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  };

  await Promise.all([
    Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.messages, {
      name: 'Messages',
      description: 'Direct message alerts',
      ...high,
    }),
    Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.groups, {
      name: 'Groups',
      description: 'Campus and group chat',
      ...high,
    }),
    Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.announcements, {
      name: 'Announcements',
      description: 'News and announcements',
      ...high,
    }),
    Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.calls, {
      name: 'Calls',
      description: 'Call-style urgent alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 400, 200, 400],
      sound: 'default',
      enableVibrate: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    }),
    Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNELS.default, {
      name: 'General',
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: 'default',
      enableVibrate: true,
    }),
  ]);
}

export async function registerForPushNotificationsAsync() {
  await configureNotificationChannels();
  configureNotificationHandler();

  if (!Device.isDevice) {
    console.warn('[push] Simulator / emulator — push token unavailable.');
    return { status: 'unavailable', token: null, reason: 'not_physical_device' };
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let final = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    final = status;
  }

  if (final !== 'granted') {
    return { status: final, token: null, reason: 'permission_denied' };
  }

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ||
    Constants.easConfig?.projectId ||
    Constants?.expoConfig?.extra?.easProjectId;

  if (!projectId) {
    console.warn('[push] Missing EAS projectId in app config extra.eas.projectId');
  }

  try {
    const push = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId: String(projectId) } : undefined
    );
    return { status: 'granted', token: push.data, reason: null };
  } catch (e) {
    console.warn('[push] getExpoPushTokenAsync failed', e);
    return { status: final, token: null, reason: 'token_error' };
  }
}

export async function stableDeviceDocIdForToken(expoPushToken) {
  const raw = String(expoPushToken || '');
  if (!raw) return 'unknown';
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  return `${Platform.OS}_${hash.slice(0, 40)}`;
}

/**
 * Upsert this device's Expo push token under the signed-in user (deduped by doc id).
 */
export async function saveExpoPushTokenForUser(uid, expoPushToken) {
  const u = String(uid || '').trim();
  const tok = String(expoPushToken || '').trim();
  if (!u || !tok) return;

  const deviceDocId = await stableDeviceDocIdForToken(tok);
  await setDoc(
    doc(db, 'users', u, 'pushDevices', deviceDocId),
    {
      userId: u,
      pushToken: tok,
      platform: Platform.OS,
      deviceName: Device.deviceName || null,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function removeExpoPushTokenForUser(uid, expoPushToken) {
  const u = String(uid || '').trim();
  const tok = String(expoPushToken || '').trim();
  if (!u || !tok) return;
  const deviceDocId = await stableDeviceDocIdForToken(tok);
  try {
    await deleteDoc(doc(db, 'users', u, 'pushDevices', deviceDocId));
  } catch (e) {
    console.warn('[push] remove token', e);
  }
}

export function handleIncomingNotification(onNotification) {
  const sub = Notifications.addNotificationReceivedListener((notification) => {
    onNotification?.(notification);
  });
  return () => {
    try {
      sub.remove();
    } catch {
      /* ignore */
    }
  };
}

export function handleNotificationTap(onResponse) {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    onResponse?.(response);
  });
  return () => {
    try {
      sub.remove();
    } catch {
      /* ignore */
    }
  };
}

/** Subscribe to both foreground receive + user interactions; returns single cleanup. */
export function subscribeToPushEvents({ onNotification, onResponse }) {
  const a = onNotification ? handleIncomingNotification(onNotification) : () => {};
  const b = onResponse ? handleNotificationTap(onResponse) : () => {};
  return () => {
    a();
    b();
  };
}

export async function getInitialNotificationResponse() {
  return Notifications.getLastNotificationResponseAsync();
}

export async function getPresentedNotifications() {
  return Notifications.getPresentedNotificationsAsync();
}

export async function dismissAllPresentedNotifications() {
  await Notifications.dismissAllNotificationsAsync();
}

export async function setAppIconBadgeCount(count) {
  try {
    await Notifications.setBadgeCountAsync(Math.max(0, Math.min(99999, Math.floor(Number(count) || 0))));
  } catch (e) {
    console.warn('[push] setBadgeCountAsync', e);
  }
}

// --- Local notifications (legacy app flows: learning reminder, course helpers) ---

async function scheduleLocalNotification(title, body, data = {}, delaySeconds = 0) {
  return Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data,
      sound: 'default',
      priority: Notifications.AndroidNotificationPriority.HIGH,
      ...(Platform.OS === 'android' ? { channelId: NOTIFICATION_CHANNELS.default } : {}),
    },
    trigger: delaySeconds > 0 ? { seconds: delaySeconds } : null,
  });
}

async function sendImmediateNotification(title, body, data = {}) {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data,
      sound: 'default',
      priority: Notifications.AndroidNotificationPriority.HIGH,
      vibrate: true,
      ...(Platform.OS === 'android' ? { channelId: NOTIFICATION_CHANNELS.default } : {}),
    },
    trigger: null,
  });
}

async function notifyCourseMaterialUpload(courseName, materialTitle) {
  const title = '📚 New Learning Resource';
  const body = `Check out new learning resources for ${courseName}: ${materialTitle}`;
  await sendImmediateNotification(title, body, { type: 'course_material', courseName, materialTitle });
}

async function notifyInternshipUpdate(companyName, position) {
  const title = '💼 New Internship Opportunity';
  const body = `Check out new internship opportunities at ${companyName} - ${position}`;
  await sendImmediateNotification(title, body, { type: 'internship', companyName, position });
}

async function notifyJobUpdate(companyName, position) {
  const title = '🎯 New Job Opportunity';
  const body = `Check out new job opportunities at ${companyName} - ${position}`;
  await sendImmediateNotification(title, body, { type: 'job', companyName, position });
}

async function notifyAnnouncement(title, message) {
  await sendImmediateNotification('📢 Announcement', message, { type: 'announcement', title });
}

async function scheduleLearningReminder() {
  const title = "💡 It's time for Learning";
  const body = 'Time to explore new opportunities and enhance your skills on GassHub!';
  await cancelScheduledNotification('learning_reminder');
  try {
    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: { type: 'learning_reminder' },
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.DEFAULT,
        ...(Platform.OS === 'android' ? { channelId: NOTIFICATION_CHANNELS.default } : {}),
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 18000,
        repeats: false,
      },
    });
    await AsyncStorage.setItem(LEARNING_REMINDER_STORAGE_KEY, notificationId);
    return notificationId;
  } catch (error) {
    console.error('Error scheduling learning reminder:', error);
    throw error;
  }
}

async function cancelScheduledNotification(identifier) {
  const notificationId = await AsyncStorage.getItem(
    identifier === 'learning_reminder' ? LEARNING_REMINDER_STORAGE_KEY : `${identifier}_id`
  );
  if (notificationId) {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
    await AsyncStorage.removeItem(
      identifier === 'learning_reminder' ? LEARNING_REMINDER_STORAGE_KEY : `${identifier}_id`
    );
  }
}

async function cancelAllScheduledNotifications() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

async function getPermissionStatus() {
  const { status } = await Notifications.getPermissionsAsync();
  return status;
}

/**
 * @deprecated Prefer subscribeToPushEvents; kept for older call sites.
 */
function setupNotificationListeners(onNotificationReceived, onNotificationResponse) {
  if (receiveSub) receiveSub.remove();
  if (responseSub) responseSub.remove();
  receiveSub = Notifications.addNotificationReceivedListener((n) => onNotificationReceived?.(n));
  responseSub = Notifications.addNotificationResponseReceivedListener((r) => onNotificationResponse?.(r));
}

function removeNotificationListeners() {
  try {
    receiveSub?.remove?.();
    responseSub?.remove?.();
  } catch {
    /* ignore */
  }
  receiveSub = null;
  responseSub = null;
}

async function handleNotificationOpen() {
  const initialNotification = await Notifications.getLastNotificationResponseAsync();
  if (initialNotification) {
    return initialNotification.notification.request.content.data;
  }
  return null;
}

async function checkNotificationResponse() {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (response) {
    return response.notification.request.content.data;
  }
  return null;
}

/** Back-compat alias used by older screens. */
async function registerForPushNotifications() {
  const r = await registerForPushNotificationsAsync();
  return r.token;
}

const notificationService = {
  registerForPushNotifications,
  registerForPushNotificationsAsync,
  configureNotificationChannels,
  configureNotificationHandler,
  saveExpoPushTokenForUser,
  removeExpoPushTokenForUser,
  scheduleLocalNotification,
  sendImmediateNotification,
  notifyCourseMaterialUpload,
  notifyInternshipUpdate,
  notifyJobUpdate,
  notifyAnnouncement,
  scheduleLearningReminder,
  cancelScheduledNotification,
  cancelAllScheduledNotifications,
  getPermissionStatus,
  setupNotificationListeners,
  removeNotificationListeners,
  handleNotificationOpen,
  checkNotificationResponse,
  subscribeToPushEvents,
  handleIncomingNotification,
  handleNotificationTap,
  setAppIconBadgeCount,
};

export default notificationService;
