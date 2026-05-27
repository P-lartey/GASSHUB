import { collection, addDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from '../services/FirebaseConfig';
import notificationService from '../services/notificationService';

export const NOTIFICATION_CHANNEL_MESSAGES = 'messages';

/**
 * Parse Expo push `data` payload for in-app navigation (DM, campus, etc.).
 * All values are normalized to strings for routing.
 */
export function parseNotificationNavigationData(raw) {
  const data = raw && typeof raw === 'object' ? raw : {};
  const screen = String(data.screen || data.route || '').trim();
  const chatId = String(data.chatId || data.threadId || '').trim();
  const senderId = String(data.senderId || '').trim();
  const receiverId = String(data.receiverId || '').trim();
  const messageId = String(data.messageId || '').trim();
  const channelId = String(data.channelId || NOTIFICATION_CHANNEL_MESSAGES).trim();

  if (screen === 'privateDm' || data.type === 'private_dm') {
    const peerUid = String(data.peerUid || senderId).trim();
    if (!peerUid) return null;
    return {
      kind: 'privateDm',
      peerUid,
      chatId,
      senderId,
      receiverId,
      messageId,
      channelId,
      raw: data,
    };
  }

  if (screen === 'campusChat' || data.type === 'campus_chat') {
    return {
      kind: 'campusChat',
      chatId,
      messageId,
      channelId,
      raw: data,
    };
  }

  return data && Object.keys(data).length ? { kind: 'unknown', raw: data } : null;
}

/**
 * Course materials — Firestore write + optional local notification (when enabled in settings).
 */
export const uploadCourseMaterialWithNotification = async (courseName, materialData) => {
  try {
    const docRef = await addDoc(collection(db, 'courseMaterials'), {
      ...materialData,
      courseName,
      uploadedAt: new Date().toISOString(),
    });

    await notificationService.notifyCourseMaterialUpload(courseName, materialData.title || 'New Material');

    return { success: true, id: docRef.id };
  } catch (error) {
    console.error('Error uploading course material:', error);
    return { success: false, error: error.message };
  }
};

export const addInternshipWithNotification = async (internshipData) => {
  try {
    const docRef = await addDoc(collection(db, 'internships'), {
      ...internshipData,
      postedAt: new Date().toISOString(),
    });

    await notificationService.notifyInternshipUpdate(
      internshipData.companyName,
      internshipData.position
    );

    return { success: true, id: docRef.id };
  } catch (error) {
    console.error('Error adding internship:', error);
    return { success: false, error: error.message };
  }
};

export const addJobWithNotification = async (jobData) => {
  try {
    const docRef = await addDoc(collection(db, 'jobs'), {
      ...jobData,
      postedAt: new Date().toISOString(),
    });

    await notificationService.notifyJobUpdate(jobData.companyName, jobData.position);

    return { success: true, id: docRef.id };
  } catch (error) {
    console.error('Error adding job:', error);
    return { success: false, error: error.message };
  }
};

export const createAnnouncementWithNotification = async (announcementData) => {
  try {
    const docRef = await addDoc(collection(db, 'announcements'), {
      ...announcementData,
      createdAt: new Date().toISOString(),
    });

    await notificationService.notifyAnnouncement(announcementData.title, announcementData.message);

    return { success: true, id: docRef.id };
  } catch (error) {
    console.error('Error creating announcement:', error);
    return { success: false, error: error.message };
  }
};

export const addNewsWithNotification = async (newsData) => {
  try {
    const docRef = await addDoc(collection(db, 'news'), {
      ...newsData,
      publishedAt: new Date().toISOString(),
    });

    await notificationService.notifyAnnouncement(
      `📰 ${newsData.headline}`,
      newsData.summary || 'Check out the latest news on GassHub'
    );

    return { success: true, id: docRef.id };
  } catch (error) {
    console.error('Error adding news:', error);
    return { success: false, error: error.message };
  }
};

export const uploadFileWithNotification = async (fileUri, path, metadata = {}) => {
  try {
    const response = await fetch(fileUri);
    const blob = await response.blob();

    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, blob, metadata);

    const downloadURL = await getDownloadURL(storageRef);

    return { success: true, url: downloadURL };
  } catch (error) {
    console.error('Error uploading file:', error);
    return { success: false, error: error.message };
  }
};
